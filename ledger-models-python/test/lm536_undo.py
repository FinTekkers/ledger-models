"""Undo LM-536 for earlier items' freeze tests.

LM-536 adds the TBILL, STRIPS, SOFR / FED_FUNDS FRN and equity rules to the
ADJUSTED_COST_BASIS measure.proto comment and catalog entry. Earlier items
freeze that text; their tests swap the LM-536 text back to the snapshot in
test-fixtures/catalog/lm-536-before.json (main at 41ca58d8) and then run their
own check unchanged. lm529_undo applies this first. test_lm536_acb_coverage.py
checks that the swap gives back main's measure.proto and catalogs byte for
byte.

LM-540's later TAX_PROFIT_LOSS block and catalog entry, and its PROFIT_LOSS
lines, are undone first (lm540_undo), so these helpers still give the text as
LM-536 left it.
"""
import copy
import json
from pathlib import Path

import lm540_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-536-before.json").read_text())
ADDED = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-536.json").read_text())["added_values"]
NAME = "ADJUSTED_COST_BASIS"


def block(text: str) -> str:
    """The ADJUSTED_COST_BASIS `//` comment lines, plus its enum line and that
    line's newline, as in the file."""
    lines = text.splitlines(keepends=True)
    matches = [i for i, line in enumerate(lines) if line.lstrip().startswith(f"{NAME} = ")]
    assert len(matches) == 1, matches
    end = start = matches[0]
    while start > 0 and lines[start - 1].lstrip().startswith("//"):
        start -= 1
    return "".join(lines[start:end + 1])


def undo_proto(text: str) -> str:
    """measure.proto text with the ADJUSTED_COST_BASIS block swapped back to
    main's (and LM-540's additions undone first)."""
    text = lm540_undo.undo_proto(text)
    current = block(text)
    assert text.count(current) == 1, NAME
    return text.replace(current, BEFORE["measure_proto_block"])


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with the ADJUSTED_COST_BASIS entry
    swapped back to main's (and LM-540's entry dropped first)."""
    undone = lm540_undo.undo_catalog(catalog)
    matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == NAME]
    assert len(matches) == 1, matches
    undone["measures"][matches[0]] = copy.deepcopy(BEFORE["catalog_entry"])
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-536 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in ADDED if v["enum"] == enum}
