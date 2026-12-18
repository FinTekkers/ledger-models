"""Undo LM-561 for earlier items' freeze tests.

LM-561 states Treasury's FRN fixing rule (31 CFR 356.20(c) and 31 CFR 356
Appendix B §C.1 and §C.3) in the ACCRUED_INTEREST and ADJUSTED_COST_BASIS
text of measure.proto and the catalogs: an auction's rate applies from the
calendar day after the auction, the money-market index is rounded to 9
decimals, each day's rate is floored at zero, and an auction in the two
business days before an interest payment date is locked out. Earlier items
freeze that text; their tests swap it back to the snapshot in
test-fixtures/catalog/lm-561-before.json (main at ce955fe0) and then run
their own check unchanged. lm562_undo applies this first.
test_lm561_frn_fixing_rule.py checks the swap gives back main's
measure.proto and catalogs byte for byte.

LM-569's later coupon schedule text is swapped back first (lm569_undo), so
these helpers still give the text as LM-561 left it.
"""
import copy
import json
from pathlib import Path

import lm569_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-561-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-561's comment edits swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once."""
    text = lm569_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-561's text set back to main's.
    Each changed key must hold LM-561's text: a drifted entry fails here."""
    undone = lm569_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
