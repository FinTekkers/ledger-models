"""LM-621: undoing the P&L spec text gives back main's measure.proto,
error.proto, position.proto, field.proto and catalogs byte for byte (catalogs
canonically), so earlier items' freeze tests still hold. Bytes are compared,
never wording.

Entries are found by name, never by line number.
"""
import hashlib
import json
from pathlib import Path

import lm621_undo
import position_warnings_undo
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
PROTO_FILES = {
    "measure.proto": (PROTOS / "fintekkers" / "models" / "position" / "measure.proto", lm621_undo.undo_proto),
    "error.proto": (PROTOS / "fintekkers" / "requests" / "util" / "errors" / "error.proto",
                    lm621_undo.undo_error_proto),
    "position.proto": (PROTOS / "fintekkers" / "models" / "position" / "position.proto",
                       lm621_undo.undo_position_proto),
    "field.proto": (PROTOS / "fintekkers" / "models" / "position" / "field.proto", lm621_undo.undo_field_proto),
}
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm621_undo.BEFORE


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


@pytest.mark.parametrize("name", PROTO_FILES)
def test_undo_gives_main_proto(name):
    path, undo = PROTO_FILES[name]
    undone = undo(path.read_text())
    assert _sha(undone) == BEFORE["main_proto_sha256"][name]
    assert undo(undone) == undone


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm621_undo.undo_catalog(json.loads(path.read_text()))
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]
    assert lm621_undo.undo_catalog(undone) == undone


def test_chain_reaches_lm621_first():
    # position_warnings_undo applies lm621_undo first, so every earlier undo
    # sees main's text from before LM-621.
    path, _ = PROTO_FILES["measure.proto"]
    text = path.read_text()
    assert position_warnings_undo.undo_proto(text) == position_warnings_undo.undo_proto(lm621_undo.undo_proto(text))
    catalog = json.loads(CATALOGS[0].read_text())
    assert (position_warnings_undo.undo_catalog(catalog)
            == position_warnings_undo.undo_catalog(lm621_undo.undo_catalog(catalog)))


def test_undo_swaps_comment_lines_only_but_frn_no_fixing():
    # With the byte-for-byte undo above, this proves the only declaration
    # LM-621 adds or changes is ErrorCode FRN_NO_FIXING = 9.
    declarations = []
    for swaps in BEFORE["proto_swaps"].values():
        for swap in swaps:
            after = [line.strip() for line in swap["after"].splitlines()]
            before = [line.strip() for line in swap["before"].splitlines()]
            declarations += [line for line in after if line not in before and line and not line.startswith("//")]
            assert all(line in after for line in before if line and not line.startswith("//")), swap["before"]
    assert declarations == ["FRN_NO_FIXING = 9;"]
