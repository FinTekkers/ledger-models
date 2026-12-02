"""Undo LM-529 for earlier items' freeze tests.

LM-529 adds AGENCY to the ADJUSTED_COST_BASIS applicability: one line of its
measure.proto comment and its catalog applies_to, and ProductTypeProto 11.
Earlier items freeze that text and the enum; their tests swap the LM-529 edit
back and then run their own check unchanged. lm519_undo applies this first, so
every test that reads undone_proto() or undo_catalog() sees the text as it was
before LM-529. test_lm529_agency.py checks that the swap gives back main's
measure.proto and catalogs byte for byte.

LM-536's later rewrite of the ADJUSTED_COST_BASIS block and catalog entry is
swapped back first (lm536_undo), so these helpers still give the text as
LM-529 left it.
"""
import json
from pathlib import Path

import lm536_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
ADDED = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-529.json").read_text())["added_values"]

PROTO_LINE_AFTER = "  //   AGENCY, MUNI_BOND, TIPS, TREASURY_FRN.\n"
PROTO_LINE_BEFORE = "  //   MUNI_BOND, TIPS, TREASURY_FRN.\n"


def undo_proto(text: str) -> str:
    """measure.proto text with the LM-529 applicability line swapped back
    (and LM-536's ADJUSTED_COST_BASIS edits swapped back first)."""
    text = lm536_undo.undo_proto(text)
    assert text.count(PROTO_LINE_AFTER) == 1, "LM-529 ADJUSTED_COST_BASIS applicability line"
    return text.replace(PROTO_LINE_AFTER, PROTO_LINE_BEFORE)


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with AGENCY taken back off
    ADJUSTED_COST_BASIS applies_to (and LM-536's edits to that entry swapped
    back first)."""
    undone = lm536_undo.undo_catalog(catalog)
    entry = next(m for m in undone["measures"] if m["name"] == "ADJUSTED_COST_BASIS")
    assert entry["applies_to"].count("AGENCY") == 1, entry["applies_to"]
    entry["applies_to"].remove("AGENCY")
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-529 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in ADDED if v["enum"] == enum}
