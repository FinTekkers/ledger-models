"""MARKET_VALUE is the full (dirty) value for bonds, TIPS and FRNs (LM-519,
owner ruling of 28 Nov 2026).

measure.proto and all five measures.json copies define Bond and FRN
MARKET_VALUE as clean value + ACCRUED_INTEREST, and TIPS as real price ×
index ratio plus inflation-adjusted accrued; equity and cash keep their
formula. All carry the CRWV worked example, which recomputes from the 30/360
US day count. PROFIT_LOSS states the rule confirmed at the Plan gate (full
market value − full cost, full cost includes the accrued paid at purchase,
coupons are child cash), with no clean-cost fallback, and so does Measure.java.
The release notes name each consumer. Swapping the LM-519 text back
(lm519_undo) gives main's measure.proto and catalogs, so nothing else changed.

Comments are found by the name they document, never by line number.
"""
import hashlib
import json
import re
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import lm561_undo
import pytest

from fintekkers.models.security.day_count_convention_pb2 import DayCountConventionProto
from fintekkers.wrappers.models.security.day_count import day_count, year_fraction
from lm519_undo import BEFORE, block, undo_catalog, undone_proto

REPO_ROOT = Path(__file__).resolve().parents[3]
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
CATALOGS = {
    "protos": REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    "java": REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    "python": REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    "rust": REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
    "javascript": REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
}
MEASURE_JAVA = REPO_ROOT / "ledger-models-java" / "src" / "main" / "java" / "common" / "models" / "postion" / "Measure.java"
NOTES = REPO_ROOT / "docs" / "release-notes" / "lm-519.md"
SOURCES = ["proto", *CATALOGS]

BOND_DAY_COUNT = "the bond's day count (BondDetails.day_count, else its hierarchy default)"
BOND_FORMULA = "MarketValue = clean_price / 100 * directed_quantity + ACCRUED_INTEREST"
TIPS_FORMULA = "clean_price / 100 * index_ratio * directed_quantity + ACCRUED_INTEREST"
CRWV = ("CRWV 9.25% 2030, 1,000,000 face at 81.375, settle 2026-11-30: "
        "813,750 + 45,993.06 = 859,743.06")
EQUITY_CASH = "MarketValue = price / 100 * directed_quantity"
RULE = ("PROFIT_LOSS = full market value − full cost. Full cost includes the accrued interest paid at "
        "purchase. Coupon income is booked as child cash")
ABSENT = ["there are no lots", "a lot has no open_date", "a needed fixing is missing",
          "never 0, never the clean-cost fallback"]
CLEAN_COST = ["d = 100", "(bonds, TIPS, FRNs)"]
LM519 = ("MARKET_VALUE", "UNADJUSTED_COST_BASIS", "PROFIT_LOSS", "PROFIT_LOSS_PERCENT")


def _prose(text: str) -> str:
    """Comment markers dropped, whitespace collapsed."""
    return " ".join(text.replace("//", " ").split())


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, name
    return entries[0]


def _entry_text(path: Path, name: str) -> str:
    entry = _entry(path, name)
    return _prose(" ".join([entry["description"], entry["formula"], entry["units"]] + entry["model_assumptions"]))


def _text(source: str, name: str) -> str:
    if source == "proto":
        return _prose(block(MEASURE_PROTO.read_text(), name))
    return _entry_text(CATALOGS[source], name)


