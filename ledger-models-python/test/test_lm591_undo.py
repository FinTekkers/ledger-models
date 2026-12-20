"""LM-591: undoing the equity split comment lines gives back main's
measure.proto and catalogs byte for byte (guardrail: additive only, no other
existing text changed). Bytes are compared, never wording.
"""
import hashlib
import json
from pathlib import Path

import lm584_undo
import lm591_undo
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
BEFORE = lm591_undo.BEFORE


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


def test_undo_gives_main_measure_proto():
    undone = lm591_undo.undo_proto(MEASURE_PROTO.read_text())
    assert _sha(undone) == BEFORE["main_measure_proto_sha256"]
    assert lm591_undo.undo_proto(undone) == undone


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm591_undo.undo_catalog(json.loads(path.read_text()))
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]
    assert lm591_undo.undo_catalog(undone) == undone


def test_chain_reaches_lm591_first():
    # lm584_undo applies lm591_undo first, so the chain still gives main's
    # text from before LM-584.
    text = MEASURE_PROTO.read_text()
    assert _sha(lm584_undo.undo_proto(text)) == lm584_undo.BEFORE["main_measure_proto_sha256"]
    for path in CATALOGS:
        undone = lm584_undo.undo_catalog(json.loads(path.read_text()))
        assert _sha(_canonical(undone)) == lm584_undo.BEFORE["main_catalog_canonical_sha256"]
