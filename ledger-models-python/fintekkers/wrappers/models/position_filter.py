"""Row filtering with the shared asset-class rule (LM-281).

Mirrors Java's ``PositionFilter.matches`` / ``PositionFilter.filter``: a row
matches every ``(field, operator, filter value)`` clause (AND semantics,
input order preserved). ``ASSET_CLASS`` with ``EQUALS`` / ``NOT_EQUALS`` uses
the shared ``product_hierarchy.asset_class_matches`` rule, so a group code
such as ``FIXED_INCOME`` matches its members and labels; every other field
compares exactly.

A ``None`` stored value never throws and drops the row for every operator,
except ``ASSET_CLASS`` with ``NOT_EQUALS``, which keeps it (LM-281). The
``None`` check in ``matches`` runs before the ``ASSET_CLASS`` branch, so it
handles that asset-class exception itself (LM-284). Errors raised by ``row.get_field``
propagate (a row represents an absent value by returning ``None``).

``STRATEGY`` and ``TRADE_NAME`` accept only ``EQUALS`` and ``NOT_EQUALS``
(LM-654): any other operator raises ``ValueError``, checked before the
``None`` check so a row with no value never hides a bad operator. A
``STRATEGY`` filter value that is a strategy UUID or name uses
``strategy_matches``: ``EQUALS`` keeps a row when any strategy in its
``StrategyAllocationProto`` matches, ``NOT_EQUALS`` when none does. Java's
``addFilter`` raises ``IllegalArgumentException`` for the same operators.

``PositionFilter`` (LM-659) is the filter model: an ordered list of
``FilterSpec`` with ``to_proto`` / ``from_proto``. Several specs may share a
field (e.g. a ``TRADE_DATE`` range); all are ANDed, kept in insertion order,
and never merged or deduped. ``PositionFilter.filter`` treats a row that lacks
a field (``Position.get_field`` raises ``ValueError``) as a ``None`` value, so
the row is dropped as in Java and Rust. Enum fields (``TRANSACTION_TYPE``,
``POSITION_STATUS``, sent as ``enum_value``) are not supported by
``PositionFilter`` and raise ``ValueError``.
"""

from __future__ import annotations

from typing import Any, Iterable, List, Optional, Sequence, Tuple
from uuid import UUID

from google.protobuf.message import Message
from google.protobuf.wrappers_pb2 import StringValue

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.position_filter_pb2 import PositionFilterProto
from fintekkers.models.position.position_util_pb2 import FieldMapEntry, PositionFilterOperator
from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.tenor_pb2 import TenorProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models.security import product_hierarchy as _ph
from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil, pack_any
from fintekkers.wrappers.util.object_types import stamp

#: A single filter clause: ``(field, operator, filter value)``. Field and
#: operator are ``FieldProto`` / ``PositionFilterOperator`` values (ints).
FilterSpec = Tuple[int, int, Any]

_EQUALITY_ONLY_FIELDS = (FieldProto.STRATEGY, FieldProto.TRADE_NAME)
_EQUALITY_OPERATORS = (PositionFilterOperator.EQUALS, PositionFilterOperator.NOT_EQUALS)


def _check_operator_allowed(field: int, operator: int) -> None:
    """``STRATEGY`` and ``TRADE_NAME`` allow only ``EQUALS`` / ``NOT_EQUALS``
    (LM-654). Other fields allow every operator."""
    if field in _EQUALITY_ONLY_FIELDS and operator not in _EQUALITY_OPERATORS:
        raise ValueError(
            f"Operator {PositionFilterOperator.Name(operator)} is not supported for "
            f"{FieldProto.Name(field)}; use EQUALS or NOT_EQUALS"
        )


def _filter_uuid(filter_value: Any) -> Optional[UUID]:
    if isinstance(filter_value, FintekkersUuid):
        return filter_value.as_uuid()
    if isinstance(filter_value, UUID):
        return filter_value
    if isinstance(filter_value, str):
        try:
            return UUID(filter_value)
        except ValueError:
            return None
    return None


