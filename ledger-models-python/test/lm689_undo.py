"""Undo LM-689 for earlier items' freeze tests.

LM-689 appends MeasureProto MODEL_PRICE = 43 to DELTA_SHARES = 50 (with the
option measures' shared rules, reason table and spec comments) after
DIVIDEND_INCOME = 42, ErrorCode EXPIRED = 12 to NO_IMPLIED_VOLATILITY = 15
(with their comments and the precedence note) after
SECURITY_TERMS_INCOMPLETE = 11, and one catalog entry for each new measure.
No existing line or entry changes. This removes them again.
lm676_undo.undo_proto, lm668_undo.undo_error_proto and
pvc_mbs_undo.undo_catalog apply these first, so every earlier undo reaches
them. Each removal runs only when LM-689's text is present, so any of them can
run twice on one text.
"""
import copy
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-689.json").read_text())

MEASURE_START = "\n  // Option measures (LM-689):"
MEASURE_END = "  DELTA_SHARES = 50;\n"
ERROR_START = "  // On PositionProto.warnings (LM-689): the valuation date is at or after\n"
ERROR_END = "  // in measure.proto.\n"
NAMES = ("MODEL_PRICE", "IMPLIED_VOLATILITY", "DELTA", "GAMMA", "VEGA", "THETA", "RHO", "DELTA_SHARES")


def _cut(text: str, start_marker: str, end_marker: str) -> str:
    assert text.count(start_marker) <= 1 and text.count(end_marker) <= 1
    if start_marker not in text:
        assert end_marker not in text, end_marker
        return text
    start = text.index(start_marker)
    end = text.index(end_marker) + len(end_marker)
    assert start < end
    return text[:start] + text[end:]


def undo_proto(text: str) -> str:
    """measure.proto text without LM-689's eight values and their comments."""
    return _cut(text, MEASURE_START, MEASURE_END)


def undo_error_proto(text: str) -> str:
    """error.proto text without EXPIRED, MISSING_INPUT,
    PRICE_BELOW_EXERCISE_VALUE, NO_IMPLIED_VOLATILITY and the precedence
    note."""
    return _cut(text, ERROR_START, ERROR_END)


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without LM-689's eight entries."""
    undone = copy.deepcopy(catalog)
    undone["measures"] = [m for m in undone["measures"] if m["name"] not in NAMES]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-689 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}
