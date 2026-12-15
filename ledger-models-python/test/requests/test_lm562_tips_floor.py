"""LM-562: the TIPS deflation floor applies only to the principal paid at
maturity.

INFLATION_ADJUSTED_PRINCIPAL = face_value * index_ratio, unfloored; coupons
use face_value * index_ratio (31 CFR 356 Appendix B II.B); the par floor
max(ratio, 1) applies only to the principal row at maturity in
PRESENT_VALUE_CASHFLOWS (31 CFR 356.30(b)); REAL_YIELD is solved in real terms
without the floor, so it does not change with CPI (Appendix B III; the floor
is a separate deflation option, FEDS 2011-58). Comment and catalog text only:
no field, number or enum value changes.

Blocks and entries are found by name, never by line number.
"""
import hashlib
import json
import re
from pathlib import Path

import lm561_undo
import lm562_undo
import pytest

from fintekkers.models.position import measure_pb2

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
MEASURE_JAVA = REPO_ROOT / "ledger-models-java" / "src" / "main" / "java" / "common" / "models" / "postion" / "Measure.java"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm562_undo.BEFORE

FLOORED = "PRESENT_VALUE_CASHFLOWS"
PRINCIPAL_ROW = "principal row at maturity in PRESENT_VALUE_CASHFLOWS"
TIPS_MEASURES = ("MARKET_VALUE", "ADJUSTED_COST_BASIS", "INDEX_RATIO", "INFLATION_COMPENSATION")


def _blocks(text: str) -> dict:
    """{name: the `//` comment lines directly above `name = N;` plus that
    line} for every MeasureProto value."""
    lines = text.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith("enum MeasureProto"))
    blocks = {}
    for i in range(start, len(lines)):
        match = re.match(r"^\s+([A-Z0-9_]+) = \d+;", lines[i])
        if match:
            first = i
            while lines[first - 1].strip().startswith("//"):
                first -= 1
            blocks[match.group(1)] = "\n".join(lines[first:i + 1])
        if lines[i].startswith("}"):
            break
    return blocks


def _prose(block: str) -> str:
    """The comment text of a block on one line, so wrapping doesn't matter."""
    return " ".join(line.strip().lstrip("/").strip() for line in block.splitlines() if line.strip().startswith("//"))


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, (path, name)
    return entries[0]


def _strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from _strings(item)
    elif isinstance(value, dict):
        for item in value.values():
            yield from _strings(item)


# ---------- metric 1: no max() outside the maturity principal row ----------

def test_proto_max_only_in_present_value_cashflows_principal_at_maturity():
    # LM-561's Treasury FRN zero floor, max(index + spread, 0), is not a TIPS
    # floor: swap it back first.
    blocks = _blocks(lm561_undo.undo_proto(MEASURE_PROTO.read_text()))
    assert {name for name, block in blocks.items() if "max(" in block} == {FLOORED}
    floored = [line for line in blocks[FLOORED].splitlines() if "max(" in line]
    assert floored == ["  //     principal x max(ratio, 1), with ratio at maturity (31 CFR 356.30(b))."]
    assert "the principal row at maturity is principal x max(ratio, 1)" in _prose(blocks[FLOORED])


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_max_only_in_present_value_cashflows_principal_at_maturity(path):
    # As above: LM-561's Treasury FRN zero floor is swapped back first.
    for entry in lm561_undo.undo_catalog(json.loads(path.read_text()))["measures"]:
        for text in _strings(entry):
            if "max(" in text:
                assert entry["name"] == FLOORED, (entry["name"], text)
                assert re.search(r"[Pp]rincipal at maturity = principal x max\(ratio, 1\)|"
                                 r"max\(ratio, 1\) on principal at maturity only", text), text


