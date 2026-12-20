"""Undo LM-571 for earlier items' freeze tests.

LM-571 amends LM-400's CLEAN_PRICE text: with BondInput.yield_to_maturity and
no clean_price, CLEAN_PRICE is the solved clean price; both set is
INVALID_ARGUMENT. It is in the CLEAN_PRICE comment of measure.proto and the
CLEAN_PRICE description of the catalogs. Earlier items freeze that text; their
tests swap it back to the snapshot in test-fixtures/catalog/lm-571-before.json
(main at ae9c5717, after LM-590) and then run their own check unchanged.
lm590_undo applies this first, and every earlier undo reaches it through
lm590_undo, so it can run twice on one text: a swap already made is left
alone. test_lm571_bond_yield_input.py checks the swap gives back main's
measure.proto and catalogs. LM-596's later comment lines are swapped back
first (lm596_undo).
"""
import copy
import json
from pathlib import Path

import lm596_undo
import lm604_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-571-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-571's comment lines swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once. LM-596's later lines are
    swapped back first (lm596_undo)."""
    text = lm596_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-571's text set back to main's.
    A changed key must hold LM-571's text or main's: a drifted entry fails
    here. A key that holds main's text was already undone and is left alone.
    LM-604's later applies_to edits are undone first (lm604_undo)."""
    undone = lm604_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        if matches[0][swap["key"]] == swap["before"]:
            continue
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
