"""wire-diff.py rule lm652 allows exactly enum StrategyRoleProto
(UNKNOWN_STRATEGY_ROLE, CUSTOMER_PRINCIPAL, BUSINESS_INCOME) and
StrategyProto.role = 12. Another number, type or value, or any change to an
existing key (a renumber, retype or removal), is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-652.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-652.json").read_text())
STRATEGY = ".fintekkers.models.strategy"
ROLE = f"{STRATEGY}.StrategyRoleProto"
STRATEGY_PROTO = f"{STRATEGY}.StrategyProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"enum {ROLE}": "enum",
    f"value {ROLE} = 0": "UNKNOWN_STRATEGY_ROLE",
    f"value {ROLE} = 1": "CUSTOMER_PRINCIPAL",
    f"value {ROLE} = 2": "BUSINESS_INCOME",
    f"field {STRATEGY_PROTO} = 12": f"{ROLE} role",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM652 == ADDITIONS
    assert SPEC["item"] == "LM-652"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm652(key, None, new, {}), key


def test_another_number_type_or_name_is_rejected():
    assert not wire_diff.lm652(f"field {STRATEGY_PROTO} = 13", None, f"{ROLE} role", {})
    assert not wire_diff.lm652(f"field {STRATEGY_PROTO} = 12", None, "int32 role", {})
    assert not wire_diff.lm652(f"field {STRATEGY_PROTO} = 12", None, f"{ROLE} strategy_role", {})
    assert not wire_diff.lm652(f"value {ROLE} = 0", None, "UNKNOWN", {})
    assert not wire_diff.lm652(f"value {ROLE} = 3", None, "HOUSE", {})


def test_an_existing_strategy_field_cannot_change():
    # Fields 1, 2 and 5-11 keep their number, name and type.
    assert not wire_diff.lm652(f"field {STRATEGY_PROTO} = 10", "string strategy_name", "string name", {})
    assert not wire_diff.lm652(f"field {STRATEGY_PROTO} = 11", f"{STRATEGY_PROTO} parent", None, {})
    assert not wire_diff.lm652(f"field {STRATEGY_PROTO} = 7", "bool is_link", f"{ROLE} role", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm652(key, new, new, {}), key
        assert not wire_diff.lm652(key, new, None, {}), key


def test_lm652_is_in_allowed():
    assert wire_diff.lm652 in wire_diff.ALLOWED
