"""wire-diff.py rule lm690 allows exactly TransactionProto.premium_basis_adjustment
= 33, a DecimalValueProto. A renumber, a rename, a retype, an unlisted field or
any change to an existing key is rejected (additive only).

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-690.json.
"""
import importlib.util
from pathlib import Path

from fintekkers.models.transaction.transaction_pb2 import TransactionProto

REPO_ROOT = Path(__file__).resolve().parents[3]
TRANSACTION = ".fintekkers.models.transaction.TransactionProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {f"field {TRANSACTION} = 33": f"{DECIMAL} premium_basis_adjustment"}


def test_the_rule_is_exactly_the_addition_and_is_allowed():
    assert wire_diff.LM690 == ADDITIONS
    assert wire_diff.lm690 in wire_diff.ALLOWED
    for key, new in ADDITIONS.items():
        assert wire_diff.lm690(key, None, new, {}), key


def test_a_renumber_rename_retype_or_change_is_rejected():
    assert not wire_diff.lm690(f"field {TRANSACTION} = 34", None, f"{DECIMAL} premium_basis_adjustment", {})
    assert not wire_diff.lm690(f"field {TRANSACTION} = 33", None, f"{DECIMAL} premium", {})
    assert not wire_diff.lm690(f"field {TRANSACTION} = 33", None, "string premium_basis_adjustment", {})
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm690(key, new, new, {}), key
        assert not wire_diff.lm690(key, new, None, {}), key


def test_the_generated_descriptor_matches():
    field = TransactionProto.DESCRIPTOR.fields_by_number[33]
    assert (field.name, field.message_type.full_name) == (
        "premium_basis_adjustment", "fintekkers.models.util.DecimalValueProto")
