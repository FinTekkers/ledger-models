"""wire-diff.py rule lm571 allows exactly BondInput.yield_to_maturity = 3,
a DecimalValueProto.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-571.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
ADDED = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-571.json").read_text())["added"]
VALUATION = ".fintekkers.requests.valuation"
BOND_INPUT = f"{VALUATION}.BondInput"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _key(message: str, number: int) -> str:
    return f"field {message} = {number}"


def test_the_addition_is_allowed():
    assert [(f["message"], f["number"], f["name"], f["type"]) for f in ADDED] == [
        (BOND_INPUT, 3, "yield_to_maturity", wire_diff.DECIMAL),
    ]
    assert wire_diff.lm571(_key(BOND_INPUT, 3), None, f"{wire_diff.DECIMAL} yield_to_maturity", {})


def test_another_number_or_name_is_rejected():
    assert not wire_diff.lm571(_key(BOND_INPUT, 4), None, f"{wire_diff.DECIMAL} yield_to_maturity", {})
    assert not wire_diff.lm571(_key(BOND_INPUT, 3), None, f"{wire_diff.DECIMAL} yield", {})


def test_another_input_type_is_rejected():
    for message in ("TipsInput", "FrnInput", "MbsInput"):
        for number in (3, 6, 12, 21):
            assert not wire_diff.lm571(_key(f"{VALUATION}.{message}", number), None,
                                       f"{wire_diff.DECIMAL} yield_to_maturity", {})


def test_another_type_is_rejected():
    assert not wire_diff.lm571(_key(BOND_INPUT, 3), None, "double yield_to_maturity", {})
    assert not wire_diff.lm571(_key(BOND_INPUT, 3), None, "string yield_to_maturity", {})


def test_a_changed_or_removed_field_is_rejected():
    # clean_price (2) and yield_convention (30) keep their meaning; field 3 cannot be retyped later.
    assert not wire_diff.lm571(_key(BOND_INPUT, 2), f"{wire_diff.DECIMAL} clean_price",
                               f"{wire_diff.DECIMAL} yield_to_maturity", {})
    assert not wire_diff.lm571(_key(BOND_INPUT, 2), f"{wire_diff.DECIMAL} clean_price", None, {})
    assert not wire_diff.lm571(_key(BOND_INPUT, 30), f"{VALUATION}.YieldConventionProto yield_convention", None, {})
    assert not wire_diff.lm571(_key(BOND_INPUT, 3), f"{wire_diff.DECIMAL} yield_to_maturity", "double yield_to_maturity", {})


def test_lm571_is_in_allowed():
    assert wire_diff.lm571 in wire_diff.ALLOWED
