"""wire-diff.py rule lm531 allows exactly the PriceProto field 10 rename
mid -> price (same number and type). Any other change, including to field
10's number or type, is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-531.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-531.json").read_text())
PRICE = ".fintekkers.models.price.PriceProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(number: int) -> str:
    return f"field {PRICE} = {number}"


def test_the_spec_is_the_lm531_change():
    assert SPEC == {"item": "LM-531", "renamed": [
        {"message": PRICE, "number": 10, "type": DECIMAL, "old_name": "mid", "new_name": "price"}]}


def test_the_rename_is_allowed():
    assert wire_diff.lm531(_field(10), f"{DECIMAL} mid", f"{DECIMAL} price", {})


def test_field_10_changing_type_is_rejected():
    assert not wire_diff.lm531(_field(10), f"{DECIMAL} mid", "double price", {})
    assert not wire_diff.lm531(_field(10), f"{DECIMAL} mid", "string price", {})
    assert not wire_diff.lm531(_field(10), f"{DECIMAL} mid", f"repeated {DECIMAL} price", {})


def test_field_10_changing_number_is_rejected():
    # A renumber shows as field 10 removed and the name added elsewhere.
    assert not wire_diff.lm531(_field(10), f"{DECIMAL} mid", None, {})
    assert not wire_diff.lm531(_field(16), None, f"{DECIMAL} price", {})
    assert not wire_diff.lm531(_field(14), f"{DECIMAL} bid", f"{DECIMAL} price", {})


def test_another_name_or_direction_for_field_10_is_rejected():
    assert not wire_diff.lm531(_field(10), f"{DECIMAL} mid", f"{DECIMAL} last_price", {})
    assert not wire_diff.lm531(_field(10), f"{DECIMAL} price", f"{DECIMAL} mid", {})
    assert not wire_diff.lm531(_field(10), None, f"{DECIMAL} price", {})


def test_bid_ask_and_other_fields_are_untouched():
    assert not wire_diff.lm531(_field(14), f"{DECIMAL} bid", None, {})
    assert not wire_diff.lm531(_field(15), f"{DECIMAL} ask", f"{DECIMAL} offer", {})
    assert not wire_diff.lm531(_field(17), None, f"{DECIMAL} last", {})
    assert not wire_diff.lm531(_field(13), ".fintekkers.models.price.PriceSourceProto price_source", None, {})


def test_lm531_is_in_allowed():
    assert wire_diff.lm531 in wire_diff.ALLOWED
