"""LM-281: the Python filter helper matches Java's PositionFilter row for row.

ASSET_CLASS EQUALS / NOT_EQUALS use the shared asset_class_matches rule;
every other field compares exactly. A None stored value never throws.
LM-654: STRATEGY matches by strategy UUID or name, and STRATEGY / TRADE_NAME
reject every operator but EQUALS and NOT_EQUALS.
"""

import datetime as _dt
import json
import uuid as _uuid
from pathlib import Path

import pytest
from google.protobuf import wrappers_pb2
from google.protobuf.any_pb2 import Any as _Any

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.position_filter_pb2 import PositionFilterProto
from fintekkers.models.position.position_pb2 import PositionProto
from fintekkers.models.position.position_util_pb2 import FieldMapEntry, PositionFilterOperator
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.strategy.strategy_allocation_pb2 import (
    MapFieldEntry,
    StrategyAllocationProto,
)
from fintekkers.models.strategy.strategy_pb2 import StrategyProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.models.position_filter import (
    PositionFilter,
    filter_rows,
    matches,
    strategy_matches,
)
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid


def _security(asset_class):
    return Security(SecurityProto(asset_class=asset_class))


class _StubRow:
    """Row whose ASSET_CLASS get_field returns a canned value (or None)."""

    def __init__(self, asset_class):
        self._asset_class = asset_class

    def get_field(self, field):
        assert field == FieldProto.ASSET_CLASS
        return self._asset_class


def _asset_classes(rows):
    return [row.get_field(FieldProto.ASSET_CLASS) for row in rows]


def test_asset_class_equals_matches_group_members():
    rows = [_security(v) for v in ("RATES", "CREDIT", "Fixed Income", "EQUITY")]

    result = filter_rows(
        rows, [(FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "FIXED_INCOME")]
    )

    assert _asset_classes(result) == ["RATES", "CREDIT", "Fixed Income"]


def test_asset_class_not_equals_keeps_only_non_members():
    rows = [_security(v) for v in ("RATES", "CREDIT", "Fixed Income", "EQUITY")]

    result = filter_rows(
        rows,
        [(FieldProto.ASSET_CLASS, PositionFilterOperator.NOT_EQUALS, "FIXED_INCOME")],
    )

    assert _asset_classes(result) == ["EQUITY"]


def test_asset_class_none_empty_unknown():
    rows = [_StubRow(None), _security(""), _security("NOT_A_CLASS")]

    assert (
        filter_rows(
            rows,
            [(FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "FIXED_INCOME")],
        )
        == []
    )
    assert _asset_classes(
        filter_rows(
            rows,
            [
                (
                    FieldProto.ASSET_CLASS,
                    PositionFilterOperator.NOT_EQUALS,
                    "FIXED_INCOME",
                )
            ],
        )
    ) == [None, "", "NOT_A_CLASS"]


def test_matches_other_fields_compare_exactly():
    assert matches(FieldProto.PORTFOLIO_NAME, PositionFilterOperator.EQUALS, "a", "a")
    assert not matches(FieldProto.PORTFOLIO_NAME, PositionFilterOperator.EQUALS, "a", "b")
    assert matches(FieldProto.PORTFOLIO_NAME, PositionFilterOperator.NOT_EQUALS, "a", "b")
    assert not matches(
        FieldProto.PORTFOLIO_NAME, PositionFilterOperator.NOT_EQUALS, "a", "a"
    )
    assert matches(
        FieldProto.MATURITY_DATE, PositionFilterOperator.MORE_THAN, 1, 2
    )
    assert not matches(
        FieldProto.MATURITY_DATE, PositionFilterOperator.MORE_THAN, 2, 1
    )
    assert not matches(FieldProto.PORTFOLIO_NAME, PositionFilterOperator.EQUALS, "a", None)
    assert not matches(
        FieldProto.PORTFOLIO_NAME, PositionFilterOperator.NOT_EQUALS, "a", None
    )


# ---------- LM-284: NOT_EQUALS drops a None on fields other than ASSET_CLASS ----------


def _null_case_rows():
    """Cases from ledger-models-protos/fixtures/position_filter_null_cases.json,
    shared with the Java, JS and Rust tests."""
    for parent in Path(__file__).resolve().parents:
        path = parent / "ledger-models-protos" / "fixtures" / "position_filter_null_cases.json"
        if path.exists():
            with path.open(encoding="utf-8") as f:
                return json.load(f)["cases"]
    raise FileNotFoundError("position_filter_null_cases.json not found above this test")


