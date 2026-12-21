"""Undo LM-586 for earlier items' freeze tests.

LM-586 switches on Z_SPREAD, G_SPREAD and CS01 for CORP_BOND, MUNI_BOND and
AGENCY, and (owner ruling, 21 Dec) CONVEXITY, MODIFIED_DURATION, DV01 and
WEIGHTED_AVERAGE_LIFE for MORTGAGE_BACKED. In the catalogs it edits those 7
entries (implemented, not_implemented_for, model_assumptions); measure.proto
is unchanged. Earlier items freeze that text; this swaps it back to the
snapshot in test-fixtures/catalog/lm-586-before.json (main at 113f54d5).
lm623_undo applies undo_catalog first, so every earlier undo reaches it.
Only an entry that holds LM-586's text exactly is swapped, so it can run
twice on one catalog. The later VS-232 MBS cost-basis switch-on is undone
first (acb_mbs_undo), so callers pass the shipped catalog.
test_lm586_undo.py checks the undo gives back main's catalogs.
"""
import copy
import json
from pathlib import Path

import acb_mbs_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-586-before.json").read_text())


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with main's 7 LM-586 entries. An
    entry already set back (and maybe changed again by an earlier undo in the
    chain) or removed is left alone."""
    undone = acb_mbs_undo.undo_catalog(catalog)
    for name, entry in BEFORE["catalog_entries"].items():
        matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == name]
        assert len(matches) <= 1, (name, matches)
        if matches and undone["measures"][matches[0]] == entry["after"]:
            undone["measures"][matches[0]] = copy.deepcopy(entry["before"])
    return undone
