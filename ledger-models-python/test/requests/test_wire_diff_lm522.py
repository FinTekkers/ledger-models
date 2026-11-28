"""wire-diff.py rule lm522 allows exactly YieldConventionProto (COMPOUNDED = 0,
STREET = 1) and ValuationRequestProto.yield_convention = 90, all as additions. A
renumbered or retyped addition, an unlisted new message or field (including
yield_convention on BondInput or another input type), and any
change to an existing field or value are rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-522.json.
"""
import importlib.util
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
VALUATION = ".fintekkers.requests.valuation"
CONVENTION = f"{VALUATION}.YieldConventionProto"
BOND = f"{VALUATION}.BondInput"
REQUEST = f"{VALUATION}.ValuationRequestProto"
TIPS = f"{VALUATION}.TipsInput"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


def test_the_additions_are_allowed():
    assert wire_diff.lm522(f"enum {CONVENTION}", None, "enum", {})
    assert wire_diff.lm522(f"value {CONVENTION} = 0", None, "COMPOUNDED", {})
    assert wire_diff.lm522(f"value {CONVENTION} = 1", None, "STREET", {})
    assert wire_diff.lm522(_field(REQUEST, 90), None, f"{CONVENTION} yield_convention", {})
    assert len(wire_diff.LM522) == 4


def test_a_renumbered_addition_is_rejected():
    assert not wire_diff.lm522(f"value {CONVENTION} = 2", None, "STREET", {})
    assert not wire_diff.lm522(f"value {CONVENTION} = 0", None, "STREET", {})
    assert not wire_diff.lm522(_field(REQUEST, 91), None, f"{CONVENTION} yield_convention", {})


def test_a_retyped_field_90_is_rejected():
    assert not wire_diff.lm522(_field(REQUEST, 90), None, "int32 yield_convention", {})
    assert not wire_diff.lm522(_field(REQUEST, 90), None, f"repeated {CONVENTION} yield_convention", {})
    assert not wire_diff.lm522(_field(REQUEST, 90), None, f"{CONVENTION} convention", {})


def test_an_unlisted_message_or_field_is_rejected():
    assert not wire_diff.lm522(f"message {VALUATION}.StreetYieldRequestProto", None, "message", {})
    assert not wire_diff.lm522(_field(BOND, 3), None, f"{CONVENTION} yield_convention", {})
    assert not wire_diff.lm522(_field(TIPS, 3), None, f"{CONVENTION} yield_convention", {})
    assert not wire_diff.lm522(_field(CONVENTION, 1), None, "string name", {})


def test_a_changed_or_removed_existing_field_or_value_is_rejected():
    assert not wire_diff.lm522(_field(REQUEST, 90), f"{CONVENTION} yield_convention", None, {})
    assert not wire_diff.lm522(f"value {CONVENTION} = 1", "STREET", "SIMPLE", {})
    assert not wire_diff.lm522(_field(BOND, 20), f"{VALUATION}.CostBasisInput cost_basis", None, {})


def test_lm522_is_in_allowed():
    assert wire_diff.lm522 in wire_diff.ALLOWED
