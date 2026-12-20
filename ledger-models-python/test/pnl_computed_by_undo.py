"""Undo the 20 Dec P&L computed_by revert for earlier items' freeze tests.

LM-585 set PROFIT_LOSS and PROFIT_LOSS_PERCENT to computed_by ledger-service,
but ledger-service still asks valuation-service for per-lot PROFIT_LOSS, so on
20 Dec both went back to valuation-service until LS-131 moves P&L. Only
computed_by and applies_to (MBS dropped, as LM-604 did) change, in the P&L
entries of
test-fixtures/catalog/pnl-computed-by-before.json. lm604_undo applies this
first, and every earlier undo reaches lm604_undo, so it can run twice on one
catalog: a value already set back is left alone.
"""
import copy
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "pnl-computed-by-before.json").read_text())


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-585's computed_by and main's
    applies_to in the 2 P&L entries. A name listed twice or missing fails."""
    undone = copy.deepcopy(catalog)
    for name, before in BEFORE["computed_by_before"].items():
        matches = [m for m in undone["measures"] if m["name"] == name]
        assert len(matches) == 1, (name, len(matches))
        matches[0]["computed_by"] = before
    for name, before in BEFORE["applies_to_before"].items():
        matches = [m for m in undone["measures"] if m["name"] == name]
        # REALIZED_PROFIT_LOSS is LM-585's own entry: an earlier undo chain
        # may already have removed it (lm585_undo), and then there is nothing
        # to set back. Any other name must be there exactly once.
        if name == "REALIZED_PROFIT_LOSS" and not matches:
            continue
        assert len(matches) == 1, (name, len(matches))
        matches[0]["applies_to"] = list(before)
    return undone
