"""wire-diff.py rule lm644 allows exactly enum SettlementStatusProto
(UNSPECIFIED, PENDING, SETTLED), TransactionProto.settlement_status = 17,
TransactionTypeProto FEE = 9 and FieldProto SETTLEMENT_STATUS = 33. Another
number, type or value, any PositionStatusProto change, or any change to an
existing key (a renumber, retype or removal), is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-644.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-644.json").read_text())
TRANSACTION = ".fintekkers.models.transaction"
STATUS = f"{TRANSACTION}.SettlementStatusProto"
TRANSACTION_PROTO = f"{TRANSACTION}.TransactionProto"
TRANSACTION_TYPE = f"{TRANSACTION}.TransactionTypeProto"
FIELD = ".fintekkers.models.position.FieldProto"
POSITION_STATUS = ".fintekkers.models.position.PositionStatusProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"enum {STATUS}": "enum",
    f"value {STATUS} = 0": "UNSPECIFIED",
    f"value {STATUS} = 1": "PENDING",
    f"value {STATUS} = 2": "SETTLED",
    f"field {TRANSACTION_PROTO} = 17": f"{STATUS} settlement_status",
    f"value {TRANSACTION_TYPE} = 9": "FEE",
    f"value {FIELD} = 33": "SETTLEMENT_STATUS",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM644 == ADDITIONS
    assert SPEC["item"] == "LM-644"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm644(key, None, new, {}), key


def test_another_number_type_or_name_is_rejected():
    assert not wire_diff.lm644(f"field {TRANSACTION_PROTO} = 18", None, f"{STATUS} settlement_status", {})
    assert not wire_diff.lm644(f"field {TRANSACTION_PROTO} = 17", None, "int32 settlement_status", {})
    assert not wire_diff.lm644(f"value {TRANSACTION_TYPE} = 10", None, "FEE", {})
    assert not wire_diff.lm644(f"value {TRANSACTION_TYPE} = 9", None, "FEES", {})
    assert not wire_diff.lm644(f"value {FIELD} = 34", None, "SETTLEMENT_STATUS", {})
    assert not wire_diff.lm644(f"value {STATUS} = 3", None, "CANCELLED", {})


def test_position_status_cannot_change():
    assert not wire_diff.lm644(f"value {POSITION_STATUS} = 4", None, "SETTLED", {})
    assert not wire_diff.lm644(f"value {POSITION_STATUS} = 3", "EXECUTED", "SETTLED", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm644(key, new, new, {}), key
        assert not wire_diff.lm644(key, new, None, {}), key
    assert not wire_diff.lm644(f"value {TRANSACTION_TYPE} = 3", "DEPOSIT", "FEE", {})


def test_lm644_is_in_allowed():
    assert wire_diff.lm644 in wire_diff.ALLOWED