def test_matches_null_cases_shared_fixture():
    cases = _null_case_rows()
    assert len(cases) >= 7
    for case in cases:
        field = FieldProto.Value(case["field"])
        operator = PositionFilterOperator.Value(case["operator"])
        assert matches(field, operator, case["filter"], None) is case["expected"], case


class _NullFieldRow:
    """Row whose every get_field returns None."""

    def get_field(self, field):
        return None


def test_filter_rows_not_equals_drops_none_on_other_field():
    rows = [_NullFieldRow()]
    assert (
        filter_rows(rows, [(FieldProto.PORTFOLIO_NAME, PositionFilterOperator.NOT_EQUALS, "a")])
        == []
    )


# ---------- LM-654: TRADE_NAME and the STRATEGY filter by UUID or name ----------

_ID_A = _uuid.UUID("65400000-0000-4000-8000-00000000000a")
_ID_B = _uuid.UUID("65400000-0000-4000-8000-00000000000b")
_ID_C = _uuid.UUID("65400000-0000-4000-8000-00000000000c")
_ID_OTHER_ALPHA = _uuid.UUID("65400000-0000-4000-8000-0000000000aa")
_RANGE_OPERATORS = [
    PositionFilterOperator.LESS_THAN,
    PositionFilterOperator.LESS_THAN_OR_EQUALS,
    PositionFilterOperator.MORE_THAN,
    PositionFilterOperator.MORE_THAN_OR_EQUALS,
]


def _strategy(uid, name):
    return StrategyProto(uuid=UUIDProto(raw_uuid=uid.bytes), strategy_name=name)


def _allocation(*strategies):
    return StrategyAllocationProto(
        uuid=UUIDProto(raw_uuid=_uuid.uuid4().bytes),
        allocations=[MapFieldEntry(key=s) for s in strategies],
    )


def _packed(message):
    packed = _Any()
    packed.Pack(message)
    return packed


def _position(trade_name, allocation):
    """A real Position wrapper, with the fields packed the way Java's
    PositionSerializer packs them."""
    fields = [
        FieldMapEntry(
            field=FieldProto.TRADE_NAME,
            field_value_packed=_packed(wrappers_pb2.StringValue(value=trade_name)),
        )
    ]
    if allocation is not None:
        fields.append(FieldMapEntry(field=FieldProto.STRATEGY, field_value_packed=_packed(allocation)))
    return Position(PositionProto(fields=fields))


def _strategy_rows():
    """T1 = {A}, T2 = {A, B}, T3 = {C}."""
    a, b, c = _strategy(_ID_A, "Alpha"), _strategy(_ID_B, "Beta"), _strategy(_ID_C, "Gamma")
    return [_position("T1", _allocation(a)), _position("T2", _allocation(a, b)), _position("T3", _allocation(c))]


def _names(rows):
    return [row.get_field(FieldProto.TRADE_NAME) for row in rows]


def test_trade_name_field_proto_exists():
    assert FieldProto.TRADE_NAME == 34
    assert FieldProto.Name(34) == "TRADE_NAME"
    assert FieldProto.STRATEGY == 11


def test_position_get_field_strategy_is_allocation_proto():
    row = _strategy_rows()[1]
    assert isinstance(row.get_field(FieldProto.STRATEGY), StrategyAllocationProto)
    assert row.get_field(FieldProto.TRADE_NAME) == "T2"


@pytest.mark.parametrize(
    "value", ["Alpha", _ID_A, str(_ID_A), FintekkersUuid(_ID_A)], ids=["name", "uuid", "uuid-string", "fintekkers-uuid"]
)
def test_strategy_filter_uuid_and_name(value):
    rows = _strategy_rows()
    assert _names(filter_rows(rows, [(FieldProto.STRATEGY, PositionFilterOperator.EQUALS, value)])) == ["T1", "T2"]
    assert _names(filter_rows(rows, [(FieldProto.STRATEGY, PositionFilterOperator.NOT_EQUALS, value)])) == ["T3"]


