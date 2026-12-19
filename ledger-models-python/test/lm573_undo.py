"""Undo LM-573 for earlier items' freeze tests.

LM-573 rules on a fixed-coupon bond with no
IssuanceProto.price_for_single_price_auction: a lot at or above 100 takes the
§171 premium path (§1272(c)(1), §1272(a)(7)), a lot below 100 fails as
before, and the TIPS and FRN gaps are by design. It is in the
ADJUSTED_COST_BASIS text of measure.proto and the catalogs. Earlier items
freeze that text; their tests swap it back to the snapshot in
test-fixtures/catalog/lm-573-before.json (main at 62614898) and then run
their own check unchanged. lm572_undo applies this first, and lm569_undo and
lm560_undo reach it through lm572_undo, so it can run twice on one text: a
swap already made is left alone.
test_lm573_missing_issue_price.py checks the swap gives back main's
measure.proto and catalogs byte for byte.

LM-581's later settlement-lag text is swapped back first (lm581_undo), so
these helpers still give the text as LM-573 left it.
"""
import copy
import json
from pathlib import Path

import lm581_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-573-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-573's comment lines swapped back to main's.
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
    """A copy of a parsed measures.json with LM-573's text set back to main's.
    A key that still holds any LM-573 line must hold LM-573's text exactly: a
    drifted entry fails here. A key with no LM-573 line was already undone
    (and maybe since swapped by an earlier item's undo) and is left alone."""
    undone = lm581_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        added = [line for line in swap["after"] if line not in swap["before"]]
        if not any(line in matches[0][swap["key"]] for line in added):
            continue
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
