"""Undo LM-621 for earlier items' freeze tests.

LM-621 restates the P&L spec for ledger-service: views, staleness, closed
positions and the deprecated valuation-service calculation. It changes the
PROFIT_LOSS, PROFIT_LOSS_PERCENT and REALIZED_PROFIT_LOSS comments in
measure.proto, the STALE_PRICE comment (and adds FRN_NO_FIXING = 9) in
error.proto, the PositionProto.warnings comment, the FieldProto.PRICE
comment, those three catalog entries' model_assumptions, a deprecated key on
PROFIT_LOSS and PROFIT_LOSS_PERCENT, and the catalog _doc. Earlier items
freeze that text; this swaps it back to the snapshot in
test-fixtures/catalog/lm-621-before.json (main at 13b6d22b).
position_warnings_undo applies undo_proto and undo_catalog first, so every
earlier undo reaches them. Each swap runs only when its LM-621 text is
present, at most once, so either can run twice on one text, and on a single
measure.proto block. test_lm621_undo.py checks the undo gives back main's
files byte for byte. The later LM-623 closed-position wording is undone
first (lm623_undo), so callers pass the shipped text.
"""
import copy
import json
from pathlib import Path

import lm623_undo
import lm644_undo
import lm668_undo
import lm676_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-621-before.json").read_text())


def _undo_text(text: str, swaps: list) -> str:
    for swap in swaps:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_proto(text: str) -> str:
    """measure.proto text with LM-621's comment lines swapped back to main's."""
    return _undo_text(lm623_undo.undo_proto(text), BEFORE["proto_swaps"]["measure.proto"])


def undo_error_proto(text: str) -> str:
    """error.proto text with main's STALE_PRICE comment and no FRN_NO_FIXING.
    LM-668's ErrorCode values are removed first (lm668_undo)."""
    return _undo_text(lm668_undo.undo_error_proto(text), BEFORE["proto_swaps"]["error.proto"])


def undo_position_proto(text: str) -> str:
    """position.proto text with main's PositionProto.warnings comment.
    LM-676's look-through additions are removed first (lm676_undo)."""
    return _undo_text(lm676_undo.undo_position_proto(text), BEFORE["proto_swaps"]["position.proto"])


def undo_field_proto(text: str) -> str:
    """field.proto text with main's FieldProto.PRICE line. LM-644's
    SETTLEMENT_STATUS line is removed first (lm644_undo)."""
    return _undo_text(lm644_undo.undo_field_proto(text), BEFORE["proto_swaps"]["field.proto"])


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with LM-621's text set back to main's
    and its deprecated keys dropped. A key that still holds any LM-621 line
    must hold LM-621's text exactly: a drifted entry fails here. An entry an
    earlier undo already removed or replaced is left alone."""
    undone = lm623_undo.undo_catalog(catalog)
    if undone.get("_doc") == BEFORE["doc_swap"]["after"]:
        undone["_doc"] = BEFORE["doc_swap"]["before"]
    by_name = {}
    for m in undone["measures"]:
        by_name.setdefault(m["name"], []).append(m)
    for swap in BEFORE["catalog_swaps"]:
        matches = by_name.get(swap["measure"], [])
        assert len(matches) <= 1, (swap["measure"], len(matches))
        if not matches or swap["key"] not in matches[0]:
            continue
        added = [line for line in swap["after"] if line not in swap["before"]]
        if not any(line in matches[0][swap["key"]] for line in added):
            continue
        assert matches[0][swap["key"]] == swap["after"], (swap["measure"], swap["key"])
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    for added in BEFORE["added_keys"]:
        for m in by_name.get(added["measure"], []):
            if added["key"] in m:
                assert m[added["key"]] == added["value"], (added["measure"], added["key"])
                del m[added["key"]]
    return undone
