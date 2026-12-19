"""LM-580: lots settle on the product lag; the zero-coupon YIELD_TO_MATURITY
form; zero-coupon MODIFIED_DURATION and DV01 on the simple-yield basis.

Comment and catalog text only: no field, number or enum value changes. No
test asserts the wording (owner rule for comment-only items); these tests
check the guardrail. lm580_undo swaps the measure.proto and catalog text back
to main's, byte for byte, and the other two protos differ from main only in
their comments.

Entries are found by name, never by line number.
"""
import hashlib
import json
from pathlib import Path

import lm573_undo
import lm580_undo
import pytest

from fintekkers.models.position import measure_pb2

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
BEFORE = lm580_undo.BEFORE
CHANGED_KEYS = [
    ("YIELD_TO_MATURITY", "formula"),
    ("YIELD_TO_MATURITY", "model_assumptions"),
    ("MODIFIED_DURATION", "formula"),
    ("MODIFIED_DURATION", "model_assumptions"),
    ("DV01", "model_assumptions"),
]


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


def _without_comments(text: str) -> str:
    lines = [line.split("//")[0].rstrip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line) + "\n"


def test_undo_gives_main_measure_proto():
    undone = lm580_undo.undo_proto(MEASURE_PROTO.read_text())
    assert _sha(undone) == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm580_undo.undo_catalog(json.loads(path.read_text()))
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]


def test_catalog_copies_are_byte_identical():
    assert len({path.read_bytes() for path in CATALOGS}) == 1


def test_chain_head_undoes_lm580_first():
    # Every earlier freeze test reaches lm580_undo through lm573_undo: from
    # today's files it still gives main's text from before LM-573.
    text = MEASURE_PROTO.read_text()
    assert lm573_undo.undo_proto(text) == lm573_undo.undo_proto(lm580_undo.undo_proto(text))
    assert _sha(lm573_undo.undo_proto(text)) == lm573_undo.BEFORE["main_measure_proto_sha256"]
    for path in CATALOGS:
        undone = lm573_undo.undo_catalog(json.loads(path.read_text()))
        assert _sha(_canonical(undone)) == lm573_undo.BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no declaration changed
    # and every LM-580 line is an insert after one of main's lines.
    assert len(BEFORE["proto_swaps"]) == 4
    for swap in BEFORE["proto_swaps"]:
        assert swap["after"].startswith(swap["before"])
        for line in swap["after"].splitlines():
            assert line.strip().startswith("//"), line
    # Only formula and model_assumptions, the keys the v1.1.39 freeze lets
    # these entries change; text is appended, never rewritten.
    assert [(s["measure"], s["key"]) for s in BEFORE["catalog_swaps"]] == CHANGED_KEYS
    for swap in BEFORE["catalog_swaps"]:
        assert swap["after"][:len(swap["before"])] == swap["before"], (swap["measure"], swap["key"])
        assert len(swap["after"]) > len(swap["before"]), (swap["measure"], swap["key"])


@pytest.mark.parametrize("relative", sorted(BEFORE["main_code_without_comments_sha256"]))
def test_other_protos_change_only_comments(relative):
    text = (REPO_ROOT / relative).read_text()
    assert _sha(_without_comments(text)) == BEFORE["main_code_without_comments_sha256"][relative]


def test_undo_leaves_text_without_lm580_unchanged():
    undone = lm580_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm580_undo.undo_proto(undone) == undone
    catalog = lm580_undo.undo_catalog(json.loads(CATALOGS[0].read_text()))
    assert lm580_undo.undo_catalog(catalog) == catalog


def test_enum_values_unchanged():
    assert [measure_pb2.MeasureProto.Value(name) for name in ("YIELD_TO_MATURITY", "MODIFIED_DURATION", "DV01")] == [
        7, 24, 25]
