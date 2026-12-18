"""LM-569: the coupon schedule rule in the bond and measure contract.

Treasury fixes interest dates in the offering: a note maturing on a month end
pays on the last calendar day of each coupon month (91282CNV9, maturing
2027-08-31: "Interest Payment Dates: Last calendar day of February and
August"), and 31 CFR 356 Appendix B I.A.1 counts half-years such as
"February 29 to August 31 (in a leap year)". The BondDetailsProto comment in
security.proto, and the ACCRUED_INTEREST and PRESENT_VALUE_CASHFLOWS text in
measure.proto and every measures.json copy, state it. Comment and catalog
text only: no field, number or enum value changes.

Blocks and entries are found by name, never by line number.
"""
import calendar
import hashlib
import json
import re
from datetime import date
from pathlib import Path

import lm569_undo
import pytest

from fintekkers.models.position import measure_pb2
from fintekkers.models.security import security_pb2

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
SECURITY_PROTO = PROTOS / "fintekkers" / "models" / "security" / "security.proto"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm569_undo.BEFORE

CFR = "31 CFR 356 Appendix B I.A.1"
LEAP = '"February 29 to August 31 (in a leap year)"'
OFFERING = '"Interest Payment Dates: Last calendar day of February and August"'
ROLLING = "Business-day rolling of payment dates is unchanged"


def _prose(lines) -> str:
    """Comment lines on one line, so wrapping doesn't matter."""
    return " ".join(line.strip().lstrip("/").strip() for line in lines if line.strip().startswith("//"))


def _measure_block(name: str) -> str:
    """The `//` comment lines directly above `name = N;` in measure.proto."""
    lines = MEASURE_PROTO.read_text().splitlines()
    matches = [i for i, line in enumerate(lines) if re.match(rf"^\s+{name} = \d+;", line)]
    assert len(matches) == 1, (name, matches)
    first = matches[0]
    while lines[first - 1].strip().startswith("//"):
        first -= 1
    return _prose(lines[first:matches[0]])


def _bond_details_header() -> str:
    """The comment directly above `message BondDetailsProto {`."""
    lines = SECURITY_PROTO.read_text().splitlines()
    end = lines.index("message BondDetailsProto {")
    first = end
    while lines[first - 1].startswith("//"):
        first -= 1
    return _prose(lines[first:end])


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, (path, name)
    return entries[0]


def _coupon_date(maturity: date, k: int, months: int = 6) -> date:
    """The rule as the contract states it: maturity minus k periods, computed
    from maturity, month end when maturity is a month end."""
    total = maturity.year * 12 + maturity.month - 1 - k * months
    year, month = divmod(total, 12)
    last = calendar.monthrange(year, month + 1)[1]
    month_end = maturity.day == calendar.monthrange(maturity.year, maturity.month)[1]
    return date(year, month + 1, last if month_end else min(maturity.day, last))


# ---------- metric 1: security.proto states the rule ----------

def test_bond_details_states_the_coupon_schedule_rule():
    prose = _bond_details_header()
    assert "anchored on maturity_date" in prose
    assert "maturity_date minus k regular periods of 12 / coupon_frequency months" in prose
    assert "computed from maturity_date directly, never stepped from the previous coupon date" in prose
    assert ("End-of-month rule: when maturity_date is the last day of its month, every coupon date is "
            "the last day of its month") in prose
    assert f"91282CNV9 matures 2027-08-31; its offering announcement gives {OFFERING}" in prose
    assert "2026-02-28, 2026-08-31, 2027-02-28 and 2027-08-31" in prose
    assert f"{CFR} counts such half-years, e.g. {LEAP}" in prose
    assert ROLLING in prose


def test_maturity_date_comment_points_at_the_rule():
    text = SECURITY_PROTO.read_text()
    comment = text[text.index("  // issue_date / maturity_date:"):text.index("LocalDateProto issue_date = 6;")]
    assert "maturity_date anchors the coupon schedule" in _prose(comment.splitlines())


