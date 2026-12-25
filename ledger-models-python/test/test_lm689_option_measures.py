"""LM-689: the option measures MODEL_PRICE = 43 to DELTA_SHARES = 50 and the
reasons EXPIRED = 12 to NO_IMPLIED_VOLATILITY = 15.

- The eight measures resolve by name to their measure.proto numbers, each
  above 42 (metric 1).
- Each new catalog entry applies to EQUITY_OPTION only, and they are appended
  after every existing entry (metric 2; the comparison with main is in the
  PR, no "before" snapshot is committed).
- The four reasons resolve by name, and travel in the existing
  PositionProto.warnings, one per absent measure (metric 3).
- A missing option measure is never read as 0 (guardrail).
"""
import json
from decimal import Decimal
from pathlib import Path

import lm689_undo
import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_pb2 import PositionProto
from fintekkers.models.position.position_util_pb2 import MeasureMapEntry
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.requests.util.errors.error_pb2 import ErrorCode, WarningProto
from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, measure_support
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil

REPO_ROOT = Path(__file__).resolve().parents[2]
CATALOG = REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json"
MEASURES = {
    "MODEL_PRICE": 43,
    "IMPLIED_VOLATILITY": 44,
    "DELTA": 45,
    "GAMMA": 46,
    "VEGA": 47,
    "THETA": 48,
    "RHO": 49,
    "DELTA_SHARES": 50,
}
REASONS = {
    "EXPIRED": 12,
    "MISSING_INPUT": 13,
    "PRICE_BELOW_EXERCISE_VALUE": 14,
    "NO_IMPLIED_VOLATILITY": 15,
}


@pytest.mark.parametrize("name, number", MEASURES.items())
def test_measure_resolves_by_name_above_42(name, number):
    assert MeasureProto.Value(name) == number
    assert number > 42


def test_the_fixture_lists_exactly_these_values():
    assert lm689_undo.added_values(".fintekkers.models.position.MeasureProto") == {
        (n, name) for name, n in MEASURES.items()}
    assert lm689_undo.added_values(".fintekkers.requests.util.errors.ErrorCode") == {
        (n, name) for name, n in REASONS.items()}


def test_each_new_entry_applies_to_equity_option_only():
    entries = {m["name"]: m for m in json.loads(CATALOG.read_text())["measures"]}
    for name, number in MEASURES.items():
        assert entries[name]["enum_value"] == number, name
        assert entries[name]["applies_to"] == ["EQUITY_OPTION"], name


@pytest.mark.parametrize("name", MEASURES)
def test_supported_on_equity_vanilla_and_not_applicable_on_stock(name):
    # LM-691 marks them implemented (valuation-service VS-262).
    measure = MeasureProto.Value(name)
    assert measure_support(measure, ProductTypeProto.EQUITY_VANILLA) is MeasureSupport.SUPPORTED
    assert measure_support(measure, ProductTypeProto.COMMON_STOCK) is MeasureSupport.NOT_APPLICABLE


def test_new_entries_are_appended_and_undo_removes_only_them():
    shipped = json.loads(CATALOG.read_text())
    assert [m["name"] for m in shipped["measures"][-len(MEASURES):]] == list(MEASURES)
    undone = lm689_undo.undo_catalog(shipped)
    assert undone["measures"] == shipped["measures"][:-len(MEASURES)]
    assert {k: v for k, v in undone.items() if k != "measures"} == {
        k: v for k, v in shipped.items() if k != "measures"}


@pytest.mark.parametrize("name, number", REASONS.items())
def test_reason_resolves_by_name(name, number):
    assert ErrorCode.Value(name) == number


def test_existing_error_codes_keep_their_numbers():
    assert ErrorCode.Value("SECURITY_TERMS_INCOMPLETE") == 11
    assert ErrorCode.Value("LOT_INCOMPLETE") == 10


def test_reasons_round_trip_in_position_warnings_one_per_measure():
    proto = PositionProto(warnings=[
        WarningProto(code=ErrorCode.EXPIRED, measure=MeasureProto.DELTA),
        WarningProto(code=ErrorCode.PRICE_BELOW_EXERCISE_VALUE, measure=MeasureProto.IMPLIED_VOLATILITY),
    ])

    parsed = PositionProto.FromString(proto.SerializeToString())

    assert [(w.code, w.measure) for w in parsed.warnings] == [
        (ErrorCode.EXPIRED, MeasureProto.DELTA),
        (ErrorCode.PRICE_BELOW_EXERCISE_VALUE, MeasureProto.IMPLIED_VOLATILITY),
    ]


def _position_with_model_price() -> Position:
    return Position(PositionProto(measures=[
        MeasureMapEntry(measure=MeasureProto.MODEL_PRICE,
                        measure_decimal_value=ProtoSerializationUtil.serialize(Decimal("4.125"))),
        # An entry with no decimal is absent, not 0.
        MeasureMapEntry(measure=MeasureProto.DELTA),
    ]))


def test_a_missing_option_measure_is_never_read_as_zero():
    position = _position_with_model_price()

    assert position.get_measure_value(MeasureProto.MODEL_PRICE) == Decimal("4.125")
    with pytest.raises(ValueError):
        position.get_measure_value(MeasureProto.DELTA_SHARES)
    with pytest.raises(ValueError):
        position.get_measure_value(MeasureProto.DELTA)
