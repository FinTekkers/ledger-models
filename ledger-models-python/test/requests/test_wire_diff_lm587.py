"""wire-diff.py rule lm587 allows exactly IndexConstituentProto.shares_held = 4,
QueryPositionRequestProto.lookthrough = 34 (bool), message
PositionLookthroughProto (via_security = 1, line_kind = 2), enum
LookthroughLineKindProto (0-4) and PositionProto.lookthrough = 23. Another
number, type or enum value, or any change to an existing key (a renumber,
retype or removal), is rejected.

Keys use wire-diff's shape() form, with the leading dot. The values come from
test-fixtures/field-changes/lm-587.json.
"""
import importlib.util
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-587.json").read_text())
POSITION = ".fintekkers.models.position"
CONSTITUENT = ".fintekkers.models.security.IndexConstituentProto"
REQUEST = ".fintekkers.requests.position.QueryPositionRequestProto"
LOOKTHROUGH = f"{POSITION}.PositionLookthroughProto"
LINE_KIND = f"{POSITION}.LookthroughLineKindProto"
POSITION_PROTO = f"{POSITION}.PositionProto"
DECIMAL = ".fintekkers.models.util.DecimalValueProto"
SECURITY = ".fintekkers.models.security.SecurityProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _field(message: str, number: int) -> str:
    return f"field {message} = {number}"


ADDITIONS = {
    f"message {LOOKTHROUGH}": "message",
    _field(CONSTITUENT, 4): f"{DECIMAL} shares_held",
    _field(REQUEST, 34): "bool lookthrough",
    _field(LOOKTHROUGH, 1): f"{SECURITY} via_security",
    _field(LOOKTHROUGH, 2): f"{LINE_KIND} line_kind",
    _field(POSITION_PROTO, 23): f"{LOOKTHROUGH} lookthrough",
    f"enum {LINE_KIND}": "enum",
    f"value {LINE_KIND} = 0": "UNKNOWN_LINE_KIND",
    f"value {LINE_KIND} = 1": "DIRECT",
    f"value {LINE_KIND} = 2": "DERIVED",
    f"value {LINE_KIND} = 3": "CASH_AND_OTHER",
    f"value {LINE_KIND} = 4": "PREMIUM_DISCOUNT",
}


def test_the_rule_is_exactly_the_twelve_additions():
    assert len(wire_diff.LM587) == 12
    assert wire_diff.LM587 == ADDITIONS
    assert SPEC["item"] == "LM-587"


def test_the_additions_are_allowed():
    for key, new in ADDITIONS.items():
        assert wire_diff.lm587(key, None, new, {}), key


def test_another_type_or_label_is_rejected():
    assert not wire_diff.lm587(_field(REQUEST, 34), None, "int32 lookthrough", {})
    assert not wire_diff.lm587(_field(CONSTITUENT, 4), None, "string shares_held", {})
    assert not wire_diff.lm587(_field(POSITION_PROTO, 23), None, f"repeated {LOOKTHROUGH} lookthrough", {})


def test_another_number_or_value_is_rejected():
    assert not wire_diff.lm587(_field(CONSTITUENT, 5), None, f"{DECIMAL} shares_held", {})
    assert not wire_diff.lm587(_field(REQUEST, 35), None, "bool lookthrough", {})
    assert not wire_diff.lm587(_field(POSITION_PROTO, 24), None, f"{LOOKTHROUGH} lookthrough", {})
    assert not wire_diff.lm587(f"value {LINE_KIND} = 5", None, "OTHER", {})
    assert not wire_diff.lm587(f"value {LINE_KIND} = 1", None, "LINE_DIRECT", {})


def test_a_change_to_an_existing_key_is_rejected():
    # Any old value means the key existed before: a renumber, retype or removal.
    for key, new in ADDITIONS.items():
        assert not wire_diff.lm587(key, new, new, {}), key
        assert not wire_diff.lm587(key, new, None, {}), key
    assert not wire_diff.lm587(_field(CONSTITUENT, 3), f"{DECIMAL} shares_in_index", None, {})
    assert not wire_diff.lm587(_field(CONSTITUENT, 2), f"{DECIMAL} weight", f"{DECIMAL} shares_held", {})


def test_lm587_is_in_allowed():
    assert wire_diff.lm587 in wire_diff.ALLOWED
