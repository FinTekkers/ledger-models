"""LM-621: one P&L spec, computed by ledger-service.

Metric 4 (owner ruling, 21 Dec): REALIZED_PROFIT_LOSS keeps computed_by
ledger-service; PROFIT_LOSS and PROFIT_LOSS_PERCENT keep computed_by
valuation-service until LM-622 moves them (after LS-281 deploys), each with a
deprecated marker naming ledger-service and LM-622. No other entry is marked.
LM-622 then moves them, so metric 4 is checked on the catalog with LM-622
undone (lm622_undo). Metric 2: MBS stays out of every P&L applies_to until
LM-354. Metric 5: ErrorCode gains FRN_NO_FIXING = 9 and nothing else.

Every catalog copy is checked. No comment or description text is asserted.
"""
import json
from pathlib import Path

import lm622_undo
import lm668_undo
import lm689_undo
import pytest

from fintekkers.requests.util.errors import error_pb2

REPO = Path(__file__).resolve().parents[2]
CATALOGS = [
    REPO / "ledger-models-protos" / "catalog" / "measures.json",
    REPO / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO / "ledger-models-rust" / "catalog" / "measures.json",
]
HIERARCHY = REPO / "ledger-models-protos" / "hierarchy.json"
PNL = ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT", "REALIZED_PROFIT_LOSS")
COMPUTED_BY = {
    "PROFIT_LOSS": "valuation-service",
    "PROFIT_LOSS_PERCENT": "valuation-service",
    "REALIZED_PROFIT_LOSS": "ledger-service",
}
DEPRECATED = {"replaced_by": "ledger-service", "until": "LM-622"}


def _entries(path: Path) -> dict:
    return {m["name"]: m for m in json.loads(path.read_text())["measures"]}


def _mbs_and_ancestors() -> set:
    nodes = json.loads(HIERARCHY.read_text())["product_types"]
    names, name = set(), "MORTGAGE_BACKED"
    while name is not None:
        names.add(name)
        name = nodes[name]["parent"]
    return names


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO)))
def test_pnl_deprecated_until_lm622(path):
    undone = lm622_undo.undo_catalog(json.loads(path.read_text()))
    entries = {m["name"]: m for m in undone["measures"]}
    for name, computed_by in COMPUTED_BY.items():
        assert entries[name]["computed_by"] == computed_by, name
    assert entries["PROFIT_LOSS"]["deprecated"] == DEPRECATED
    assert entries["PROFIT_LOSS_PERCENT"]["deprecated"] == DEPRECATED
    assert "deprecated" not in entries["REALIZED_PROFIT_LOSS"]
    marked = {name for name, m in entries.items() if "deprecated" in m}
    assert marked == {"PROFIT_LOSS", "PROFIT_LOSS_PERCENT"}


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO)))
def test_mbs_not_in_pnl_applies_to(path):
    excluded = _mbs_and_ancestors()
    assert {"MORTGAGE_BACKED", "STRUCTURED_BOND", "BOND"} <= excluded
    entries = _entries(path)
    for name in PNL:
        assert not excluded & set(entries[name]["applies_to"]), name


def test_frn_no_fixing_is_9():
    codes = dict(error_pb2.ErrorCode.items())
    assert codes["FRN_NO_FIXING"] == 9
    # LM-585's values keep their numbers, and no other value is added but
    # LM-668's (lm668_undo) and LM-689's (lm689_undo).
    later = {name for _, name in lm668_undo.added_values(".fintekkers.requests.util.errors.ErrorCode")}
    later |= {name for _, name in lm689_undo.added_values(".fintekkers.requests.util.errors.ErrorCode")}
    assert {name: number for name, number in codes.items() if name not in later} == {
        "UNKNOWN_ERROR": 0, "WARNING": 1, "CALLABLE_WITHOUT_SCHEDULE": 2, "NO_CALL_AFTER_SETTLEMENT": 3,
        "STALE_PRICE": 4, "NO_PRICE": 5, "ZERO_COST": 6, "UNSUPPORTED_IN_VIEW": 7, "TIPS_NO_CPI": 8,
        "FRN_NO_FIXING": 9,
    }
