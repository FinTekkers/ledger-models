"""wire-diff.py rule lm676 allows exactly DividendTaxSplitProto with enums
DividendTaxTypeProto and DividendTaxSplitStatusProto, DividendProto.tax_splits
= 17 (repeated), TransactionProto.dividend_id = 31, MeasureProto
DIVIDEND_INCOME = 42, enum LookthroughExclusionReasonProto,
LookthroughLineKindProto EXCLUDED = 5, PositionLookthroughProto.excluded_reason
= 3, IndexExcludedHoldingProto and IndexCompositionProto.excluded_holdings = 22
(repeated). A renumber, a rename, a retype, an unlisted field or value, or any
change to an existing key is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-676.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-676.json").read_text())
CA = ".fintekkers.models.security.corporate_action"
DIVIDEND = f"{CA}.DividendProto"
SPLIT = f"{CA}.DividendTaxSplitProto"
TAX_TYPE = f"{CA}.DividendTaxTypeProto"
STATUS = f"{CA}.DividendTaxSplitStatusProto"
TRANSACTION = ".fintekkers.models.transaction.TransactionProto"
POSITION = ".fintekkers.models.position"
MEASURE = f"{POSITION}.MeasureProto"
LINE_KIND = f"{POSITION}.LookthroughLineKindProto"
LOOKTHROUGH = f"{POSITION}.PositionLookthroughProto"
REASON = f"{POSITION}.LookthroughExclusionReasonProto"
UUID = ".fintekkers.models.util.UUIDProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"
COMPOSITION = ".fintekkers.models.security.IndexCompositionProto"
HOLDING = ".fintekkers.models.security.IndexExcludedHoldingProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)

ADDITIONS = {
    f"message {SPLIT}": "message",
    f"field {SPLIT} = 1": f"{TAX_TYPE} tax_type",
    f"field {SPLIT} = 2": f"{DECIMAL} amount_per_share",
    f"field {SPLIT} = 3": f"{STATUS} status",
    f"enum {TAX_TYPE}": "enum",
    f"value {TAX_TYPE} = 0": "UNKNOWN_DIVIDEND_TAX_TYPE",
    f"value {TAX_TYPE} = 1": "QUALIFIED",
    f"value {TAX_TYPE} = 2": "ORDINARY",
    f"value {TAX_TYPE} = 3": "RETURN_OF_CAPITAL",
    f"value {TAX_TYPE} = 4": "CAPITAL_GAIN",
    f"enum {STATUS}": "enum",
    f"value {STATUS} = 0": "UNKNOWN_TAX_SPLIT_STATUS",
    f"value {STATUS} = 1": "ESTIMATED",
    f"value {STATUS} = 2": "FINAL",
    f"field {DIVIDEND} = 17": f"repeated {SPLIT} tax_splits",
    f"field {TRANSACTION} = 31": f"{UUID} dividend_id",
    f"value {MEASURE} = 42": "DIVIDEND_INCOME",
    f"value {LINE_KIND} = 5": "EXCLUDED",
    f"enum {REASON}": "enum",
    f"value {REASON} = 0": "UNKNOWN_EXCLUSION_REASON",
    f"value {REASON} = 1": "UNRESOLVED_HOLDING",
    f"value {REASON} = 2": "UNSUPPORTED_INSTRUMENT",
    f"field {LOOKTHROUGH} = 3": f"{REASON} excluded_reason",
    f"message {HOLDING}": "message",
    f"field {HOLDING} = 1": f"{REASON} reason",
    f"field {HOLDING} = 2": "string description",
    f"field {HOLDING} = 3": f"{DECIMAL} market_value",
    f"field {COMPOSITION} = 22": f"repeated {HOLDING} excluded_holdings",
}


def test_the_rule_is_exactly_the_additions():
    assert wire_diff.LM676 == ADDITIONS
    assert SPEC["item"] == "LM-676"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm676(key, None, new, {}), key


def test_a_renumber_is_rejected():
    assert not wire_diff.lm676(f"field {DIVIDEND} = 18", None, f"repeated {SPLIT} tax_splits", {})
    assert not wire_diff.lm676(f"field {TRANSACTION} = 21", None, f"{UUID} dividend_id", {})
    assert not wire_diff.lm676(f"value {MEASURE} = 43", None, "DIVIDEND_INCOME", {})
    assert not wire_diff.lm676(f"value {LINE_KIND} = 6", None, "EXCLUDED", {})
    assert not wire_diff.lm676(f"field {COMPOSITION} = 23", None, f"repeated {HOLDING} excluded_holdings", {})


def test_a_rename_or_retype_is_rejected():
    assert not wire_diff.lm676(f"field {DIVIDEND} = 17", None, f"repeated {SPLIT} splits", {})
    assert not wire_diff.lm676(f"field {DIVIDEND} = 17", None, f"{SPLIT} tax_splits", {})
    assert not wire_diff.lm676(f"field {TRANSACTION} = 31", None, "string dividend_id", {})
    assert not wire_diff.lm676(f"field {COMPOSITION} = 22", None, f"{HOLDING} excluded_holdings", {})
    # An existing DividendProto field renamed or removed.
    assert not wire_diff.lm676(f"field {DIVIDEND} = 14", f"{DECIMAL} amount", f"{DECIMAL} gross_amount", {})
    assert not wire_diff.lm676(f"field {DIVIDEND} = 16", f"{CA}.DividendTypeProto dividend_type", None, {})


def test_an_unlisted_field_or_value_is_rejected():
    assert not wire_diff.lm676(f"field {DIVIDEND} = 18", None, f"{DECIMAL} withholding", {})
    assert not wire_diff.lm676(f"field {SPLIT} = 4", None, "string note", {})
    assert not wire_diff.lm676(f"value {TAX_TYPE} = 5", None, "FOREIGN", {})
    assert not wire_diff.lm676(f"value {STATUS} = 3", None, "AMENDED", {})
    assert not wire_diff.lm676(f"value {REASON} = 3", None, "OTHER", {})
    assert not wire_diff.lm676(f"field {HOLDING} = 4", None, "string cusip", {})


def test_no_new_transaction_state_is_allowed():
    assert not wire_diff.lm676("value .fintekkers.models.transaction.SettlementStatusProto = 3", None, "OWED", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm676(key, new, new, {}), key
        assert not wire_diff.lm676(key, new, None, {}), key


def test_lm676_is_in_allowed():
    assert wire_diff.lm676 in wire_diff.ALLOWED
