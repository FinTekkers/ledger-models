"""Undo LM-562 for earlier items' freeze tests.

LM-562 rewrites the TIPS deflation-floor text in measure.proto and the
catalogs: INFLATION_ADJUSTED_PRINCIPAL is unfloored, REAL_YIELD gains a
no-floor bullet, PRESENT_VALUE_CASHFLOWS states the maturity principal floor,
and the MARKET_VALUE, ADJUSTED_COST_BASIS, INDEX_RATIO and
INFLATION_COMPENSATION pointers name the PRESENT_VALUE_CASHFLOWS principal
row. Earlier items freeze that text; their tests swap it back to the snapshot
in test-fixtures/catalog/lm-562-before.json (main at db3697d0) and then run
their own check unchanged. lm551_undo applies this first.
test_lm562_tips_floor.py checks the swap gives back main's measure.proto and
catalogs byte for byte.

LM-561's later FRN fixing-rule text is swapped back first (lm561_undo), so
these helpers still give the text as LM-562 left it.
"""
import copy
import json
from pathlib import Path

import lm561_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-562-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-562's comment edits swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once."""
    text = lm561_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-562's text set back to main's.
    Each changed key must hold LM-562's text: a drifted entry fails here."""
    undone = lm561_undo.undo_catalog(catalog)
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
