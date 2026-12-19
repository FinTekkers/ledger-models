"""Undo LM-580 for earlier items' freeze tests.

LM-580 adds the zero-coupon text to YIELD_TO_MATURITY ((F/P)^(365/t) − 1),
MODIFIED_DURATION and DV01 (risk on the simple, bond-equivalent yield) in
measure.proto and in the formula and model_assumptions of every catalog
copy. Earlier items freeze that text; their tests swap it back to the
snapshot in test-fixtures/catalog/lm-580-before.json (main at b7bf67c8) and
then run their own check unchanged. lm573_undo applies this first, and every
earlier undo reaches it through lm573_undo, so it can run twice on one text:
a swap already made is left alone.
test_lm580_text_only.py checks the swap gives back main's measure.proto and
catalogs byte for byte.

LM-581's later settlement-lag text is swapped back first (lm581_undo), so
these helpers still give the text as LM-580 left it.
"""
import copy
import json
from pathlib import Path

import lm581_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-580-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-580's comment lines swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once."""
    text = lm581_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-580's text set back to main's.
    Each changed key must hold LM-580's text or main's: a drifted entry fails
    here. A catalog without the entry is returned unchanged."""
    undone = lm581_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        for entry in undone["measures"]:
            if entry["name"] == swap["measure"]:
                assert entry[swap["key"]] in (swap["after"], swap["before"]), (swap["measure"], swap["key"])
                entry[swap["key"]] = copy.deepcopy(swap["before"])
    return undone