def strategy_matches(filter_value: Any, allocation: Any) -> bool:
    """The ``STRATEGY`` filter rule (LM-654), as stated on ``FieldProto.STRATEGY``;
    mirrors Java's ``PositionFilter.strategyMatches``.

    True when ANY strategy in ``allocation`` (a ``StrategyAllocationProto``) has
    the filter value as its id, or exactly (case-sensitive) as its
    ``strategy_name``. Names are not unique, so a name matches every strategy
    with that name. A string that parses as a UUID matches by id or by name.
    ``filter_value`` is a strategy UUID (``uuid.UUID``, ``FintekkersUuid``) or
    name (``str``). A ``None`` allocation matches nothing.
    """
    if allocation is None or filter_value is None:
        return False
    name = filter_value if isinstance(filter_value, str) else None
    uuid = _filter_uuid(filter_value)
    for entry in allocation.allocations:
        strategy = entry.key
        if name is not None and strategy.strategy_name == name:
            return True
        if uuid is not None and len(strategy.uuid.raw_uuid) == 16 and UUID(bytes=strategy.uuid.raw_uuid) == uuid:
            return True
    return False


def matches(field: int, operator: int, filter_value: Any, stored_value: Any) -> bool:
    """True iff a row's stored value satisfies one filter clause.

    ``field`` / ``operator`` are ``FieldProto`` / ``PositionFilterOperator``
    values. An unknown operator matches nothing. An operator other than
    ``EQUALS`` / ``NOT_EQUALS`` on ``STRATEGY`` or ``TRADE_NAME`` raises
    ``ValueError`` (LM-654).
    """
    _check_operator_allowed(field, operator)
    if stored_value is None:
        return (
            field == FieldProto.ASSET_CLASS
            and operator == PositionFilterOperator.NOT_EQUALS
        )
    if field == FieldProto.STRATEGY and isinstance(filter_value, (str, UUID, FintekkersUuid)):
        found = strategy_matches(filter_value, stored_value)
        return found if operator == PositionFilterOperator.EQUALS else not found
    if field == FieldProto.ASSET_CLASS and operator in (
        PositionFilterOperator.EQUALS,
        PositionFilterOperator.NOT_EQUALS,
    ):
        equals = _ph.asset_class_matches(filter_value, stored_value)
        return equals if operator == PositionFilterOperator.EQUALS else not equals
    if operator == PositionFilterOperator.EQUALS:
        return stored_value == filter_value
    if operator == PositionFilterOperator.NOT_EQUALS:
        return stored_value != filter_value
    if operator == PositionFilterOperator.LESS_THAN:
        return stored_value < filter_value
    if operator == PositionFilterOperator.LESS_THAN_OR_EQUALS:
        return stored_value <= filter_value
    if operator == PositionFilterOperator.MORE_THAN:
        return stored_value > filter_value
    if operator == PositionFilterOperator.MORE_THAN_OR_EQUALS:
        return stored_value >= filter_value
    return False


def filter_rows(rows: Iterable[Any], filters: Sequence[FilterSpec]) -> List[Any]:
    """Keep the rows matching every clause in ``filters``.

    Each row exposes ``get_field(field)`` (``Security`` / ``Position``
    wrappers do). Rows are returned in input order.
    """
    kept: List[Any] = []
    for row in rows:
        include = True
        for field, operator, filter_value in filters:
            if not matches(field, operator, filter_value, row.get_field(field)):
                include = False
                break
        if include:
            kept.append(row)
    return kept


#: Enum fields travel as ``enum_value``; ``PositionFilter`` does not support them (LM-659).
_ENUM_FIELDS = (FieldProto.TRANSACTION_TYPE, FieldProto.POSITION_STATUS)

#: Packed value types ``PositionFilter.from_proto`` reads, by full proto name.
_PACKED_TYPES = {
    message.DESCRIPTOR.full_name: message
    for message in (
        StringValue,
        LocalDateProto,
        LocalTimestampProto,
        UUIDProto,
        DecimalValueProto,
        TenorProto,
        IdentifierProto,
    )
}


