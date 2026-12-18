"""Undo LM-573 for earlier items' freeze tests.

LM-573 rules on a fixed-coupon bond with no
IssuanceProto.price_for_single_price_auction: a lot at or above 100 takes the
§171 premium path (§1272(c)(1), §1272(a)(7)), a lot below 100 fails as
before, and the TIPS and FRN gaps are by design. It is in the
ADJUSTED_COST_BASIS text of measure.proto and the catalogs. Earlier items
freeze that text; their tests swap it back to the snapshot in
test-fixtures/catalog/lm-573-before.json (main at 2c95c0f3) and then run
their own check unchanged. lm569_undo applies this first.
test_lm573_missing_issue_price.py checks the swap gives back main's
measure.proto and catalogs byte for byte.
"""
import copy
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-573-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-573's comment lines swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once."""
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-573's text set back to main's.
    Each changed key must hold LM-573's text: a drifted entry fails here."""
    undone = copy.deepcopy(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
