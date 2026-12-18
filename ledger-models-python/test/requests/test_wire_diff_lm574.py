"""wire-diff.py rule lm574 allows exactly CostBasisInput.include_lot_breakdown
= 3 (bool), message LotCostBasisProto (uint32 lot_index = 1,
DecimalValueProto adjusted_cost_basis = 2 and unadjusted_cost_basis = 3) and
ValuationResponseProto.lot_cost_basis = 80 (repeated). A TaxLotProto field,
another number or type, a missing repeated, or any change to an existing key
(a renumber, retype or removal) is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-574.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-574.json").read_text())
VALUATION = ".fintekkers.requests.valuation"
COST_BASIS = f"{VALUATION}.CostBasisInput"
LOT_COST_BASIS = f"{VALUATION}.LotCostBasisProto"
RESPONSE = f"{VALUATION}.ValuationResponseProto"
TAX_LOT = ".fintekkers.models.position.TaxLotProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


ADDITIONS = {
    f"message {LOT_COST_BASIS}": "message",
    _field(COST_BASIS, 3): "bool include_lot_breakdown",
    _field(LOT_COST_BASIS, 1): "uint32 lot_index",
    _field(LOT_COST_BASIS, 2): f"{DECIMAL} adjusted_cost_basis",
    _field(LOT_COST_BASIS, 3): f"{DECIMAL} unadjusted_cost_basis",
    _field(RESPONSE, 80): f"repeated {LOT_COST_BASIS} lot_cost_basis",
}


def test_the_rule_is_exactly_the_six_additions():
    assert len(wire_diff.LM574) == 6
    assert wire_diff.LM574 == ADDITIONS
    assert SPEC["item"] == "LM-574"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm574(key, None, new, {}), key


def test_a_tax_lot_field_is_rejected():
    assert not wire_diff.lm574(_field(TAX_LOT, 4), None, "uint32 lot_id", {})
    assert not wire_diff.lm574(_field(TAX_LOT, 4), None, "string id", {})
    # lm364 still holds TaxLotProto to exactly fields 1-3.
    assert not wire_diff.lm364(_field(TAX_LOT, 4), None, "uint32 lot_id", {})
    assert [k for k in wire_diff.LM364 if k.startswith(f"field {TAX_LOT} = ")] == [
        _field(TAX_LOT, n) for n in (1, 2, 3)]


def test_another_type_or_label_is_rejected():
    assert not wire_diff.lm574(_field(COST_BASIS, 3), None, "int32 include_lot_breakdown", {})
    assert not wire_diff.lm574(_field(RESPONSE, 80), None, f"{LOT_COST_BASIS} lot_cost_basis", {})
    assert not wire_diff.lm574(_field(LOT_COST_BASIS, 1), None, "int32 lot_index", {})


def test_another_number_is_rejected():
    assert not wire_diff.lm574(_field(LOT_COST_BASIS, 4), None, f"{DECIMAL} quantity", {})
    assert not wire_diff.lm574(_field(COST_BASIS, 4), None, "bool include_lot_breakdown", {})
    assert not wire_diff.lm574(_field(RESPONSE, 81), None, f"repeated {LOT_COST_BASIS} lot_cost_basis", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm574(key, new, new, {}), key
        assert not wire_diff.lm574(key, new, None, {}), key
    assert not wire_diff.lm574(_field(COST_BASIS, 2), f"repeated {TAX_LOT} lots", None, {})


def test_lm574_is_in_allowed():
    assert wire_diff.lm574 in wire_diff.ALLOWED
