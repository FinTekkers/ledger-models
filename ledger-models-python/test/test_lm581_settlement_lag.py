"""LM-581: the settlement lag depends on the product and the trade date.

The ADJUSTED_COST_BASIS accrual start and the PROFIT_LOSS S_i text of
measure.proto and every measures.json copy state it. Comment and catalog
text only: no field, number or enum value changes. The wording itself is
checked by review, not by a test (owner rule for comment-only items); these
are guardrail tests only.

Entries are found by name, never by line number.
"""
import hashlib
import json
from pathlib import Path

import lm569_undo
import lm573_undo
import lm580_undo
import lm581_undo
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
BEFORE = lm581_undo.BEFORE


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


def test_undo_gives_main_measure_proto():
    undone = lm581_undo.undo_proto(MEASURE_PROTO.read_text())
    assert _sha(undone) == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm581_undo.undo_catalog(json.loads(path.read_text()))
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]


def test_chain_head_undoes_lm581_first():
    # lm580_undo applies lm581_undo first, and every earlier freeze test
    # reaches lm580_undo through lm573_undo: from today's files the chain
    # still gives main's text from before LM-580, LM-573 and LM-569.
    text = MEASURE_PROTO.read_text()
    assert lm580_undo.undo_proto(text) == lm580_undo.undo_proto(lm581_undo.undo_proto(text))
    assert _sha(lm580_undo.undo_proto(text)) == lm580_undo.BEFORE["main_measure_proto_sha256"]
    assert _sha(lm573_undo.undo_proto(text)) == lm573_undo.BEFORE["main_measure_proto_sha256"]
    assert _sha(lm569_undo.undo_proto(text)) == lm569_undo.BEFORE["main_measure_proto_sha256"]
    for path in CATALOGS:
        undone = lm569_undo.undo_catalog(json.loads(path.read_text()))
        assert _sha(_canonical(undone)) == lm569_undo.BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no declaration changed.
    assert len(BEFORE["proto_swaps"]) == 3
    for swap in BEFORE["proto_swaps"]:
        for line in swap["after"].splitlines() + swap["before"].splitlines():
            assert line.strip().startswith("//"), line
    assert [(s["measure"], s["key"]) for s in BEFORE["catalog_swaps"]] == [
        ("ADJUSTED_COST_BASIS", "model_assumptions"), ("PROFIT_LOSS", "model_assumptions")]
    for swap in BEFORE["catalog_swaps"]:
        # One line reworded in place: same count, every other line unchanged.
        assert len(swap["after"]) == len(swap["before"])
        assert sum(a != b for a, b in zip(swap["after"], swap["before"])) == 1


def test_undo_leaves_text_without_lm581_unchanged():
    undone = lm581_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm581_undo.undo_proto(undone) == undone


def test_enum_values_unchanged():
    assert measure_pb2.MeasureProto.Value("ADJUSTED_COST_BASIS") == 4
    assert measure_pb2.MeasureProto.Value("PROFIT_LOSS") == 18
