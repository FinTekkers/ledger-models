"""Undo LM-604 for earlier items' freeze tests.

LM-604 narrows the mbs input type to MARKET_VALUE and YIELD_TO_MATURITY, the
only measures the MBS cashflow engine computes. It edits applies_to only, in
the 9 entries of test-fixtures/catalog/lm-604-before.json (main at 56e93b3c,
after LM-571): BOND becomes GOV_BOND and CREDIT_BOND, or STRUCTURED_BOND is
dropped. Earlier items freeze the catalogs; lm571_undo applies this first, and
every earlier undo reaches lm571_undo, so it can run twice on one catalog: an
array already set back is left alone. test_lm604_mbs_catalog.py checks the
undo gives back main's catalog. The 20 Dec P&L computed_by revert is undone
first (pnl_computed_by_undo).
"""
import copy
import json
from pathlib import Path

import pnl_computed_by_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-604-before.json").read_text())


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with main's applies_to in LM-604's 9
    entries. An array already set back is left alone; a name listed twice or
    missing fails."""
    undone = pnl_computed_by_undo.undo_catalog(catalog)
    for name, before in BEFORE["applies_to_before"].items():
        matches = [m for m in undone["measures"] if m["name"] == name]
        assert len(matches) == 1, (name, len(matches))
        matches[0]["applies_to"] = list(before)
    return undone
