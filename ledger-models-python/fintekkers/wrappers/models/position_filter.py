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
"""

from __future__ import annotations

from typing import Any, Iterable, List, Optional, Sequence, Tuple
from uuid import UUID

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.position_util_pb2 import PositionFilterOperator
from fintekkers.wrappers.models.security import product_hierarchy as _ph
from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid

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