def _round(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ── Metric 1: one full-value definition everywhere ─────────────────────────

@pytest.mark.parametrize("source", SOURCES)
def test_market_value_full_in_proto_and_catalogs(source):
    text = _text(source, "MARKET_VALUE")
    assert "full (dirty) value" in text
    assert BOND_FORMULA in text
    assert BOND_DAY_COUNT in text
    assert TIPS_FORMULA in text
    assert "inflation-adjusted accrued" in text
    assert CRWV in text
    assert "ACT/ACT" not in text


def test_equity_and_cash_market_value_unchanged():
    before = BEFORE["measure_proto_blocks"]["MARKET_VALUE"].splitlines()
    after = block(MEASURE_PROTO.read_text(), "MARKET_VALUE").splitlines()
    for line in ("  //   MarketValue = (price * face_value / 100) * (directed_quantity / face_value)",
                 "  //               = price / 100 * directed_quantity",
                 "  //   Where price is quoted as a percentage of par (e.g. 95 means 95% of face).",
                 "  // Applicability: Bond, TIPS, FRN, Equity (price=share price, face_value=1), Cash."):
        assert line in before and line in after, line
    formula = after.index("  // Formula (Equity and Cash):")
    assert after[formula + 1:formula + 4] == before[3:6]
    assert BEFORE["catalog"]["MARKET_VALUE"]["formula"].startswith(EQUITY_CASH + ";")
    for path in CATALOGS.values():
        assert _entry(path, "MARKET_VALUE")["formula"].startswith(f"Equity and Cash: {EQUITY_CASH};")


# ── Metric 2: the example adds up, and the copies match ────────────────────

@pytest.mark.parametrize("source", SOURCES)
def test_crwv_example_adds_up(source):
    text = _text(source, "MARKET_VALUE")
    # The inputs the example text states.
    assert "30/360 US, coupons Jun 1 and Dec 1, from 2026-06-01" in text
    assert "179 of the period's 180 days, 0.0925 / 2 * 179 / 180 * 1,000,000" in text
    start, settle, next_coupon = date(2026, 6, 1), date(2026, 11, 30), date(2026, 12, 1)
    thirty_360 = DayCountConventionProto.THIRTY_360_US
    assert day_count(thirty_360, start, settle) == 179
    assert day_count(thirty_360, start, next_coupon) == 180
    assert year_fraction(thirty_360, start, settle) == 179 / 360

    face, price, coupon = Decimal("1000000"), Decimal("81.375"), Decimal("0.0925")
    clean = _round(price / 100 * face)
    accrued = _round(coupon / 2 * Decimal(179) / Decimal(180) * face)
    # Each part rounded to cents, then added.
    assert (clean, accrued) == (Decimal("813750.00"), Decimal("45993.06"))
    assert clean + accrued == Decimal("859743.06")
    assert "= 45,993.0555... → 45,993.06" in text or "= 45,993.0555... -> 45,993.06" in text


@pytest.mark.parametrize("name", LM519)
def test_catalog_market_value_identical(name):
    golden = _entry(CATALOGS["protos"], name)
    for source, path in CATALOGS.items():
        assert _entry(path, name) == golden, source


# ── Metric 3 and guardrail 3: the P&L rule, no clean-cost fallback ─────────

@pytest.mark.parametrize("source", SOURCES)
def test_pnl_rule_stated(source):
    for name in ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT"):
        text = _text(source, name)
        assert RULE in text, name
        assert "(LM-493 decision 5) and is never part of PROFIT_LOSS" in text, name
        for phrase in ABSENT[:2] + ABSENT[3:]:
            assert phrase in text, (name, phrase)
        for phrase in CLEAN_COST:
            assert phrase not in text, (name, phrase)
    text = _text(source, "PROFIT_LOSS")
    assert ABSENT[2] in text
    assert "(price_i / 100 * face_i + AccruedInterest(S_i, face_i))" in text
    assert "UnadjustedCostBasis is not used" in text
    assert "PROFIT_LOSS for Bond, TIPS and FRN does not use it" in _text(source, "UNADJUSTED_COST_BASIS")


def _java_string(name: str) -> str:
    source = MEASURE_JAVA.read_text()
    match = re.search(rf"^\s+{name}\((.*?)\),$", source, re.MULTILINE | re.DOTALL)
    assert match, name
    return "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', match.group(1)))


def test_java_measure_strings_follow_lm519():
    for name in ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT"):
        text = _java_string(name)
        assert RULE in text, name
        assert "d = 1 for dollar-quoted securities (equities, cash)" in text, name
        assert "never a clean-cost fallback" in text, name
        for phrase in CLEAN_COST:
            assert phrase not in text, (name, phrase)
    assert "full (dirty) value: clean value plus ACCRUED_INTEREST" in _java_string("MARKET_VALUE")
    assert "d = 100" not in MEASURE_JAVA.read_text()


# ── Metric 4 (Manual; this is the gate): release notes name the consumers ──

def test_release_notes_name_consumers():
    notes = NOTES.read_text()
    for repo in ("valuation-service", "ledger-service", "ui-service"):
        assert f"`{repo}`" in notes, repo
    assert "LS-237" in notes and "813,750" in notes and "859,743.06" in notes
    assert "market value labels" in notes
    assert RULE.replace("PROFIT_LOSS", "`PROFIT_LOSS`") in notes
    # The three P&L behaviour changes.
    assert "TIPS P&L figures change" in notes
    assert "Bonds with no lots become absent" in notes
    assert "FRN P&L is absent without fixings" in notes


# ── Guardrails 1 and 2: text only; ACCRUED_INTEREST and the rest unchanged ─

def test_guardrails():
    proto = MEASURE_PROTO.read_text()
    unchanged = BEFORE["accrued_interest_unchanged"]
    # LM-561 later states the Treasury FRN fixing rule here; swap it back.
    assert lm561_undo.undo_proto(block(proto, "ACCRUED_INTEREST")) == unchanged["measure_proto_block"]
    assert "ACT/ACT accrued" not in proto
    # Undoing LM-519 gives back main's measure.proto byte for byte.
    assert hashlib.sha256(undone_proto().encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]
    for source, path in CATALOGS.items():
        catalog = json.loads(path.read_text())
        accrued = [m for m in lm561_undo.undo_catalog(catalog)["measures"] if m["name"] == "ACCRUED_INTEREST"]
        assert accrued == [unchanged["catalog"]], source
        assert "ACT/ACT accrued" not in path.read_text(), source
        undone = json.dumps(undo_catalog(catalog), sort_keys=True, ensure_ascii=False)
        assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"], source
