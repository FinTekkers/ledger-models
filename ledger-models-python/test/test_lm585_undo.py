"""LM-585: undoing the P&L contract text gives back main's measure.proto and
catalogs byte for byte (guardrail: additive only, no existing meaning
changed). Bytes are compared, never wording.

Entries are found by name, never by line number.
"""
import hashlib
import json
from pathlib import Path

import lm580_undo
import lm581_undo
import lm585_undo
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
BEFORE = lm585_undo.BEFORE


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


def test_undo_gives_main_measure_proto():
    undone = lm585_undo.undo_proto(MEASURE_PROTO.read_text())
    assert _sha(undone) == BEFORE["main_measure_proto_sha256"]
    assert lm585_undo.undo_proto(undone) == undone


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm585_undo.undo_catalog(json.loads(path.read_text()))
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]
    assert lm585_undo.undo_catalog(undone) == undone


def test_chain_reaches_lm585_first():
    # lm581_undo applies lm585_undo first, so the chain still gives main's
    # text from before LM-581 and LM-580.
    text = MEASURE_PROTO.read_text()
    assert _sha(lm581_undo.undo_proto(text)) == lm581_undo.BEFORE["main_measure_proto_sha256"]
    assert _sha(lm580_undo.undo_proto(text)) == lm580_undo.BEFORE["main_measure_proto_sha256"]
    for path in CATALOGS:
        undone = lm581_undo.undo_catalog(json.loads(path.read_text()))
        assert _sha(_canonical(undone)) == lm581_undo.BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no existing declaration
    # changed: the only declaration LM-585 adds is REALIZED_PROFIT_LOSS.
    for swap in BEFORE["proto_swaps"]:
        for line in swap["after"].splitlines() + swap["before"].splitlines():
            assert line.strip().startswith("//"), line
    block = lm585_undo.block(MEASURE_PROTO.read_text(), lm585_undo.NAME)
    assert [line for line in block.splitlines() if not line.strip().startswith("//")] == [
        line for line in block.splitlines() if line.strip().startswith(f"{lm585_undo.NAME} = ")]
