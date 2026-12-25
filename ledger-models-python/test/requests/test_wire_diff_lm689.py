"""wire-diff.py rule lm689 allows exactly MeasureProto MODEL_PRICE = 43,
IMPLIED_VOLATILITY = 44, DELTA = 45, GAMMA = 46, VEGA = 47, THETA = 48,
RHO = 49 and DELTA_SHARES = 50, and ErrorCode EXPIRED = 12, MISSING_INPUT =
13, PRICE_BELOW_EXERCISE_VALUE = 14 and NO_IMPLIED_VOLATILITY = 15. A
renumber, a rename, an unlisted value, a new field or message, or any change
to an existing key is rejected: the reasons travel only in the existing
PositionProto.warnings.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-689.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-689.json").read_text())
MEASURE = ".fintekkers.models.position.MeasureProto"
ERROR = ".fintekkers.requests.util.errors.ErrorCode"
WARNING = ".fintekkers.requests.util.errors.WarningProto"
POSITION = ".fintekkers.models.position.PositionProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"value {MEASURE} = 43": "MODEL_PRICE",
    f"value {MEASURE} = 44": "IMPLIED_VOLATILITY",
    f"value {MEASURE} = 45": "DELTA",
    f"value {MEASURE} = 46": "GAMMA",
    f"value {MEASURE} = 47": "VEGA",
    f"value {MEASURE} = 48": "THETA",
    f"value {MEASURE} = 49": "RHO",
    f"value {MEASURE} = 50": "DELTA_SHARES",
    f"value {ERROR} = 12": "EXPIRED",
    f"value {ERROR} = 13": "MISSING_INPUT",
    f"value {ERROR} = 14": "PRICE_BELOW_EXERCISE_VALUE",
    f"value {ERROR} = 15": "NO_IMPLIED_VOLATILITY",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM689 == ADDITIONS
    assert SPEC["item"] == "LM-689"
    assert SPEC["added"] == [] and SPEC["added_enums"] == []


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm689(key, None, new, {}), key


def test_a_renumber_is_rejected():
    assert not wire_diff.lm689(f"value {MEASURE} = 51", None, "DELTA_SHARES", {})
    assert not wire_diff.lm689(f"value {MEASURE} = 6", None, "MODEL_PRICE", {})
    assert not wire_diff.lm689(f"value {MEASURE} = 31", None, "DELTA", {})
    assert not wire_diff.lm689(f"value {ERROR} = 16", None, "EXPIRED", {})


def test_a_rename_is_rejected():
    assert not wire_diff.lm689(f"value {MEASURE} = 44", None, "IMPLIED_VOL", {})
    assert not wire_diff.lm689(f"value {MEASURE} = 50", None, "DELTA_EQUIVALENT", {})
    assert not wire_diff.lm689(f"value {ERROR} = 13", None, "INPUT_MISSING", {})
    # An existing value renamed.
    assert not wire_diff.lm689(f"value {MEASURE} = 42", "DIVIDEND_INCOME", "DIVIDENDS", {})
    assert not wire_diff.lm689(f"value {ERROR} = 11", "SECURITY_TERMS_INCOMPLETE", "EXPIRED", {})


def test_an_unlisted_value_is_rejected():
    assert not wire_diff.lm689(f"value {MEASURE} = 51", None, "VANNA", {})
    assert not wire_diff.lm689(f"value {ERROR} = 16", None, "NO_UNDERLYING_PRICE", {})


def test_a_new_field_or_message_is_rejected():
    assert not wire_diff.lm689(f"field {WARNING} = 5", None, f"{ERROR} reason", {})
    assert not wire_diff.lm689(f"field {WARNING} = 5", None, "repeated string reasons", {})
    assert not wire_diff.lm689(f"field {POSITION} = 30", None, f"repeated {WARNING} option_warnings", {})
    assert not wire_diff.lm689(".fintekkers.models.position.OptionReasonProto", None, "message", {})
    assert not wire_diff.lm689("message .fintekkers.models.position.OptionReasonProto", None, "message", {})
    assert not wire_diff.lm689("enum .fintekkers.models.position.OptionReasonProto", None, "enum", {})


def test_a_change_to_an_existing_key_is_rejected():
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm689(key, new, new, {}), key
        assert not wire_diff.lm689(key, new, None, {}), key


def test_lm689_is_in_allowed():
    assert wire_diff.lm689 in wire_diff.ALLOWED
