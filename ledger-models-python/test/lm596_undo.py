"""Undo LM-596 for earlier items' freeze tests.

LM-596 adds the MBS lot and cost-basis semantics to measure.proto: an MBS
block, input, applicability and units lines in ADJUSTED_COST_BASIS, and MBS in
the UNADJUSTED_COST_BASIS lot fallback and applicability. Comment lines only;
no catalog changes. Earlier items freeze measure.proto; their tests swap the
text back to the snapshot in test-fixtures/catalog/lm-596-before.json (main at
34ddf9f0, after LM-602). lm571_undo applies this first, and every earlier
undo reaches lm571_undo, so it can run twice on one text: a swap already made
is left alone. test_lm596_mbs_cost_basis.py checks the swap gives back main's
measure.proto. LM-595's later comment blocks are swapped back first
(lm595_undo).
"""
import json
from pathlib import Path

import lm595_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-596-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-596's comment lines swapped back to main's.
    Earlier tests also pass a single block: each swap is applied only when
    its text is present, and never more than once. LM-595's later blocks are
    swapped back first (lm595_undo)."""
    text = lm595_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text
