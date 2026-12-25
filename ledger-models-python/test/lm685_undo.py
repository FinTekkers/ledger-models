"""Undo LM-685 for earlier items' freeze tests.

LM-685 adds OptionDetailsProto (appended after FxSpotDetailsProto, with its
comment block), SecurityProto.option_details = 208 in the non_bond_details
oneof (with a two-line comment) and "Option" in the oneof's comment. Earlier
items freeze security.proto by hash; lm633_undo.undo_security_proto applies
this first, so every earlier undo sees security.proto as main had it before
LM-685. It also adds ProductTypeProto EQUITY_VANILLA = 70, which
added_values gives back to the enum freeze tests (from
test-fixtures/field-changes/lm-685.json). Each change is made only when its
text is present, so it can run twice on one text.
"""
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-685.json").read_text())

ONEOF_AFTER = """  // Non-bond product details. These ARE mutually exclusive — Cash, Equity,
  // Index, FxSpot, Option have no shared shape — so a oneof fits.
  oneof non_bond_details {
    IndexDetailsProto index_details = 203;
    EquityDetailsProto equity_details = 204;
    CashDetailsProto cash_details = 205;
    FxSpotDetailsProto fx_spot_details = 206;
    // Option contract terms (LM-685). Set when product_type == EQUITY_VANILLA.
    // See docs/adr/option_contract.md.
    OptionDetailsProto option_details = 208;
  }
"""
ONEOF_BEFORE = """  // Non-bond product details. These ARE mutually exclusive — Cash, Equity,
  // Index, FxSpot have no shared shape — so a oneof fits.
  oneof non_bond_details {
    IndexDetailsProto index_details = 203;
    EquityDetailsProto equity_details = 204;
    CashDetailsProto cash_details = 205;
    FxSpotDetailsProto fx_spot_details = 206;
  }
"""
# The OptionDetailsProto block runs from its comment to the first closing
# brace at column 0 after its message line (nested enums close indented).
MESSAGE_START = "\n// Listed option contract details (LM-685)."
MESSAGE_LINE = "\nmessage OptionDetailsProto {\n"


def undo_security_proto(text: str) -> str:
    """security.proto text without LM-685's option_details field and
    OptionDetailsProto message."""
    assert text.count(ONEOF_AFTER) <= 1
    text = text.replace(ONEOF_AFTER, ONEOF_BEFORE)
    start = text.find(MESSAGE_START)
    if start == -1:
        return text
    assert text.count(MESSAGE_START) == 1
    body = text.index(MESSAGE_LINE, start)
    end = text.index("\n}\n", body) + len("\n}\n")
    return text[:start] + text[end:]


def added_values(enum: str) -> set:
    """{(number, name)} LM-685 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}
