"""LM-561: the Treasury FRN fixing rule in the accrual and amortisation contract.

31 CFR 356.20(c) and 31 CFR 356 Appendix B §C.1 and §C.3: an auction's rate
applies from the calendar day after the auction (the most recent auction
strictly before the accrual day); the index is the high rate converted to a
money-market yield (actual/360), rounded to 9 decimals; each day's rate,
index plus spread, is floored at 0; and an auction in the two business days
before an interest payment date is excluded from that period's rate. The
ACCRUED_INTEREST and ADJUSTED_COST_BASIS text in measure.proto and every
measures.json copy states it. Comment and catalog text only: no field,
number or enum value changes.

Blocks and entries are found by name, never by line number.
"""
import hashlib
import json
import re
from pathlib import Path

import lm561_undo
import pytest

from fintekkers.models.position import measure_pb2

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
ADR = REPO_ROOT / "docs" / "adr" / "amortisation_elections.md"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm561_undo.BEFORE

CFR = "31 CFR 356.20(c) and 31 CFR 356 Appendix B §C.1 and §C.3"
EFFECTIVE_DAY = "an auction's rate applies from the calendar day after the auction"
LOCKOUT = "an auction in the two business days before an interest payment date is excluded from that period's rate"
OLD_RULE = "on or before"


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


def _treasury_frn(prose: str) -> str:
    """The Treasury FRN part of an ADJUSTED_COST_BASIS comment: from its
    heading up to the SOFR and FED_FUNDS heading."""
    start = prose.index("Treasury FRN (frn_extension.reference_rate_index T_BILL_13_WEEK")
    return prose[start:prose.index("SOFR and FED_FUNDS FRNs", start)]


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, (path, name)
    return entries[0]


def _treasury_lines(entry: dict) -> list:
    return [line for line in entry["model_assumptions"] if line.startswith("Treasury FRN")]


# ---------- metric 1: measure.proto states the rule ----------

def test_accrued_interest_proto_states_the_fixing_rule():
    prose = _prose(_blocks(MEASURE_PROTO.read_text())["ACCRUED_INTEREST"])
    assert f"under Treasury's rule ({CFR})" in prose
    assert "AccruedInterest = Σ_{each day d} max(index_fixing_d + spread, 0) / 360 * directed_quantity" in prose
    assert "Effective day: an auction's rate applies from the calendar day after the auction" in prose
    assert "auction strictly before day d (fixing_date < d)" in prose
    assert "money-market yield (actual/360), rounded to 9 decimals" in prose
    assert "Zero floor: each day's rate, index_fixing_d + spread, has a minimum of 0%" in prose
    assert f"Lockout: {LOCKOUT}" in prose
    assert "that day's (13-week bill index fixing + spread) / 360" not in prose


def test_adjusted_cost_basis_proto_states_the_fixing_rule():
    treasury = _treasury_frn(_prose(_blocks(MEASURE_PROTO.read_text())["ADJUSTED_COST_BASIS"]))
    assert "coupon_i = max(MMY(fixing_i) + spread / 10000, 0)" in treasury
    assert f"Treasury fixing rule ({CFR}, as for ACCRUED_INTEREST)" in treasury
    assert f"Effective day: {EFFECTIVE_DAY}" in treasury
    assert "the latest fixing_date strictly before the accrual start" in treasury
    assert f"Lockout: {LOCKOUT}" in treasury
    assert "Zero floor: the rate, index plus spread, is floored at 0" in treasury
    assert "(actual/360), rounded to 9 decimals (31 CFR 356 Appendix B §C.1)" in treasury
    assert "= 0.042603927 (9 decimals)" in treasury
    assert "no fixing strictly before a needed date" in treasury
    assert OLD_RULE not in treasury


def test_sofr_and_fed_funds_keep_their_own_rule():
    prose = _prose(_blocks(MEASURE_PROTO.read_text())["ADJUSTED_COST_BASIS"])
    sofr = prose[prose.index("SOFR and FED_FUNDS FRNs"):]
    assert "the latest fixing_date on or before the date, and no lockout or zero floor" in sofr
    assert "the Treasury fixing rule is for T_BILL_13_WEEK only" in sofr


def test_example_mmy_is_rounded_to_9_decimals():
    d = 0.04215
    assert round(360 * d / (360 - d * 91), 9) == 0.042603927


# ---------- metric 1: every catalog copy states the same rule ----------

@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_accrued_interest_catalog_states_the_fixing_rule(path):
    entry = _entry(path, "ACCRUED_INTEREST")
    assert (f"Treasury FRNs ({CFR}): AccruedInterest = Σ_{{each day d}} max(index_fixing_d + spread, 0) / 360"
            in entry["formula"])
    assert "most recent 13-week bill auction strictly before day d" in entry["formula"]
    assumptions = [line for line in entry["model_assumptions"] if line.startswith(f"Treasury FRNs ({CFR})")]
    assert len(assumptions) == 1
    line = assumptions[0]
    assert EFFECTIVE_DAY in line
    assert "money-market yield (actual/360), rounded to 9 decimals" in line
    assert "each day's rate (index + spread) is floored at 0%" in line
    assert f"{LOCKOUT} (lockout)" in line


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_adjusted_cost_basis_catalog_states_the_fixing_rule(path):
    treasury = " ".join(_treasury_lines(_entry(path, "ADJUSTED_COST_BASIS")))
    assert "coupon_i = max(MMY(fixing_i) + spread / 10000, 0)" in treasury
    assert f"Treasury fixing rule ({CFR}, as for ACCRUED_INTEREST)" in treasury
    assert EFFECTIVE_DAY in treasury
    assert "the latest fixing_date strictly before the accrual start" in treasury
    assert f"{LOCKOUT} (lockout)" in treasury
    assert "the rate, index plus spread, is floored at 0" in treasury
    assert "(actual/360), rounded to 9 decimals (31 CFR 356 Appendix B §C.1)" in treasury
    assert "no fixing strictly before a needed date" in treasury
    assert OLD_RULE not in treasury


def test_catalog_copies_are_byte_identical():
    assert len({path.read_bytes() for path in CATALOGS}) == 1


def test_adr_states_the_fixing_rule():
    text = ADR.read_text()
    section = text[text.index("## Treasury FRN (LM-383)"):text.index("## TBILL acquisition discount")]
    assert CFR in section
    assert f"{EFFECTIVE_DAY} (the latest `fixing_date` strictly before the date)" in section
    assert f"{LOCKOUT} (lockout)" in section
    assert "rounded to 9 decimals" in section
    assert "latest `fixing_date` on or before it" not in section


# ---------- guardrail: comment and catalog text only ----------

def test_undo_gives_main_measure_proto():
    undone = lm561_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm561_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no declaration changed.
    assert BEFORE["proto_swaps"]
    for swap in BEFORE["proto_swaps"]:
        for text in (swap["after"], swap["before"]):
            for line in text.splitlines():
                assert line.strip().startswith("//"), line
    assert {(s["measure"], s["key"]) for s in BEFORE["catalog_swaps"]} == {
        ("ACCRUED_INTEREST", "formula"),
        ("ACCRUED_INTEREST", "model_assumptions"),
        ("ADJUSTED_COST_BASIS", "model_assumptions"),
    }


def test_undo_leaves_text_without_lm561_unchanged():
    undone = lm561_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm561_undo.undo_proto(undone) == undone


def test_measure_enum_values_unchanged():
    assert measure_pb2.MeasureProto.Value("ACCRUED_INTEREST") == 20
    assert measure_pb2.MeasureProto.Value("ADJUSTED_COST_BASIS") == 4