def test_strategy_name_filter_matches_all_strategies_with_shared_name():
    rows = [
        _position("first alpha", _allocation(_strategy(_ID_A, "Alpha"))),
        _position("second alpha", _allocation(_strategy(_ID_OTHER_ALPHA, "Alpha"))),
        _position("gamma", _allocation(_strategy(_ID_C, "Gamma"))),
    ]
    by_name = filter_rows(rows, [(FieldProto.STRATEGY, PositionFilterOperator.EQUALS, "Alpha")])
    assert _names(by_name) == ["first alpha", "second alpha"]
    by_id = filter_rows(rows, [(FieldProto.STRATEGY, PositionFilterOperator.EQUALS, _ID_OTHER_ALPHA)])
    assert _names(by_id) == ["second alpha"]


def test_strategy_filter_drops_row_with_no_allocation():
    assert not matches(FieldProto.STRATEGY, PositionFilterOperator.EQUALS, "Alpha", None)
    assert not matches(FieldProto.STRATEGY, PositionFilterOperator.NOT_EQUALS, "Alpha", None)
    assert not strategy_matches("Alpha", None)


def test_trade_name_equals_and_not_equals():
    allocation = _allocation(_strategy(_ID_A, "Alpha"))
    rows = [_position(n, allocation) for n in ("Alpha trade", "Alpha trade 2", "alpha trade", "")]
    assert _names(filter_rows(rows, [(FieldProto.TRADE_NAME, PositionFilterOperator.EQUALS, "Alpha trade")])) == [
        "Alpha trade"
    ]
    assert _names(
        filter_rows(rows, [(FieldProto.TRADE_NAME, PositionFilterOperator.NOT_EQUALS, "Alpha trade")])
    ) == ["Alpha trade 2", "alpha trade", ""]


@pytest.mark.parametrize("field", [FieldProto.STRATEGY, FieldProto.TRADE_NAME])
@pytest.mark.parametrize("operator", _RANGE_OPERATORS)
def test_strategy_and_trade_name_reject_other_operators(field, operator):
    stored = _strategy_rows()[0].get_field(field)
    with pytest.raises(ValueError, match="use EQUALS or NOT_EQUALS"):
        matches(field, operator, "Alpha", stored)
    # Checked before the None return: a row with no value never hides it.
    with pytest.raises(ValueError, match="use EQUALS or NOT_EQUALS"):
        matches(field, operator, "Alpha", None)
    # Control: other fields still take range operators.
    assert matches(FieldProto.PORTFOLIO_NAME, operator, "M", "M") is (
        operator in (PositionFilterOperator.LESS_THAN_OR_EQUALS, PositionFilterOperator.MORE_THAN_OR_EQUALS)
    )


# ---------- LM-659: several conditions on one field (a date range) ----------

_GE = PositionFilterOperator.MORE_THAN_OR_EQUALS
_LE = PositionFilterOperator.LESS_THAN_OR_EQUALS
_DEC_01 = _dt.date(2026, 12, 1)
_DEC_31 = _dt.date(2026, 12, 31)
_LM659_RANGE_HEX = Path(__file__).resolve().parents[4] / "test-fixtures" / "wire" / "lm-659-position-filter-range.hex"


def _december_range():
    return (
        PositionFilter()
        .add_filter(FieldProto.TRADE_DATE, _GE, _DEC_01)
        .add_filter(FieldProto.TRADE_DATE, _LE, _DEC_31)
    )


def _wire(position_filter):
    """Serialize to bytes and read back, as a receiving service does."""
    return PositionFilter.from_proto(
        PositionFilterProto.FromString(position_filter.to_proto().SerializeToString())
    )


def _traded_on(day):
    """A Position whose TRADE_DATE is a packed LocalDateProto, as real positions store it."""
    packed = _Any()
    packed.Pack(LocalDateProto(year=day.year, month=day.month, day=day.day))
    name = _Any()
    name.Pack(wrappers_pb2.StringValue(value=day.isoformat()))
    return Position(PositionProto(fields=[
        FieldMapEntry(field=FieldProto.TRADE_DATE, field_value_packed=packed),
        FieldMapEntry(field=FieldProto.TRADE_NAME, field_value_packed=name),
    ]))


_LM659_DAYS = [
    _dt.date(2026, 12, 15), _DEC_01, _DEC_31, _dt.date(2026, 11, 30), _dt.date(2027, 1, 1),
]


def _kept_days(position_filter, rows):
    return [row.get_field(FieldProto.TRADE_NAME) for row in position_filter.filter(rows)]


