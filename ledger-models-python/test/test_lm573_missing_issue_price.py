"""LM-573: a fixed-coupon bond with no issue price, in the ADJUSTED_COST_BASIS contract.

A lot at or above 100 needs no IssuanceProto.price_for_single_price_auction
and takes the §171 premium path (§1272(c)(1), §1272(a)(7)); a lot below 100
fails as before. The ADJUSTED_COST_BASIS text of measure.proto and every
measures.json copy state it; scripts/checks/lm573-proto-comments.sh checks
the wording and placement. Comment and catalog text only: no field, number
or enum value changes.

Entries are found by name, never by line number.
"""
import hashlib
import json
from pathlib import Path

import lm569_undo
import lm573_undo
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
BEFORE = lm573_undo.BEFORE


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _canonical(catalog: dict) -> str:
    return json.dumps(catalog, sort_keys=True, ensure_ascii=False)


# ---------- catalog mirrors the rule ----------

@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_states_the_rule(path):
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == "ADJUSTED_COST_BASIS"]
    assert len(entries) == 1
    lines = [line for line in entries[0]["model_assumptions"] if line.startswith("Missing issue price (LM-573)")]
    assert len(lines) == 1
    line = lines[0]
    assert "at or above 100 needs no issue price and takes the §171 premium path" in line
    assert "§1272(c)(1) and §1272(a)(7)" in line
    assert "Below 100, an unset issue price makes the request invalid, as today" in line
    assert "multiple-price auctions, reopenings, corporates and munis" in line
    assert "TBILL and STRIPS never read an issue price" in line


# ---------- guardrail: earlier text unchanged ----------

def test_undo_gives_main_measure_proto():
    undone = lm573_undo.undo_proto(MEASURE_PROTO.read_text())
    assert _sha(undone) == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm573_undo.undo_catalog(json.loads(path.read_text()))
    assert _sha(_canonical(undone)) == BEFORE["main_catalog_canonical_sha256"]


def test_chain_head_undoes_lm573_first():
    # Every earlier freeze test reaches lm573_undo through lm572_undo, which
    # lm569_undo applies first: from today's files the chain still gives
    # main's text from before LM-569.
    text = MEASURE_PROTO.read_text()
    assert lm569_undo.undo_proto(text) == lm569_undo.undo_proto(lm573_undo.undo_proto(text))
    assert _sha(lm569_undo.undo_proto(text)) == lm569_undo.BEFORE["main_measure_proto_sha256"]
    for path in CATALOGS:
        undone = lm569_undo.undo_catalog(json.loads(path.read_text()))
        assert _sha(_canonical(undone)) == lm569_undo.BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no declaration changed
    # and every LM-573 line is an insert after one of main's lines.
    assert len(BEFORE["proto_swaps"]) == 3
    for swap in BEFORE["proto_swaps"]:
        assert swap["after"].startswith(swap["before"])
        for line in swap["after"].splitlines():
            assert line.strip().startswith("//"), line
    assert [(s["measure"], s["key"]) for s in BEFORE["catalog_swaps"]] == [
        ("ADJUSTED_COST_BASIS", "model_assumptions")]
    swap = BEFORE["catalog_swaps"][0]
    assert [line for line in swap["after"] if line in swap["before"]] == swap["before"]
    assert len(swap["after"]) == len(swap["before"]) + 3


def test_undo_leaves_text_without_lm573_unchanged():
    undone = lm573_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm573_undo.undo_proto(undone) == undone


def test_enum_value_unchanged():
    assert measure_pb2.MeasureProto.Value("ADJUSTED_COST_BASIS") == 4
