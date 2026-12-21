"""LM-622: undoing the P&L retirement gives back main's catalogs (canonically,
main at 01bf361d), so earlier items' freeze tests still hold. Bytes are
compared, never wording. Entries are found by name, never by line number.
"""
import hashlib
import json
from pathlib import Path

import lm622_undo
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
MAIN_CATALOG_CANONICAL_SHA256 = "c13b60f8a68d780aa2bdccdbce2498f6e428a767999e176dcffa85a16187e7a3"


def _canonical_sha(catalog: dict) -> str:
    return hashlib.sha256(json.dumps(catalog, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO_ROOT)))
def test_undo_gives_main_catalog(path):
    undone = lm622_undo.undo_catalog(json.loads(path.read_text()))
    assert _canonical_sha(undone) == MAIN_CATALOG_CANONICAL_SHA256
    assert lm622_undo.undo_catalog(undone) == undone
