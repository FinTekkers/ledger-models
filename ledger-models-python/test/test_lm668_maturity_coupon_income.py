"""LM-668: MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41.

- Both resolve by name from the generated bindings (metric 5).
- Every MeasureProto value released in v1.1.140 keeps its number (metric 4),
  read from test-fixtures/measures/v1.1.140-measure-proto.json.
- Both catalog entries are ledger-service's and implemented false, so
  valuation-service never lists them (the d900bf4 failure mode), and
  measure_support answers NOT_IMPLEMENTED for them until LS-306.

The golden cases are in test/golden/test_lm668_golden_cases.py.
"""
import json
from pathlib import Path

import lm676_undo
import lm689_undo
import pytest

from fintekkers.models.position import measure_pb2
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.requests.util.errors import error_pb2
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, measure_support
from fintekkers.wrappers.models.security.product_inputs import _applies_to_any, _lineage, measures_for_input_type

REPO_ROOT = Path(__file__).resolve().parents[2]
CATALOG = REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json"
BASELINE = json.loads((REPO_ROOT / "test-fixtures" / "measures" / "v1.1.140-measure-proto.json").read_text())
FOR_INPUT_TYPE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "measures-for-input-type.json").read_text())
NEW = {"MATURITY_PROFIT_LOSS": 40, "COUPON_INCOME": 41}
DEPENDS_ON = {
    "MATURITY_PROFIT_LOSS": ["TAX_LOTS", "SECURITY_TERMS", "INDEX_RATIO"],
    "COUPON_INCOME": ["TAX_LOTS", "SECURITY_TERMS", "INDEX_RATIO", "ACCRUED_INTEREST", "BILL_FIXINGS"],
}


def _entries() -> dict:
    return {m["name"]: m for m in json.loads(CATALOG.read_text())["measures"]}


@pytest.mark.parametrize("name, number", NEW.items())
def test_resolves_from_generated_bindings(name, number):
    assert measure_pb2.MeasureProto.Value(name) == number
    assert measure_pb2.MeasureProto.Name(number) == name


@pytest.mark.parametrize("name, number", [("LOT_INCOMPLETE", 10), ("SECURITY_TERMS_INCOMPLETE", 11)])
def test_warning_codes_resolve(name, number):
    assert error_pb2.ErrorCode.Value(name) == number


def test_every_released_measure_keeps_its_number():
    assert BASELINE["tag"] == "v1.1.140"
    assert len(BASELINE["values"]) == 38
    for value in BASELINE["values"]:
        assert measure_pb2.MeasureProto.Value(value["name"]) == value["number"], value["name"]
    released = {v["number"] for v in BASELINE["values"]}
    # LM-676 appended DIVIDEND_INCOME = 42 after these (lm676_undo), and
    # LM-689 the option measures 43-50 (lm689_undo).
    later = {n for n, _ in lm676_undo.added_values(".fintekkers.models.position.MeasureProto")}
    later |= {n for n, _ in lm689_undo.added_values(".fintekkers.models.position.MeasureProto")}
    added = {number for number in measure_pb2.MeasureProto.values() if number not in released} - later
    assert added == set(NEW.values())
    # The gap at 6 and reserved 31 stay unused.
    assert 6 not in measure_pb2.MeasureProto.values()
    assert 31 not in measure_pb2.MeasureProto.values()
    assert BASELINE["reserved"] == [31]


@pytest.mark.parametrize("name, number", NEW.items())
def test_catalog_entry(name, number):
    entry = _entries()[name]
    assert entry["enum_value"] == number
    assert entry["computed_by"] == "ledger-service"
    assert entry["implemented"] is False
    assert entry["depends_on"] == DEPENDS_ON[name]
    assert entry["applies_to"] == ["GOV_BOND", "CREDIT_BOND"]
    assert f"MeasureProto.{name}" in entry["formula"]


@pytest.mark.parametrize("name", NEW)
@pytest.mark.parametrize("leaf", ["TBILL", "TREASURY_NOTE", "STRIPS", "TIPS", "TREASURY_FRN", "CORP_BOND"])
def test_applies_to_covers_leaf_through_its_parent(name, leaf):
    # TBILL is not listed: GOV_BOND covers it in hierarchy.json.
    assert leaf not in _entries()[name]["applies_to"]
    assert _applies_to_any(_entries()[name], _lineage(leaf))


@pytest.mark.parametrize("input_type", FOR_INPUT_TYPE["input_types"])
def test_valuation_service_never_lists_them(input_type):
    numbers = set(measures_for_input_type(input_type))
    assert not numbers & set(NEW.values())
    for names in FOR_INPUT_TYPE["input_types"].values():
        assert not set(names) & set(NEW)


@pytest.mark.parametrize("name", NEW)
@pytest.mark.parametrize("leaf", ["TBILL", "TREASURY_NOTE", "TIPS", "CORP_BOND"])
def test_not_implemented_until_ledger_service_ships(name, leaf):
    assert measure_support(measure_pb2.MeasureProto.Value(name), ProductTypeProto.Value(leaf)) \
        == MeasureSupport.NOT_IMPLEMENTED


@pytest.mark.parametrize("name", NEW)
def test_not_applicable_outside_bonds(name):
    assert measure_support(measure_pb2.MeasureProto.Value(name), ProductTypeProto.COMMON_STOCK) \
        == MeasureSupport.NOT_APPLICABLE
