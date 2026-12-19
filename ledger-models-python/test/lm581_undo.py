"""Undo LM-581 for earlier items' freeze tests.

LM-581 states the settlement lag as a function of product and trade date:
corporate, municipal and equity products are T+2 for trade dates before
2024-05-28 and T+1 on or after (SEC Release 34-96930, MSRB for munis);
Treasuries are T+1 throughout. It is in the ADJUSTED_COST_BASIS accrual start
and the PROFIT_LOSS S_i text of measure.proto and the catalogs. Earlier items
freeze that text; their tests swap it back to the snapshot in
test-fixtures/catalog/lm-581-before.json (main at d725cd34, after LM-580)
and then run their own check unchanged. lm580_undo applies this first, and
every earlier undo reaches it through lm573_undo and lm580_undo, so it can
run twice on one text: a swap already made is left alone.
test_lm581_settlement_lag.py checks the swap gives back main's measure.proto
and catalogs byte for byte.

LM-584's later Z_SPREAD, G_SPREAD and CS01 blocks and catalog entries are
undone first (lm584_undo), so these helpers still give the text as LM-581
left it.
"""
import copy
import json
from pathlib import Path

import lm584_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-581-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-581's comment lines swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once."""
    text = lm584_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-581's text set back to main's.
    A key that still holds any LM-581 line must hold LM-581's text exactly: a
    drifted entry fails here. A key with no LM-581 line was already undone
    (and maybe since swapped by an earlier item's undo) and is left alone."""
    undone = lm584_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        added = [line for line in swap["after"] if line not in swap["before"]]
        if not any(line in matches[0][swap["key"]] for line in added):
            continue
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
