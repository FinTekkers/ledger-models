"""LM-604: the mbs input type lists exactly MARKET_VALUE and YIELD_TO_MATURITY,
the only measures the MBS cashflow engine computes. Every other input type's
list is main's (test-fixtures/catalog/lm-604-before.json, main at 56e93b3c),
and undoing LM-604's 9 applies_to arrays gives back main's catalog.
"""
import hashlib
import json
from pathlib import Path

import lm571_undo
import lm604_undo
import pnl_computed_by_undo
import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.wrappers.models.security.product_inputs import _measures_for_input_type_in

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm604_undo.BEFORE
INPUT_TYPES = {"bond", "tips", "frn", "mbs", "equity", "cash"}
NARROWED = (
    "CURRENT_YIELD", "MACAULAY_DURATION", "PRESENT_VALUE", "PRESENT_VALUE_CASHFLOWS", "ACCRUED_INTEREST",
    "CONVEXITY", "DIRTY_PRICE", "MODIFIED_DURATION", "DV01",
)


def _canonical_sha(catalog: dict) -> str:
    return hashlib.sha256(json.dumps(catalog, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def _as_lm604_left_it() -> dict:
    # The shipped catalog with the later 20 Dec P&L computed_by revert undone.
    return pnl_computed_by_undo.undo_catalog(json.loads(CATALOGS[0].read_text()))


def _names(input_type: str) -> list:
    return [MeasureProto.Name(m) for m in _measures_for_input_type_in(_as_lm604_left_it()["measures"], input_type)]


# ---------- metric 1 ----------

def test_mbs_lists_exactly_market_value_and_ytm():
    names = _names("mbs")
    assert len(names) == 2
    assert set(names) == {"MARKET_VALUE", "YIELD_TO_MATURITY"}


# ---------- metric 2 / guardrail 1 ----------

def test_snapshot_covers_every_input_type():
    assert set(BEFORE["input_types"]) == INPUT_TYPES
    assert len(BEFORE["input_types"]["mbs"]) == 11


@pytest.mark.parametrize("input_type", sorted(INPUT_TYPES - {"mbs"}))
def test_non_mbs_lists_match_main(input_type):
    # Live output against main's snapshot, never against the edited fixture.
    assert _names(input_type) == BEFORE["input_types"][input_type]


def test_snapshot_is_main():
    shipped = json.loads(CATALOGS[0].read_text())
    assert _canonical_sha(lm604_undo.undo_catalog(shipped)) == BEFORE["main_catalog_canonical_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    shipped = pnl_computed_by_undo.undo_catalog(json.loads(path.read_text()))
    undone = lm604_undo.undo_catalog(shipped)
    assert _canonical_sha(undone) == BEFORE["main_catalog_canonical_sha256"]
    assert lm604_undo.undo_catalog(undone) == undone
    # Only the 9 applies_to arrays differ from main.
    assert sorted(BEFORE["applies_to_before"]) == sorted(NARROWED)
    assert [m["name"] for m in shipped["measures"]] == [m["name"] for m in undone["measures"]]
    changed = []
    for now, main in zip(shipped["measures"], undone["measures"]):
        if now != main:
            assert {k: v for k, v in now.items() if k != "applies_to"} == \
                {k: v for k, v in main.items() if k != "applies_to"}, now["name"]
            changed.append(now["name"])
    assert sorted(changed) == sorted(NARROWED)
    assert {k: v for k, v in shipped.items() if k != "measures"} == {k: v for k, v in undone.items() if k != "measures"}


def test_chain_reaches_lm604_first():
    # lm571_undo applies lm604_undo first, so the chain still gives main's
    # catalog from before LM-571.
    for path in CATALOGS:
        undone = lm571_undo.undo_catalog(json.loads(path.read_text()))
        assert _canonical_sha(undone) == lm571_undo.BEFORE["main_catalog_canonical_sha256"]
