"""wire-diff.py rule lm654 allows exactly FieldProto TRADE_NAME = 34. Another
number or name, any change to STRATEGY = 11, or any change to an existing key
(a renumber or removal), is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-654.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-654.json").read_text())
FIELD = ".fintekkers.models.position.FieldProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {f"value {FIELD} = 34": "TRADE_NAME"}


def test_the_rule_is_exactly_the_addition():
    assert wire_diff.LM654 == ADDITIONS
    assert SPEC["item"] == "LM-654"


def test_the_addition_is_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm654(key, None, new, {}), key


def test_another_number_or_name_is_rejected():
    assert not wire_diff.lm654(f"value {FIELD} = 35", None, "TRADE_NAME", {})
    assert not wire_diff.lm654(f"value {FIELD} = 34", None, "TRADENAME", {})


def test_strategy_cannot_change():
    assert not wire_diff.lm654(f"value {FIELD} = 11", "STRATEGY", "TRADE_NAME", {})
    assert not wire_diff.lm654(f"value {FIELD} = 11", "STRATEGY", None, {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm654(key, new, new, {}), key
        assert not wire_diff.lm654(key, new, None, {}), key


def test_lm654_is_in_allowed():
    assert wire_diff.lm654 in wire_diff.ALLOWED
