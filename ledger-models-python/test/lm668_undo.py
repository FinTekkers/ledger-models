"""Undo LM-668 for earlier items' freeze tests.

LM-668 appends MeasureProto MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41
(with their spec comments) after WEIGHTED_AVERAGE_LIFE = 39, ErrorCode
LOT_INCOMPLETE = 10 and SECURITY_TERMS_INCOMPLETE = 11 after
FRN_NO_FIXING = 9, and one catalog entry for each new measure. No existing
line or entry changes. This removes them again. lm623_undo.undo_proto,
lm621_undo.undo_error_proto and lm622_undo.undo_catalog apply these first, so
every earlier undo reaches them. Each removal runs only when LM-668's text is
present, so any of them can run twice on one text. The later LM-676 changes
are undone first (lm676_undo), so callers pass the shipped texts; LM-689's
ErrorCode values likewise (lm689_undo).
"""
import json
from pathlib import Path

import lm676_undo
import lm689_undo
import lm707_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-668.json").read_text())

MEASURE_START = "\n  // Maturity P&L (LM-668):"
MEASURE_END = "  COUPON_INCOME = 41;\n"
ERROR_ADDED = """  // On PositionProto.warnings (LM-668): a lot a measure needs has no price
  // or no open_date, or the position has no lots. That measure is absent,
  // never 0, and measure is set to it.
  LOT_INCOMPLETE = 10;
  // On PositionProto.warnings (LM-668): the security lacks a coupon rate,
  // coupon frequency, dated date or maturity date a measure needs. That
  // measure is absent, never 0, and measure is set to it.
  SECURITY_TERMS_INCOMPLETE = 11;

"""
NAMES = ("MATURITY_PROFIT_LOSS", "COUPON_INCOME")


def undo_proto(text: str) -> str:
    """measure.proto text without LM-668's two values and their comments."""
    text = lm676_undo.undo_proto(text)
    assert text.count(MEASURE_START) <= 1 and text.count(MEASURE_END) <= 1
    if MEASURE_START not in text:
        assert MEASURE_END not in text, MEASURE_END
        return text
    start = text.index(MEASURE_START)
    end = text.index(MEASURE_END) + len(MEASURE_END)
    assert start < end
    return text[:start] + text[end:]


def undo_error_proto(text: str) -> str:
    """error.proto text without LOT_INCOMPLETE and SECURITY_TERMS_INCOMPLETE."""
    text = lm707_undo.undo_error_proto(text)
    text = lm689_undo.undo_error_proto(text)
    assert text.count(ERROR_ADDED) <= 1
    return text.replace(ERROR_ADDED, "")


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without LM-668's two entries."""
    undone = lm676_undo.undo_catalog(catalog)
    undone["measures"] = [m for m in undone["measures"] if m["name"] not in NAMES]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-668 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}
