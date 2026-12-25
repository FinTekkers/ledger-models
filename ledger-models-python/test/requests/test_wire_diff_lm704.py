"""wire-diff.py rule lm704 allows exactly the Security.GetValuation additions in
test-fixtures/field-changes/lm-704.json, and nothing else.

Keys use wire-diff's shape() form, with the leading dot. RPCs are not wire
keys; test_lm704_security_valuation.py guards Security.GetValuation.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-704.json").read_text())
ENUM_NUMBERS = REPO_ROOT / "test-fixtures" / "object-type" / "enum-numbers.json"

REQUEST = ".fintekkers.requests.security.SecurityValuationRequestProto"
RESPONSE = ".fintekkers.requests.security.SecurityValuationResponseProto"
PRICE = ".fintekkers.models.price.PriceProto"
OBJECT_TYPE = ".fintekkers.models.util.ObjectTypeProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(f: dict) -> tuple:
    return f"field {f['message']} = {f['number']}", f"{'repeated ' if f.get('repeated') else ''}{f['type']} {f['name']}"


def test_every_fixture_addition_is_allowed():
    assert wire_diff.lm704 in wire_diff.ALLOWED
    for m in SPEC["added_messages"]:
        assert wire_diff.lm704(f"message {m}", None, "message", {})
    for f in SPEC["added"]:
        key, value = _field(f)
        assert wire_diff.lm704(key, None, value, {}), key
    for v in SPEC["added_values"]:
        assert wire_diff.lm704(f"value {v['enum']} = {v['number']}", None, v["name"], {})


def test_the_fixture_is_the_planned_shape():
    assert sorted(SPEC["added_messages"]) == [REQUEST, RESPONSE]
    assert sorted(_field(f) for f in SPEC["added"]) == sorted([
        (f"field {REQUEST} = 1", f"{OBJECT_TYPE} object_type"),
        (f"field {REQUEST} = 2", ".fintekkers.models.util.VersionProto version"),
        (f"field {REQUEST} = 10", ".fintekkers.models.util.UUIDProto security_id"),
        (f"field {REQUEST} = 11", ".fintekkers.models.util.LocalTimestampProto asof_datetime"),
        (f"field {REQUEST} = 12", "repeated .fintekkers.models.position.MeasureProto measures"),
        (f"field {RESPONSE} = 1", f"{OBJECT_TYPE} object_type"),
        (f"field {RESPONSE} = 2", ".fintekkers.models.util.VersionProto version"),
        (f"field {RESPONSE} = 10", ".fintekkers.requests.valuation.ValuationResponseProto valuation"),
        (f"field {RESPONSE} = 11", f"{PRICE} security_price"),
        (f"field {RESPONSE} = 12", f"{PRICE} underlier_price"),
    ])
    assert [(v["number"], v["name"]) for v in SPEC["added_values"]] == [
        (147, "OBJECT_TYPE_SECURITY_VALUATION_REQUEST"), (148, "OBJECT_TYPE_SECURITY_VALUATION_RESPONSE")]


def test_a_changed_tag_or_existing_key_is_rejected():
    # security_price moved from 11 to 13, and an existing ObjectTypeProto value renamed.
    assert not wire_diff.lm704(f"field {RESPONSE} = 13", None, f"{PRICE} security_price", {})
    assert not wire_diff.lm704(f"value {OBJECT_TYPE} = 146", "OBJECT_TYPE_PRICE_SERIES_RESPONSE",
                               "OBJECT_TYPE_SECURITY_VALUATION_REQUEST", {})
    # A fixture field cannot be retyped or removed later.
    assert not wire_diff.lm704(f"field {RESPONSE} = 11", f"{PRICE} security_price", None, {})
    # No field of a reused message may change.
    assert not wire_diff.lm704("field .fintekkers.requests.valuation.ValuationResponseProto = 110", None,
                               f"{PRICE} security_price_used", {})


def test_an_extra_or_retyped_field_is_rejected():
    assert not wire_diff.lm704(f"field {RESPONSE} = 13", None, f"repeated {PRICE} prices", {})
    assert not wire_diff.lm704(f"field {REQUEST} = 13", None, ".fintekkers.models.util.UUIDProto underlier_id", {})
    assert not wire_diff.lm704(f"field {RESPONSE} = 11", None, ".fintekkers.models.util.DecimalValueProto security_price",
                               {})


def test_enum_numbers_has_both_values_and_no_number_used_twice():
    numbers = json.loads(ENUM_NUMBERS.read_text())
    assert len(set(numbers.values())) == len(numbers)
    assert numbers["OBJECT_TYPE_SECURITY_VALUATION_REQUEST"] == 147
    assert numbers["OBJECT_TYPE_SECURITY_VALUATION_RESPONSE"] == 148