def _check_not_enum(field: int) -> None:
    if field in _ENUM_FIELDS:
        raise ValueError(
            f"PositionFilter does not support enum field {FieldProto.Name(field)}"
        )


def _to_entry(spec: FilterSpec) -> FieldMapEntry:
    field, operator, value = spec
    _check_not_enum(field)
    # Strings are packed as StringValue, as Java writes them: Java's
    # deserializer reads only packed values (LM-659).
    message = value if isinstance(value, Message) else ProtoSerializationUtil.serialize(value)
    return FieldMapEntry(field=field, operator=operator, field_value_packed=pack_any(message))


def _from_entry(entry: FieldMapEntry) -> FilterSpec:
    _check_not_enum(entry.field)
    which = entry.WhichOneof("FieldMapValueOneOf")
    if which == "string_value":
        return entry.field, entry.operator, entry.string_value
    if which != "field_value_packed":
        raise ValueError(f"Filter on {FieldProto.Name(entry.field)} has no supported value ({which})")
    type_name = entry.field_value_packed.TypeName()
    if type_name not in _PACKED_TYPES:
        raise ValueError(
            f"Filter on {FieldProto.Name(entry.field)} has an unsupported packed type {type_name}"
        )
    message = _PACKED_TYPES[type_name]()
    entry.field_value_packed.Unpack(message)
    value = message.value if isinstance(message, StringValue) else ProtoSerializationUtil.deserialize(message)
    return entry.field, entry.operator, value


def _field_or_none(row: Any, field: int) -> Any:
    """A row's value for ``field``, or ``None`` when the row lacks the field
    (``Position.get_field`` raises ``ValueError``), as Java and Rust treat it."""
    try:
        return row.get_field(field)
    except ValueError:
        return None


class PositionFilter:
    """An ordered list of filter conditions (LM-659), mirroring Java's
    ``PositionFilter``. Several conditions may share a field; a row must
    match all of them. Order is kept and nothing is merged or deduped."""

    def __init__(self) -> None:
        self._filters: List[FilterSpec] = []

    def add_filter(self, field: int, operator: int, value: Any) -> "PositionFilter":
        """Appends a condition and returns ``self``. ``STRATEGY`` and
        ``TRADE_NAME`` accept only ``EQUALS`` / ``NOT_EQUALS`` (LM-654)."""
        _check_operator_allowed(field, operator)
        _check_not_enum(field)
        self._filters.append((field, operator, value))
        return self

    def get_filters(self) -> List[FilterSpec]:
        """Every condition, in insertion order (a copy)."""
        return list(self._filters)

    def get_filters_for(self, field: int) -> List[FilterSpec]:
        """The conditions on ``field``, in insertion order."""
        return [spec for spec in self._filters if spec[0] == field]

    def to_proto(self) -> PositionFilterProto:
        """One ``FieldMapEntry`` per condition, in insertion order."""
        return stamp(
            PositionFilterProto(filters=[_to_entry(spec) for spec in self._filters]),
            ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER,
        )

    @staticmethod
    def from_proto(proto: PositionFilterProto) -> "PositionFilter":
        """Reads every entry in order. Packed values are unpacked by type, so a
        ``LocalDateProto`` comes back as a ``datetime.date``."""
        position_filter = PositionFilter()
        for entry in proto.filters:
            position_filter.add_filter(*_from_entry(entry))
        return position_filter

    def filter(self, rows: Iterable[Any]) -> List[Any]:
        """Keep the rows matching every condition, in input order. A row that
        lacks a filtered field is treated as ``None`` for it (dropped, except
        ``ASSET_CLASS`` ``NOT_EQUALS``)."""
        kept: List[Any] = []
        for row in rows:
            if all(
                matches(field, operator, value, _field_or_none(row, field))
                for field, operator, value in self._filters
            ):
                kept.append(row)
        return kept
