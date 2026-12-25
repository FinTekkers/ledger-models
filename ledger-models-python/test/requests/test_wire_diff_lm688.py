"""wire-diff.py rule lm688 allows exactly enum PositionEffectProto
(POSITION_EFFECT_UNSPECIFIED = 0, OPEN = 1, CLOSE = 2),
TransactionProto.position_effect = 32 and TransactionTypeProto values
OPTION_EXERCISE = 10, OPTION_ASSIGNMENT = 11 and OPTION_EXPIRY = 12. A
renumber, a rename, a retype, an unlisted field or value or any change to an
existing key is rejected (guardrail 1: additive only).

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-688.json.
"""
import importlib.util
from pathlib import Path

from fintekkers.models.transaction.position_effect_pb2 import PositionEffectProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto

REPO_ROOT = Path(__file__).resolve().parents[3]
TRANSACTION = ".fintekkers.models.transaction.TransactionProto"
POSITION_EFFECT = ".fintekkers.models.transaction.PositionEffectProto"
TRANSACTION_TYPE = ".fintekkers.models.transaction.TransactionTypeProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"field {TRANSACTION} = 32": f"{POSITION_EFFECT} position_effect",
    f"enum {POSITION_EFFECT}": "enum",
    f"value {POSITION_EFFECT} = 0": "POSITION_EFFECT_UNSPECIFIED",
    f"value {POSITION_EFFECT} = 1": "OPEN",
    f"value {POSITION_EFFECT} = 2": "CLOSE",
    f"value {TRANSACTION_TYPE} = 10": "OPTION_EXERCISE",
    f"value {TRANSACTION_TYPE} = 11": "OPTION_ASSIGNMENT",
    f"value {TRANSACTION_TYPE} = 12": "OPTION_EXPIRY",
}


def test_the_rule_is_exactly_the_additions_and_is_allowed():
    assert wire_diff.LM688 == ADDITIONS
    assert wire_diff.lm688 in wire_diff.ALLOWED
    for key, new in ADDITIONS.items():
        assert wire_diff.lm688(key, None, new, {}), key


def test_a_renumber_rename_or_retype_is_rejected():
    assert not wire_diff.lm688(f"field {TRANSACTION} = 33", None, f"{POSITION_EFFECT} position_effect", {})
    assert not wire_diff.lm688(f"field {TRANSACTION} = 32", None, f"{POSITION_EFFECT} open_close", {})
    assert not wire_diff.lm688(f"field {TRANSACTION} = 32", None, "bool position_effect", {})
    assert not wire_diff.lm688(f"value {TRANSACTION_TYPE} = 13", None, "OPTION_EXPIRY", {})
    assert not wire_diff.lm688(f"value {POSITION_EFFECT} = 0", None, "UNSPECIFIED", {})


def test_an_unlisted_or_existing_key_is_rejected():
    assert not wire_diff.lm688(f"field {TRANSACTION} = 33", None, ".fintekkers.models.util.DecimalValueProto premium", {})
    assert not wire_diff.lm688(f"value {TRANSACTION_TYPE} = 13", None, "OPTION_EXPIRY_OFFSET", {})
    assert not wire_diff.lm688(f"value {TRANSACTION_TYPE} = 9", "FEE", None, {})
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm688(key, new, new, {}), key
        assert not wire_diff.lm688(key, new, None, {}), key


def test_the_generated_descriptors_match():
    field = TransactionProto.DESCRIPTOR.fields_by_number[32]
    assert (field.name, field.enum_type.full_name) == ("position_effect", "fintekkers.models.transaction.PositionEffectProto")
    assert [(v.number, v.name) for v in PositionEffectProto.DESCRIPTOR.values] == [
        (0, "POSITION_EFFECT_UNSPECIFIED"), (1, "OPEN"), (2, "CLOSE")]
    assert [(v.number, v.name) for v in TransactionTypeProto.DESCRIPTOR.values][-3:] == [
        (10, "OPTION_EXERCISE"), (11, "OPTION_ASSIGNMENT"), (12, "OPTION_EXPIRY")]
