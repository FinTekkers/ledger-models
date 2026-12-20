"""Undo LM-591 for earlier items' freeze tests.

LM-591 swaps comment lines only: the equity split lines in the
ADJUSTED_COST_BASIS block and the stock-split line of the
UNADJUSTED_COST_BASIS formula in measure.proto, and the ADJUSTED_COST_BASIS
equity model_assumptions line in the catalogs. Earlier items freeze that
text; lm584_undo applies this first, and every earlier undo reaches
lm584_undo, so it can run twice on one text: a swap already made is left
alone. test_lm591_undo.py checks the undo gives back main's measure.proto and
catalogs byte for byte (test-fixtures/catalog/lm-591-before.json).
"""
import copy
import json
from pathlib import Path

import lm590_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-591-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-591's comment lines swapped back to main's.
    Earlier tests also pass a single other block: each swap is made only when
    its text is present. LM-590's later WEIGHTED_AVERAGE_LIFE block is undone
    first (lm590_undo)."""
    text = lm590_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-591's line swapped back. A line
    already swapped is left alone; a line listed twice fails. LM-590's later
    entry and _doc change are undone first (lm590_undo)."""
    undone = lm590_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        lines = matches[0][swap["key"]]
        assert lines.count(swap["after"]) <= 1, (swap["measure"], swap["key"])
        matches[0][swap["key"]] = [swap["before"] if line == swap["after"] else line for line in lines]
    return undone
