"""Undo the VS-232 ADJUSTED_COST_BASIS MBS switch-on for earlier items' freeze tests.

valuation-service VS-232 computes the MBS ADJUSTED_COST_BASIS that LM-596
specified, so MORTGAGE_BACKED joins that entry's applies_to in the catalogs.
Only that one array changes; measure.proto is unchanged. This drops
MORTGAGE_BACKED from it again. lm586_undo applies undo_catalog first, so every
earlier undo reaches it. An array without MORTGAGE_BACKED is left alone, so it
can run twice on one catalog.
"""
import copy

NAME = "ADJUSTED_COST_BASIS"
PRODUCT = "MORTGAGE_BACKED"


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without MORTGAGE_BACKED in the
    ADJUSTED_COST_BASIS applies_to. A name listed twice or missing fails."""
    undone = copy.deepcopy(catalog)
    matches = [m for m in undone["measures"] if m["name"] == NAME]
    assert len(matches) == 1, (NAME, len(matches))
    matches[0]["applies_to"] = [p for p in matches[0]["applies_to"] if p != PRODUCT]
    return undone
