"""LM-595: undoing it gives back main's measure.proto and catalogs byte for byte
(guardrails: no Bond, TIPS or FRN text changed; only the 4 named catalog
entries and _doc changed). Bytes are compared, never wording.
"""
import hashlib
import json
from pathlib import Path

import lm595_undo
import price_used_undo
import lm596_undo
import pnl_computed_by_undo
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm595_undo.BEFORE
CHANGED = {"WEIGHTED_AVERAGE_LIFE", "MODIFIED_DURATION", "CONVEXITY", "DV01"}


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


def test_undo_gives_main_measure_proto():
    undone = lm595_undo.undo_proto(MEASURE_PROTO.read_text())
    assert _sha(undone) == BEFORE["main_measure_proto_sha256"]
    assert lm595_undo.undo_proto(undone) == undone


def test_proto_swaps_are_the_four_comments_only():
    assert {s["measure"] for s in BEFORE["proto_swaps"]} == CHANGED
    for swap in BEFORE["proto_swaps"]:
        for text in (swap["before"], swap["after"]):
            for line in text.splitlines():
                assert line.strip().startswith("//"), line


@pytest.mark.parametrize("name", ["MODIFIED_DURATION", "CONVEXITY", "DV01"])
def test_bond_text_is_kept_and_mbs_appended(name):
    # Guardrail 1: every main line stays, except the Applicability line.
    (swap,) = [s for s in BEFORE["proto_swaps"] if s["measure"] == name]
    before = swap["before"].splitlines()
    after = swap["after"].splitlines()
    old = "  // Applicability: Bond, TIPS, FRN. UNIMPLEMENTED for Equity and Cash."
    new = "  // Applicability: Bond, TIPS, FRN, MBS. UNIMPLEMENTED for Equity and Cash."
    assert before.count(old) == 1 and after.count(new) == 1
    i = before.index(old)
    assert after[:i] == before[:i]
    assert after[-(len(before) - i - 1):] == before[i + 1:]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    # The catalog as LM-595 left it: the later 21 Dec price_used wording undone.
    shipped = price_used_undo.undo_catalog(json.loads(path.read_text()))
    undone = lm595_undo.undo_catalog(shipped)
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]
    assert lm595_undo.undo_catalog(undone) == undone
    changed = {now["name"] for now, main in zip(shipped["measures"], undone["measures"]) if now != main}
    assert changed == CHANGED


def test_chain_reaches_lm595_first():
    # lm596_undo (proto) and pnl_computed_by_undo (catalog) apply lm595_undo
    # first, so every earlier freeze test still sees main's text.
    assert _sha(lm596_undo.undo_proto(MEASURE_PROTO.read_text())) == lm596_undo.BEFORE["main_measure_proto_sha256"]
    for path in CATALOGS:
        undone = pnl_computed_by_undo.undo_catalog(json.loads(path.read_text()))
        expected = pnl_computed_by_undo.undo_catalog(lm595_undo.undo_catalog(json.loads(path.read_text())))
        assert undone == expected
