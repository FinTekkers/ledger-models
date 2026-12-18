"""Undo LM-572 for earlier items' freeze tests.

LM-572 states the UNADJUSTED_COST_BASIS rule for open lots without an input
price (the shared weighted-average helper, 12 dp, half-even; the input price
wins; the two requests that still fail) in measure.proto and in the formula
and model_assumptions of every catalog copy. Earlier items freeze that text;
their tests swap it back to the snapshot in
test-fixtures/catalog/lm-572-before.json (main at 2c95c0f3) and then run
their own check unchanged. lm569_undo and lm560_undo apply this first, so
it can run twice on one text: a swap already made is left alone.
test_lm572_ucb_from_lots.py checks the swap gives back main's measure.proto
and catalogs byte for byte.

LM-573's later missing-issue-price text is swapped back first (lm573_undo),
so these helpers still give the text as LM-572 left it.
"""
import copy
import json
from pathlib import Path

import lm573_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-572-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-572's UNADJUSTED_COST_BASIS lines swapped
    back to main's. Earlier tests also pass a single other block: each swap
    is made only when its text is present, and never more than once."""
    text = lm573_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-572's text set back to main's.
    Each changed key must hold LM-572's text or main's: a drifted entry fails
    here. A catalog without the entry is returned unchanged."""
    undone = lm573_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        for entry in undone["measures"]:
            if entry["name"] == swap["measure"]:
                assert entry[swap["key"]] in (swap["after"], swap["before"]), (swap["measure"], swap["key"])
                entry[swap["key"]] = copy.deepcopy(swap["before"])
    return undone
