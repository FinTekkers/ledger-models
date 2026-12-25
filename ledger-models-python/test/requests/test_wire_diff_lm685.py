"""wire-diff.py rule lm685 allows exactly OptionDetailsProto (fields 1-9) with
nested enums OptionType, ExerciseStyle and SettlementType,
SecurityProto.option_details = 208, ProductTypeProto EQUITY_VANILLA = 70 and
FieldViolationProto.code = 4. A renumber, a rename, a retype, an unlisted
field or value, or any change to an existing key is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-685.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-685.json").read_text())
SECURITY = ".fintekkers.models.security.SecurityProto"
OPTION = ".fintekkers.models.security.OptionDetailsProto"
OPTION_TYPE = f"{OPTION}.OptionType"
EXERCISE = f"{OPTION}.ExerciseStyle"
SETTLEMENT = f"{OPTION}.SettlementType"
PRODUCT_TYPE = ".fintekkers.models.security.ProductTypeProto"
VIOLATION = ".fintekkers.requests.util.errors.FieldViolationProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"
DATE = ".fintekkers.models.util.LocalDateProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"message {OPTION}": "message",
    f"field {OPTION} = 1": f"{OPTION_TYPE} option_type",
    f"field {OPTION} = 2": f"{DECIMAL} strike",
    f"field {OPTION} = 3": f"{DATE} expiry_date",
    f"field {OPTION} = 4": f"{EXERCISE} exercise_style",
    f"field {OPTION} = 5": f"{DECIMAL} multiplier",
    f"field {OPTION} = 6": f"{SETTLEMENT} settlement_type",
    f"field {OPTION} = 7": f"{SECURITY} underlier",
    f"field {OPTION} = 8": "string root_symbol",
    f"field {OPTION} = 9": f"{PRODUCT_TYPE} underlier_product_type",
    f"enum {OPTION_TYPE}": "enum",
    f"value {OPTION_TYPE} = 0": "OPTION_TYPE_UNKNOWN",
    f"value {OPTION_TYPE} = 1": "CALL",
    f"value {OPTION_TYPE} = 2": "PUT",
    f"enum {EXERCISE}": "enum",
    f"value {EXERCISE} = 0": "EXERCISE_STYLE_UNKNOWN",
    f"value {EXERCISE} = 1": "AMERICAN",
    f"value {EXERCISE} = 2": "EUROPEAN",
    f"enum {SETTLEMENT}": "enum",
    f"value {SETTLEMENT} = 0": "SETTLEMENT_TYPE_UNKNOWN",
    f"value {SETTLEMENT} = 1": "PHYSICAL",
    f"value {SETTLEMENT} = 2": "CASH_SETTLED",
    f"field {SECURITY} = 208": f"{OPTION} option_details",
    f"value {PRODUCT_TYPE} = 70": "EQUITY_VANILLA",
    f"field {VIOLATION} = 4": "string code",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM685 == ADDITIONS
    assert SPEC["item"] == "LM-685"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm685(key, None, new, {}), key


def test_a_renumber_is_rejected():
    assert not wire_diff.lm685(f"field {SECURITY} = 207", None, f"{OPTION} option_details", {})
    assert not wire_diff.lm685(f"field {SECURITY} = 209", None, f"{OPTION} option_details", {})
    assert not wire_diff.lm685(f"value {PRODUCT_TYPE} = 62", None, "EQUITY_VANILLA", {})
    assert not wire_diff.lm685(f"field {VIOLATION} = 5", None, "string code", {})
    assert not wire_diff.lm685(f"field {OPTION} = 10", None, "string root_symbol", {})


def test_a_rename_or_retype_is_rejected():
    assert not wire_diff.lm685(f"field {OPTION} = 2", None, "double strike", {})
    assert not wire_diff.lm685(f"field {OPTION} = 5", None, "int32 multiplier", {})
    assert not wire_diff.lm685(f"field {OPTION} = 2", None, f"{DECIMAL} strike_price", {})
    assert not wire_diff.lm685(f"field {VIOLATION} = 4", None, f"{OPTION_TYPE} code", {})
    assert not wire_diff.lm685(f"value {PRODUCT_TYPE} = 70", None, "EQUITY_OPTION", {})
    # An existing field renamed or removed.
    assert not wire_diff.lm685(f"field {VIOLATION} = 3", "string message", "string text", {})
    assert not wire_diff.lm685(f"field {SECURITY} = 207", ".fintekkers.models.security.MbsExtensionProto mbs_extension", None, {})


def test_an_unlisted_field_or_value_is_rejected():
    assert not wire_diff.lm685(f"field {OPTION} = 10", None, "string osi", {})
    assert not wire_diff.lm685(f"value {OPTION_TYPE} = 3", None, "BINARY", {})
    assert not wire_diff.lm685(f"value {EXERCISE} = 3", None, "BERMUDAN", {})
    assert not wire_diff.lm685(f"value {PRODUCT_TYPE} = 71", None, "FX_VANILLA", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm685(key, new, new, {}), key
        assert not wire_diff.lm685(key, new, None, {}), key


def test_lm685_is_in_allowed():
    assert wire_diff.lm685 in wire_diff.ALLOWED
