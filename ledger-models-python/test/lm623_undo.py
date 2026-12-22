"""Undo LM-623's closed-position wording for earlier items' freeze tests.

LM-623 (owner ruling, LM-585 flag 1): a fully closed position reports
REALIZED_PROFIT_LOSS in the TRANSACTION view and the measure is never absent
there. One measure.proto comment line and the matching catalog
model_assumptions line changed wording. This puts LM-621's wording back.
lm621_undo applies undo_proto and undo_catalog first, so every earlier undo
reaches them; each swap runs only when its new text is present,
at most once, so either can run twice on one text. The later LM-586
switch-on is undone first (lm586_undo), so callers pass the shipped catalog.
The later LM-668 values are removed first (lm668_undo), so callers pass the
shipped measure.proto.
"""
import lm586_undo
import lm668_undo

PROTO_AFTER = (
    "  // Fully closed position (quantity 0 because sales relieved all its lots):\n"
    "  //   reports its realised P&L in the TRANSACTION view, by the formula above.\n"
    "  //   The measure is never absent there (LM-623).\n"
)
PROTO_BEFORE = (
    "  // Zero position quantity (LM-621): a fully closed position (open quantity\n"
    "  //   0) reports this measure in the TRANSACTION view: the clean FIFO sum\n"
    "  //   over its sales, as above. It is not absent.\n"
)
CATALOG_AFTER = "Fully closed position (quantity 0): reported in the TRANSACTION view, never absent"
CATALOG_BEFORE = (
    "Zero position quantity (LM-621): a fully closed position (open quantity 0) reports this measure in the "
    "TRANSACTION view: the clean FIFO sum over its sales. It is not absent"
)


def undo_proto(text: str) -> str:
    """measure.proto text with LM-621's closed-position wording back."""
    text = lm668_undo.undo_proto(text)
    count = text.count(PROTO_AFTER)
    assert count <= 1, PROTO_AFTER
    return text.replace(PROTO_AFTER, PROTO_BEFORE)


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-621's closed-position line back
    in the REALIZED_PROFIT_LOSS model_assumptions."""
    undone = lm586_undo.undo_catalog(catalog)
    for m in undone["measures"]:
        if m["name"] != "REALIZED_PROFIT_LOSS":
            continue
        m["model_assumptions"] = [
            CATALOG_BEFORE if line == CATALOG_AFTER else line for line in m.get("model_assumptions", [])
        ]
    return undone
