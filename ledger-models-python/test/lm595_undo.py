"""Undo LM-595 for earlier items' freeze tests.

LM-595 rewrites the WEIGHTED_AVERAGE_LIFE formula (the month grid
t_k = (w + k − 1) / 12, price-independent) and adds an MBS (effective)
section and MBS applicability to CONVEXITY, MODIFIED_DURATION and DV01 in
measure.proto. In the catalogs it edits those 4 entries (applies_to,
not_implemented_for, formula, model_assumptions) and adds one
not_implemented_for sentence to _doc. Earlier items freeze that text; their
tests swap it back to the snapshot in test-fixtures/catalog/lm-595-before.json
(main at d900bf4b). lm596_undo (measure.proto) and pnl_computed_by_undo (the
catalogs) apply this first, and every earlier undo reaches them, so it can
run twice on one text: a swap already made is left alone.
test_lm595_undo.py checks the undo gives back main's measure.proto and
catalogs byte for byte.
"""
import copy
import json
from pathlib import Path

import price_used_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-595-before.json").read_text())


def undo_proto(text: str) -> str:
    """measure.proto text with LM-595's 4 comments (the lines above each
    declaration) swapped back to main's. Earlier tests also pass a single
    comment: each swap is applied only when its text is present, and never
    more than once."""
    text = price_used_undo.undo_proto(text)
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["measure"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with main's 4 LM-595 entries and
    _doc. Only an entry that holds LM-595's text exactly is swapped: one
    already set back (and maybe changed again by an earlier undo in the
    chain) or removed is left alone. test_lm595_undo.py checks the shipped
    catalogs swap back to main's."""
    catalog = price_used_undo.undo_catalog(catalog)
    undone = copy.deepcopy(catalog)
    swap = BEFORE["catalog_doc_swap"]
    if undone.get("_doc") == swap["after"]:
        undone["_doc"] = swap["before"]
    for name, entry in BEFORE["catalog_entries"].items():
        matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == name]
        assert len(matches) <= 1, (name, matches)
        if matches and undone["measures"][matches[0]] == entry["after"]:
            undone["measures"][matches[0]] = copy.deepcopy(entry["before"])
    return undone