def test_inflation_adjusted_principal_proto_is_unfloored():
    prose = _prose(_blocks(MEASURE_PROTO.read_text())["INFLATION_ADJUSTED_PRINCIPAL"])
    assert "adjusted_principal = face_value * index_ratio No deflation floor" in prose
    assert "Coupons use this unfloored principal: each coupon is face_value * index_ratio" in prose
    assert f"The par floor applies only to the {PRINCIPAL_ROW}" in prose
    assert "31 CFR 356.30(b)" in prose and "31 CFR 356 Appendix B II.B" in prose
    assert "raw (potentially deflated)" not in prose


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_inflation_adjusted_principal_catalog_is_unfloored(path):
    entry = _entry(path, "INFLATION_ADJUSTED_PRINCIPAL")
    assert entry["formula"] == "adjusted_principal = face_value * index_ratio"
    assumptions = " ".join(entry["model_assumptions"])
    assert "Coupons use this unfloored principal: each coupon is face_value * index_ratio" in assumptions
    assert f"The par floor applies only to the {PRINCIPAL_ROW}" in assumptions
    assert "raw adjusted principal" not in assumptions


def test_real_yield_proto_is_solved_without_the_floor():
    prose = _prose(_blocks(MEASURE_PROTO.read_text())["REAL_YIELD"])
    assert "No deflation floor: the yield is solved in real terms on the unfloored index ratio" in prose
    assert "does not change with CPI (31 CFR 356 Appendix B III, and market practice)" in prose
    assert "separate deflation option (FEDS 2011-58)" in prose


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_real_yield_catalog_is_solved_without_the_floor(path):
    assumptions = " ".join(_entry(path, "REAL_YIELD")["model_assumptions"])
    assert "No deflation floor: the yield is solved in real terms on the unfloored index ratio" in assumptions
    assert "does not change with CPI (31 CFR 356 Appendix B III, and market practice)" in assumptions
    assert "separate deflation option (FEDS 2011-58)" in assumptions


@pytest.mark.parametrize("name", TIPS_MEASURES)
def test_proto_floor_pointers_name_the_principal_row(name):
    prose = _prose(_blocks(MEASURE_PROTO.read_text())[name])
    assert PRINCIPAL_ROW in prose
    assert "INFLATION_ADJUSTED_PRINCIPAL only" not in prose
    assert "final principal" not in prose


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_floor_pointers_name_the_principal_row(path):
    for name in ("ADJUSTED_COST_BASIS", "INDEX_RATIO"):
        assumptions = " ".join(_entry(path, name)["model_assumptions"])
        assert PRINCIPAL_ROW in assumptions, name
    for text in _strings(json.loads(path.read_text())):
        assert "INFLATION_ADJUSTED_PRINCIPAL only" not in text
        assert "final principal (INFLATION_ADJUSTED_PRINCIPAL)" not in text


def test_java_measure_description_is_unfloored():
    text = MEASURE_JAVA.read_text()
    assert "with the deflation floor" not in text
    assert "unfloored; the par floor applies only to principal at maturity" in text


# ---------- guardrail: comment and catalog text only ----------

def test_undo_gives_main_measure_proto():
    undone = lm562_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm562_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no declaration changed.
    assert BEFORE["proto_swaps"]
    for swap in BEFORE["proto_swaps"]:
        for text in (swap["after"], swap["before"]):
            for line in text.splitlines():
                assert line.strip().startswith("//"), line
    assert {s["key"] for s in BEFORE["catalog_swaps"]} == {"formula", "model_assumptions"}


def test_undo_leaves_text_without_lm562_unchanged():
    undone = lm562_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm562_undo.undo_proto(undone) == undone


def test_measure_enum_values_unchanged():
    declared = {name: int(number) for name, number in
                re.findall(r"^\s+([A-Z0-9_]+) = (\d+);", "\n".join(_blocks(MEASURE_PROTO.read_text()).values()), re.MULTILINE)}
    assert declared["INFLATION_ADJUSTED_PRINCIPAL"] == 11
    assert declared["REAL_YIELD"] == 10
    assert declared["PRESENT_VALUE_CASHFLOWS"] == 12
    for name, number in declared.items():
        assert measure_pb2.MeasureProto.Value(name) == number, name