def test_range_round_trip_in_order():
    proto = _december_range().to_proto()
    assert [(e.field, e.operator) for e in proto.filters] == [
        (FieldProto.TRADE_DATE, _GE), (FieldProto.TRADE_DATE, _LE),
    ]

    specs = _wire(_december_range()).get_filters()
    assert specs == [(FieldProto.TRADE_DATE, _GE, _DEC_01), (FieldProto.TRADE_DATE, _LE, _DEC_31)]
    assert all(type(value) is _dt.date for _, _, value in specs)
    assert _wire(_december_range()).get_filters_for(FieldProto.TRADE_DATE) == specs


def test_range_matches_dates():
    rows = [_traded_on(day) for day in _LM659_DAYS]
    assert _kept_days(_wire(_december_range()), rows) == ["2026-12-15", "2026-12-01", "2026-12-31"]


def test_java_written_range_evaluates():
    proto = PositionFilterProto.FromString(bytes.fromhex(_LM659_RANGE_HEX.read_text().strip()))
    position_filter = PositionFilter.from_proto(proto)

    assert position_filter.get_filters() == [
        (FieldProto.TRADE_DATE, _GE, _DEC_01), (FieldProto.TRADE_DATE, _LE, _DEC_31),
    ]
    rows = [_traded_on(day) for day in _LM659_DAYS]
    assert _kept_days(position_filter, rows) == ["2026-12-15", "2026-12-01", "2026-12-31"]
    # Python writes the same bytes Java does.
    assert position_filter.to_proto().SerializeToString() == proto.SerializeToString()


def test_row_without_trade_date_is_dropped():
    name = _Any()
    name.Pack(wrappers_pb2.StringValue(value="no date"))
    undated = Position(PositionProto(fields=[FieldMapEntry(field=FieldProto.TRADE_NAME, field_value_packed=name)]))
    rows = [undated, _traded_on(_dt.date(2026, 12, 15))]

    assert _kept_days(_december_range(), rows) == ["2026-12-15"]


def test_interleaved_fields_keep_order():
    position_filter = (
        PositionFilter()
        .add_filter(FieldProto.TRADE_DATE, _GE, _DEC_01)
        .add_filter(FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "EQUITY")
        .add_filter(FieldProto.TRADE_DATE, _LE, _DEC_31)
    )
    assert _wire(position_filter).get_filters() == [
        (FieldProto.TRADE_DATE, _GE, _DEC_01),
        (FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "EQUITY"),
        (FieldProto.TRADE_DATE, _LE, _DEC_31),
    ]


def test_same_condition_twice_is_kept_twice():
    position_filter = (
        PositionFilter()
        .add_filter(FieldProto.TRADE_DATE, _GE, _DEC_01)
        .add_filter(FieldProto.TRADE_DATE, _GE, _DEC_01)
    )
    assert len(position_filter.to_proto().filters) == 2
    assert _wire(position_filter).get_filters() == [(FieldProto.TRADE_DATE, _GE, _DEC_01)] * 2


def test_to_proto_packs_strings_and_reads_string_value():
    position_filter = PositionFilter().add_filter(FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "EQUITY")
    entry = position_filter.to_proto().filters[0]
    # Packed StringValue, as Java writes and reads it.
    assert entry.WhichOneof("FieldMapValueOneOf") == "field_value_packed"
    assert entry.field_value_packed.TypeName() == "google.protobuf.StringValue"
    assert _wire(position_filter).get_filters() == [(FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "EQUITY")]

    # string_value, as the JS wrapper writes it, reads back as a str.
    proto = PositionFilterProto(filters=[FieldMapEntry(
        field=FieldProto.ASSET_CLASS, operator=PositionFilterOperator.EQUALS, string_value="EQUITY")])
    assert PositionFilter.from_proto(proto).get_filters() == [
        (FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS, "EQUITY"),
    ]


def test_to_proto_packs_dates_as_local_date():
    entry = _december_range().to_proto().filters[0]
    assert entry.field_value_packed.TypeName() == "fintekkers.models.util.LocalDateProto"
    date = LocalDateProto()
    entry.field_value_packed.Unpack(date)
    assert (date.year, date.month, date.day) == (2026, 12, 1)


def test_enum_fields_are_not_supported():
    with pytest.raises(ValueError):
        PositionFilter().add_filter(FieldProto.POSITION_STATUS, PositionFilterOperator.EQUALS, 1)
    proto = PositionFilterProto(filters=[FieldMapEntry(
        field=FieldProto.TRANSACTION_TYPE, operator=PositionFilterOperator.EQUALS, enum_value=1)])
    with pytest.raises(ValueError):
        PositionFilter.from_proto(proto)
