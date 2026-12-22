"""Undo LM-622 for earlier items' freeze tests.

LM-622 retires valuation-service's P&L once ledger-service computes it (LS-280,
LS-281, LS-282): PROFIT_LOSS and PROFIT_LOSS_PERCENT are computed_by
ledger-service with no deprecated key, their Calculator line says so, and
REALIZED_PROFIT_LOSS is implemented without its "Not computed yet" line. Only
those 3 catalog entries change; measure.proto is unchanged. This sets them back
to main at 01bf361d. acb_mbs_undo applies undo_catalog first, so every earlier
undo reaches it. Only an entry that holds LM-622's text is changed, so it can
run twice on one catalog. test_lm622_undo.py checks the undo gives back main's
catalogs. The later LM-668 entries are removed first (lm668_undo), so
callers pass the shipped catalog.
"""
import copy

import lm668_undo

PNL = ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT")
CALCULATOR_AFTER = (
    "Calculator (LM-621, LM-622): one definition, computed by ledger-service. valuation-service's calculation is "
    "retired (LM-622): it is no longer an implementer. When the value cannot be computed the measure is absent with "
    "a typed warning, never 0 or a dummy value"
)
CALCULATOR_BEFORE = (
    "Calculator (LM-621): one definition, computed by ledger-service. valuation-service's calculation is deprecated: "
    "it stays, and computed_by stays valuation-service, until LM-622 moves it (see deprecated). When the value "
    "cannot be computed the measure is absent with a typed warning, never 0 or a dummy value"
)
DEPRECATED_BEFORE = {"replaced_by": "ledger-service", "until": "LM-622"}
REALIZED = "REALIZED_PROFIT_LOSS"
REALIZED_LINE_BEFORE = "Not computed yet: ledger-service computes it in a later item"


def _one(catalog: dict, name: str):
    matches = [m for m in catalog["measures"] if m["name"] == name]
    assert len(matches) <= 1, (name, len(matches))
    return matches[0] if matches else None


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with main's PROFIT_LOSS,
    PROFIT_LOSS_PERCENT and REALIZED_PROFIT_LOSS before LM-622. An entry
    without LM-622's text (already set back, or removed by an earlier undo)
    is left alone."""
    undone = lm668_undo.undo_catalog(catalog)
    for name in PNL:
        m = _one(undone, name)
        if m is None or CALCULATOR_AFTER not in m.get("model_assumptions", []):
            continue
        assert m["computed_by"] == "ledger-service" and "deprecated" not in m, name
        m["model_assumptions"] = [CALCULATOR_BEFORE if line == CALCULATOR_AFTER else line
                                  for line in m["model_assumptions"]]
        m["computed_by"] = "valuation-service"
        m["deprecated"] = copy.deepcopy(DEPRECATED_BEFORE)
    m = _one(undone, REALIZED)
    if m is not None and m.get("implemented") is True:
        assert REALIZED_LINE_BEFORE not in m["model_assumptions"], REALIZED
        m["model_assumptions"] = m["model_assumptions"] + [REALIZED_LINE_BEFORE]
        m["implemented"] = False
    return undone
