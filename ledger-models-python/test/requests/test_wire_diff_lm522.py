"""wire-diff.py rule lm522, as moved by LM-527, allows exactly
BondInput.yield_convention = 30 (YieldConventionProto) as an addition, and
ValuationRequestProto.yield_convention = 90 as a removal only when head reserves
both tag 90 and the name yield_convention. A field on another input type, on
another tag or retyped, a removal without both reservations, and any change to
an existing field or value are rejected.

shape() records message reservations one key per number (message reserved
ranges are end-exclusive in the descriptor).

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-522.json.
"""
import importlib.util
from pathlib import Path

from google.protobuf import descriptor_pb2

REPO_ROOT = Path(__file__).resolve().parents[3]
VALUATION = ".fintekkers.requests.valuation"
CONVENTION = f"{VALUATION}.YieldConventionProto"
BOND = f"{VALUATION}.BondInput"
REQUEST = f"{VALUATION}.ValuationRequestProto"
TIPS = f"{VALUATION}.TipsInput"
FRN = f"{VALUATION}.FrnInput"
MBS = f"{VALUATION}.MbsInput"
TYPED = f"{CONVENTION} yield_convention"
RESERVED = {f"reserved {REQUEST} = 90": "reserved", f"reserved-name {REQUEST} yield_convention": "reserved"}

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


def _shape_of_message(*ranges, names=()) -> dict:
    fds = descriptor_pb2.FileDescriptorSet()
    file = fds.file.add(name="t.proto", package="t", syntax="proto3")
    message = file.message_type.add(name="M")
    for start, end in ranges:
        message.reserved_range.add(start=start, end=end)
    message.reserved_name.extend(names)
    return wire_diff.shape(fds)


# --- shape() -----------------------------------------------------------------

def test_shape_records_a_single_message_reservation():
    shape = _shape_of_message((90, 91), names=["yield_convention"])
    assert shape["reserved .t.M = 90"] == "reserved"
    assert shape["reserved-name .t.M yield_convention"] == "reserved"
    assert "reserved .t.M = 91" not in shape


def test_shape_expands_a_message_range_end_exclusive():
    # `reserved 3 to 5;` is start 3, end 6 in the descriptor.
    shape = _shape_of_message((3, 6))
    assert {k for k in shape if k.startswith("reserved ")} == {
        "reserved .t.M = 3", "reserved .t.M = 4", "reserved .t.M = 5"}
    assert "reserved .t.M = 6" not in shape


# --- lm522 -------------------------------------------------------------------

def test_the_bond_input_addition_is_allowed():
    assert wire_diff.lm522(_field(BOND, 30), None, TYPED, {})


def test_the_request_removal_is_allowed_with_both_reservations():
    assert wire_diff.lm522(_field(REQUEST, 90), TYPED, None, RESERVED)
    for key in RESERVED:
        assert wire_diff.lm522(key, None, "reserved", RESERVED)


def test_the_request_removal_is_rejected_without_either_reservation():
    for missing in RESERVED:
        head = {k: v for k, v in RESERVED.items() if k != missing}
        assert not wire_diff.lm522(_field(REQUEST, 90), TYPED, None, head)
    assert not wire_diff.lm522(_field(REQUEST, 90), TYPED, None, {})


def test_another_input_type_tag_or_type_is_rejected():
    for message in (TIPS, FRN, MBS):
        assert not wire_diff.lm522(_field(message, 30), None, TYPED, {})
    assert not wire_diff.lm522(_field(BOND, 31), None, TYPED, {})
    assert not wire_diff.lm522(_field(BOND, 30), None, "int32 yield_convention", {})
    assert not wire_diff.lm522(_field(BOND, 30), None, f"repeated {CONVENTION} yield_convention", {})
    assert not wire_diff.lm522(_field(BOND, 30), None, f"{CONVENTION} convention", {})


def test_the_request_field_is_not_allowed_back_or_retyped():
    assert not wire_diff.lm522(_field(REQUEST, 90), None, TYPED, RESERVED)
    assert not wire_diff.lm522(_field(REQUEST, 90), TYPED, "int32 yield_convention", RESERVED)
    assert not wire_diff.lm522(f"reserved {REQUEST} = 91", None, "reserved", RESERVED)
    assert not wire_diff.lm522(f"reserved-name {REQUEST} convention", None, "reserved", RESERVED)


def test_a_changed_or_removed_existing_field_or_value_is_rejected():
    assert not wire_diff.lm522(_field(BOND, 30), TYPED, None, {})
    assert not wire_diff.lm522(f"value {CONVENTION} = 1", "STREET", "SIMPLE", {})
    assert not wire_diff.lm522(f"value {CONVENTION} = 2", None, "STREET", {})
    assert not wire_diff.lm522(_field(BOND, 20), f"{VALUATION}.CostBasisInput cost_basis", None, {})
    assert not wire_diff.lm522(f"message {VALUATION}.StreetYieldRequestProto", None, "message", {})


def test_lm522_is_in_allowed():
    assert wire_diff.lm522 in wire_diff.ALLOWED