def test_stated_examples_follow_the_rule():
    # 91282CNV9's four dates, and the CFR's leap-year half-year.
    assert [_coupon_date(date(2027, 8, 31), k) for k in (3, 2, 1, 0)] == [
        date(2026, 2, 28), date(2026, 8, 31), date(2027, 2, 28), date(2027, 8, 31)]
    assert _coupon_date(date(2024, 8, 31), 1) == date(2024, 2, 29)
    # Not a month end: the day is kept, and clamped only in a shorter month.
    assert [_coupon_date(date(2027, 8, 30), k) for k in (1, 2)] == [date(2027, 2, 28), date(2026, 8, 30)]
    # Stepping from the previous date would drift: 2027-02-28 + 6 months is 2027-08-28.
    prose = _bond_details_header()
    assert "a 2027-08-30 maturity gives 2027-02-28, then 2026-08-30" in prose


# ---------- metric 1: measure.proto states the rule ----------

def test_accrued_interest_proto_states_the_rule():
    prose = _measure_block("ACCRUED_INTEREST")
    fixed = prose[prose.index("Fixed-coupon bonds:"):prose.index("TIPS: the fixed-coupon formula")]
    assert "the last and next coupon dates come from the BondDetailsProto coupon schedule rule" in fixed
    assert "maturity_date minus k regular periods, each computed from maturity_date" in fixed
    assert "the last day of the month when maturity_date is a month end" in fixed
    assert f"offering announcement; {CFR}, e.g. {LEAP}" in fixed
    assert ROLLING in fixed


def test_present_value_cashflows_proto_states_the_rule():
    prose = _measure_block("PRESENT_VALUE_CASHFLOWS")
    assert "each coupon row's cashflow_date follows the BondDetailsProto coupon schedule rule" in prose
    assert "maturity_date minus k regular periods, each computed from maturity_date" in prose
    assert "the last day of the month when maturity_date is a month end" in prose
    assert f"offering announcement; {CFR}" in prose
    assert ROLLING in prose


# ---------- metric 1: every catalog copy states the same rule ----------

@pytest.mark.parametrize("name", ["ACCRUED_INTEREST", "PRESENT_VALUE_CASHFLOWS"])
@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_states_the_rule(path, name):
    lines = [line for line in _entry(path, name)["model_assumptions"] if line.startswith("Coupon schedule")]
    assert len(lines) == 1
    line = lines[0]
    assert "anchored on maturity_date" in line
    assert "maturity_date minus k regular periods of 12 / coupon_frequency months" in line
    assert "never stepped from the previous date" in line
    assert "When maturity_date is the last day of its month, every coupon date is the last day of its month" in line
    assert f"91282CNV9 matures 2027-08-31 and its offering announcement gives {OFFERING}" in line
    assert f"{CFR} counts half-years such as {LEAP}" in line
    assert ROLLING in line


def test_catalog_copies_are_byte_identical():
    assert len({path.read_bytes() for path in CATALOGS}) == 1


# ---------- guardrail: comment and catalog text only ----------

def test_undo_gives_main_measure_proto():
    undone = lm569_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


def test_undo_gives_main_security_proto():
    undone = lm569_undo.undo_security_proto(SECURITY_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_security_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm569_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


def test_undo_swaps_comment_lines_only():
    # With the byte-for-byte undo above, this proves no declaration changed.
    assert BEFORE["proto_swaps"] and BEFORE["security_proto_swaps"]
    for swap in BEFORE["proto_swaps"] + BEFORE["security_proto_swaps"]:
        for text in (swap["after"], swap["before"]):
            for line in text.splitlines():
                assert line.strip().startswith("//"), line
    assert {(s["measure"], s["key"]) for s in BEFORE["catalog_swaps"]} == {
        ("ACCRUED_INTEREST", "model_assumptions"),
        ("PRESENT_VALUE_CASHFLOWS", "model_assumptions"),
    }
    for swap in BEFORE["catalog_swaps"]:
        # Each entry gains one line, appended; the rest is untouched.
        assert swap["after"][:-1] == swap["before"]


def test_undo_leaves_text_without_lm569_unchanged():
    undone = lm569_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm569_undo.undo_proto(undone) == undone
    undone = lm569_undo.undo_security_proto(SECURITY_PROTO.read_text())
    assert lm569_undo.undo_security_proto(undone) == undone


def test_enum_values_and_bond_detail_fields_unchanged():
    assert measure_pb2.MeasureProto.Value("ACCRUED_INTEREST") == 20
    assert measure_pb2.MeasureProto.Value("PRESENT_VALUE_CASHFLOWS") == 12
    fields = security_pb2.BondDetailsProto.DESCRIPTOR.fields_by_name
    assert fields["coupon_frequency"].number == 3
    assert fields["issue_date"].number == 6
    assert fields["maturity_date"].number == 7
