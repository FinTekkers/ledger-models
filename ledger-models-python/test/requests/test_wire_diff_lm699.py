"""wire-diff.py rule lm699 allows exactly enum TransactionOrderByProto
(TRANSACTION_ORDER_BY_UNSET, TRADE_DATE_NEWEST_FIRST, TRADE_DATE_OLDEST_FIRST)
and QueryTransactionRequestProto.order_by = 25. Another number, type or value,
or any change to an existing key (a renumber, retype or removal), is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-699.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-699.json").read_text())
TRANSACTION = ".fintekkers.requests.transaction"
ORDER_BY = f"{TRANSACTION}.TransactionOrderByProto"
REQUEST = f"{TRANSACTION}.QueryTransactionRequestProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"enum {ORDER_BY}": "enum",
    f"value {ORDER_BY} = 0": "TRANSACTION_ORDER_BY_UNSET",
    f"value {ORDER_BY} = 1": "TRADE_DATE_NEWEST_FIRST",
    f"value {ORDER_BY} = 2": "TRADE_DATE_OLDEST_FIRST",
    f"field {REQUEST} = 25": f"{ORDER_BY} order_by",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM699 == ADDITIONS
    assert SPEC["item"] == "LM-699"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm699(key, None, new, {}), key


def test_another_number_type_or_name_is_rejected():
    assert not wire_diff.lm699(f"field {REQUEST} = 26", None, f"{ORDER_BY} order_by", {})
    assert not wire_diff.lm699(f"field {REQUEST} = 25", None, f"repeated {ORDER_BY} order_by", {})
    assert not wire_diff.lm699(f"field {REQUEST} = 25", None,
                               "repeated .fintekkers.models.position.FieldProto order_by", {})
    assert not wire_diff.lm699(f"field {REQUEST} = 25", None, f"{ORDER_BY} sort", {})
    assert not wire_diff.lm699(f"value {ORDER_BY} = 0", None, "UNSET", {})
    assert not wire_diff.lm699(f"value {ORDER_BY} = 3", None, "SETTLEMENT_DATE_NEWEST_FIRST", {})


def test_an_existing_request_field_cannot_change():
    # Fields 1, 2, 21-24 and 51 keep their number, name and type.
    assert not wire_diff.lm699(f"field {REQUEST} = 24", "int32 limit", "int64 limit", {})
    assert not wire_diff.lm699(f"field {REQUEST} = 51", "string page_token", None, {})
    assert not wire_diff.lm699(f"field {REQUEST} = 23", ".fintekkers.models.util.LocalTimestampProto as_of",
                               f"{ORDER_BY} order_by", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm699(key, new, new, {}), key
        assert not wire_diff.lm699(key, new, None, {}), key


def test_lm699_is_in_allowed():
    assert wire_diff.lm699 in wire_diff.ALLOWED
