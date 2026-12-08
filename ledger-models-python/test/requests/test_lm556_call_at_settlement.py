"""LM-556: the yield of a call exercisable at settlement (owner ruling 8 Dec
2026, Option B).

A FROM_DATE or PAR_CALL window open at settlement redeems on the notice date,
settlement + 30 calendar days, unadjusted, at that entry's price; it is
ignored if the notice date is not before the window's end. A ONE_TIME call on
or before settlement is excluded. Calls starting after settlement are as
before. The rule lives in proto comments only (CallTypeProto, call_yields,
YIELD_TO_WORST, YIELD_TO_NEXT_CALL, NO_CALL_AFTER_SETTLEMENT): no wire change.

ledger-models computes no yield and selects no date (VS-199 does). Expected
values come only from ledger-models-protos/fixtures/
call_at_settlement_golden_cases.json. _oracle_redemption_dates below restates
the comment rule for dates only, so each golden case is shown to follow it;
it is test code, never imported by the library.
"""
import copy
import hashlib
import importlib.util
import json
import re
import subprocess
import tarfile
import tempfile
from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO
from pathlib import Path

import pytest

from fintekkers.models.security.bond.call_schedule_pb2 import CallTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.requests.util.errors.summary_pb2 import SummaryProto
from fintekkers.requests.valuation.valuation_response_pb2 import CallYieldProto, ValuationResponseProto
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

REPO_ROOT = Path(__file__).resolve().parents[3]
PROTOS = REPO_ROOT / "ledger-models-protos"
FIXTURES = PROTOS / "fixtures"
CALL_SCHEDULE = "fintekkers/models/security/bond/call_schedule.proto"
VALUATION_RESPONSE = "fintekkers/requests/valuation/valuation_response.proto"
MEASURE = "fintekkers/models/position/measure.proto"
ERROR = "fintekkers/requests/util/errors/error.proto"
PROTO_FILES = [CALL_SCHEDULE, VALUATION_RESPONSE, MEASURE, ERROR]
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]

DOC = json.loads((FIXTURES / "call_at_settlement_golden_cases.json").read_text())
CASES = {case["id"]: case for case in DOC["cases"]}
APPROVED_IDS = {"aapl-3.35-2027-par-call-open", "cb7-one-time-on-settlement", "cb7-from-date-opens-s-plus-1"}
LM551_FIXTURE = FIXTURES / "call_yields_golden_cases.json"
LM551 = {case["id"]: case for case in json.loads(LM551_FIXTURE.read_text())["cases"]}
# call_yields_golden_cases.json on main at 3834df17 (guardrail 3: never edited).
LM551_FIXTURE_SHA256 = "47cb1204ea4a27853511f48fb46674449881d3195aabd08c5dde1dbe22fcca23"
# main before LM-556, for the wire-shape check (guardrail 1).
BASE = "3834df17905f9e51f51658784ef874a6d963c47d"

NOTICE_DAYS = 30
RULING = "owner-ruling:LM-556-2026-12-08"
# The LM-551 full-slug form: <knowledge doc slug>-<10 hex>#<anchor>.
SLUG = re.compile(r"^fintekkers-[a-z0-9_-]+-[0-9a-f]{10}#[a-z0-9-]+$")
OLD_TEXT = ("is the settlement date", "uses the settlement date")
NOTICE_SENTENCE = (
    "Call exercisable at settlement (LM-556): a FROM_DATE or PAR_CALL window whose start_date is on or "
    "before settlement uses the notice date, at that entry's price. The notice date is settlement + 30 "
    "calendar days, unadjusted (never rolled to a business day). The window is ignored if the notice date "
    "is not before the window's end."
)
# The MAKE_WHOLE bullet as LM-550 wrote it (guardrail 2).
MAKE_WHOLE_BULLET = (
    "// - MAKE_WHOLE is excluded from worst: readers never use a MAKE_WHOLE entry\n"
    "//   as a yield-to-worst candidate.\n"
)

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _d(iso: str) -> date:
    return date.fromisoformat(iso)


def _date(iso: str) -> LocalDateProto:
    year, month, day = (int(part) for part in iso.split("-"))
    return LocalDateProto(year=year, month=month, day=day)


def _iso(value: LocalDateProto) -> str:
    return f"{value.year:04d}-{value.month:02d}-{value.day:02d}"


def _comment_text(relative: str) -> str:
    """Every `//` line of a proto, markers dropped and joined, so a sentence
    may wrap."""
    lines = (PROTOS / relative).read_text().splitlines()
    return " ".join(re.sub(r"^\s*//\s*", "", line) for line in lines if line.lstrip().startswith("//"))


# ---------- the date oracle: the comment rule, dates only ----------

def _oracle_redemption_dates(inputs: dict) -> list:
    """[(redemption_date, price, call_type, from_notice)] that CallTypeProto's
    rule gives for a case's inputs, maturity last. Dates only: no yields."""
    settlement, maturity = _d(inputs["settlement"]), _d(inputs["maturity"])
    schedule = inputs["call_schedule"]
    out = []
    for i, entry in enumerate(schedule):
        kind, start = entry["type"], _d(entry["start_date"])
        if kind == "MAKE_WHOLE":
            continue
        if kind == "ONE_TIME":
            if start > settlement:
                out.append((start, entry["price"], kind, False))
            continue
        end = _d(schedule[i + 1]["start_date"]) if i + 1 < len(schedule) else maturity
        if end <= settlement:
            continue
        if start > settlement:
            out.append((start, entry["price"], kind, False))
            continue
        notice = settlement + timedelta(days=NOTICE_DAYS)
        if notice < end:
            out.append((notice, entry["price"], kind, True))
    out.append((maturity, 100, "UNKNOWN_CALL_TYPE", False))
    return out


def _assert_follows_rule(case: dict) -> None:
    """The case's expected call_yields are exactly the oracle's, in order, and
    a notice-date entry cites the owner ruling."""
    expected = case["expected"]["call_yields"]
    oracle = _oracle_redemption_dates(case["inputs"])
    got = [(_d(e["redemption_date"]), e["redemption_price"], e["call_type"]) for e in expected]
    assert got == [(when, price, kind) for when, price, kind, _ in oracle], case["id"]
    for entry, (when, _, _, from_notice) in zip(expected, oracle):
        if from_notice:
            assert entry.get("notice_date") == entry["redemption_date"], case["id"]
            assert entry.get("notice_date_source") == RULING, case["id"]
        else:
            assert "notice_date" not in entry and "notice_date_source" not in entry, case["id"]


def _response(case: dict) -> ValuationResponseProto:
    """The case's response as VS-199 would write it, from the fixture only."""
    expected = case["expected"]
    response = ValuationResponseProto(summary=SummaryProto())
    for entry in expected["call_yields"]:
        response.call_yields.append(CallYieldProto(
            redemption_date=_date(entry["redemption_date"]),
            price=encode_decimal(Decimal(str(entry["redemption_price"]))),
            call_type=CallTypeProto.Value(entry["call_type"]),
            redemption_yield=encode_decimal(Decimal(str(entry["yield_pct_semiannual_bey"])) / 100),
        ))
    response.yield_to_worst_date.CopyFrom(_date(expected["yield_to_worst_date"]))
    return response


def _roundtrip(message):
    return type(message).FromString(message.SerializeToString())


# ---------- metric 1 and guardrail 4: exactly one rule in the comments ----------

def test_call_type_comment_states_the_notice_date_rule():
    assert NOTICE_SENTENCE in _comment_text(CALL_SCHEDULE)
    assert "A ONE_TIME entry whose start_date is on or before settlement is ignored." in _comment_text(CALL_SCHEDULE)


def test_call_yields_comment_states_the_rule_next_to_no_call_after_settlement():
    text = _comment_text(VALUATION_RESPONSE)
    assert ("a FROM_DATE or PAR_CALL window open at settlement uses the notice date, settlement + 30 "
            "calendar days, unadjusted, and is left out if that date is not before the window's end; "
            "a ONE_TIME call on or before settlement is left out.") in text
    assert "it holds only the maturity entry (NO_CALL_AFTER_SETTLEMENT)." in text


@pytest.mark.parametrize("relative", PROTO_FILES)
def test_old_settlement_date_rule_gone_from_protos(relative):
    text = _comment_text(relative)
    for old in OLD_TEXT:
        assert old not in text, (relative, old)


@pytest.mark.parametrize("path", CATALOGS, ids=[str(p.relative_to(REPO_ROOT)) for p in CATALOGS])
def test_old_settlement_date_rule_gone_from_catalogs(path):
    text = path.read_text()
    for old in OLD_TEXT:
        assert old not in text, old
    assert text.count("uses the notice date, settlement + 30 calendar days, unadjusted") == 2


# ---------- guardrail 2: MAKE_WHOLE unchanged ----------

def test_make_whole_bullet_unchanged():
    assert (PROTOS / CALL_SCHEDULE).read_text().count(MAKE_WHOLE_BULLET) == 1


# ---------- the golden cases: shape, sources, never an error ----------

def test_case_ids_are_the_approved_set():
    assert len(DOC["cases"]) == len(CASES)
    assert set(CASES) == APPROVED_IDS
    assert DOC["notice_days"] == NOTICE_DAYS


@pytest.mark.parametrize("case_id", sorted(APPROVED_IDS))
def test_yield_cites_bond_maths_by_full_slug(case_id):
    source = CASES[case_id]["source"]
    assert SLUG.match(source), source
    assert "knowledge-bond-maths" in source


def test_apple_notice_date_cites_the_owner_ruling():
    first = CASES["aapl-3.35-2027-par-call-open"]["expected"]["call_yields"][0]
    assert first["notice_date_source"] == RULING


@pytest.mark.parametrize("case_id", sorted(APPROVED_IDS))
def test_case_follows_the_rule(case_id):
    _assert_follows_rule(CASES[case_id])


@pytest.mark.parametrize("case_id", sorted(APPROVED_IDS))
def test_never_an_error(case_id):
    case = CASES[case_id]
    assert case["expected"]["errors"] == []
    assert case["expected"]["warnings"] == []
    decoded = _roundtrip(_response(case))
    assert decoded.HasField("summary")
    assert len(decoded.summary.errors) == 0
    assert len(decoded.summary.warnings) == 0
    assert len(decoded.call_yields) >= 2


@pytest.mark.parametrize("case_id", sorted(APPROVED_IDS))
def test_golden_case_round_trips_within_tolerance(case_id):
    case = CASES[case_id]
    tolerance = Decimal(str(case["tolerance"]["abs"]))
    expected = case["expected"]["call_yields"]
    decoded = _roundtrip(_response(case))
    assert len(decoded.call_yields) == len(expected)
    for i, (entry, want) in enumerate(zip(decoded.call_yields, expected)):
        assert _iso(entry.redemption_date) == want["redemption_date"], i
        assert decode_decimal(entry.price) == Decimal(str(want["redemption_price"])), i
        assert CallTypeProto.Name(entry.call_type) == want["call_type"], i
        assert entry.call_type != CallTypeProto.MAKE_WHOLE, i
        actual_pct = decode_decimal(entry.redemption_yield) * 100
        assert abs(actual_pct - Decimal(str(want["yield_pct_semiannual_bey"]))) <= tolerance, i
    assert _iso(decoded.call_yields[-1].redemption_date) == case["inputs"]["maturity"]
    # The worst date is the lowest yield's date (ties: the earliest).
    lowest = min(expected, key=lambda e: (e["yield_pct_semiannual_bey"], e["redemption_date"]))
    assert _iso(decoded.yield_to_worst_date) == lowest["redemption_date"] == case["expected"]["yield_to_worst_date"]


# ---------- metric 2: Apple's PAR_CALL window open at settlement ----------

def test_apple_par_call_open_at_settlement_redeems_on_the_notice_date():
    case = CASES["aapl-3.35-2027-par-call-open"]
    inputs = case["inputs"]
    assert (inputs["settlement"], inputs["clean_price"], inputs["coupon_rate_pct"], inputs["maturity"]) == (
        "2026-12-01", 99.717, 3.35, "2027-02-09")
    par_call = [e for e in inputs["call_schedule"] if e["type"] == "PAR_CALL"]
    assert len(par_call) == 1 and _d(par_call[0]["start_date"]) <= _d(inputs["settlement"])
    entries = case["expected"]["call_yields"]
    assert [(e["call_type"], e["redemption_date"], e["redemption_price"]) for e in entries] == [
        ("PAR_CALL", "2026-12-31", 100), ("UNKNOWN_CALL_TYPE", "2027-02-09", 100)]
    assert _d("2026-12-31") - _d(inputs["settlement"]) == timedelta(days=NOTICE_DAYS)
    # Priced below the call price: the worst is maturity, so YTW = YTM.
    assert case["expected"]["yield_to_worst_date"] == "2027-02-09"


# ---------- metric 3: a ONE_TIME call dated on settlement is excluded ----------

def test_one_time_on_settlement_is_excluded_and_cb7_entries_are_unchanged():
    case = CASES["cb7-one-time-on-settlement"]
    inputs = case["inputs"]
    assert (inputs["settlement"], inputs["clean_price"]) == ("2026-12-15", 104)
    for lm551_id in ("cb7-yield-to-next-call", "cb7-yield-to-worst"):
        assert (LM551[lm551_id]["inputs"]["settlement"], LM551[lm551_id]["inputs"]["clean_price"]) == (
            inputs["settlement"], inputs["clean_price"])
    on_settlement = [e for e in inputs["call_schedule"] if e["start_date"] == inputs["settlement"]]
    assert [e["type"] for e in on_settlement] == ["ONE_TIME"]
    # The schedule is LM-551's cb7 schedule plus that one call.
    others = [e for e in inputs["call_schedule"] if e not in on_settlement]
    assert others == LM551["cb7-yield-to-next-call"]["inputs"]["call_schedule"]

    entries = case["expected"]["call_yields"]
    assert inputs["settlement"] not in [e["redemption_date"] for e in entries]
    lm551_entries = [LM551[e["lm551_case"]] for e in entries]
    assert [c["measure"] for c in lm551_entries] == [f"call_yields[{i}].yield_pct_semiannual_bey" for i in range(4)]
    for entry, lm551 in zip(entries, lm551_entries):
        assert entry["redemption_date"] == lm551["inputs"]["redemption_date"]
        assert entry["redemption_price"] == lm551["inputs"]["redemption_price"]
        assert entry["call_type"] == lm551["inputs"].get("call_type", "UNKNOWN_CALL_TYPE")
        assert entry["yield_pct_semiannual_bey"] == lm551["expected"]
    assert case["expected"]["yield_to_worst_date"] == LM551["cb7-yield-to-worst-date"]["expected"]


# ---------- metric 4: a FROM_DATE window opening the day after settlement ----------

def test_from_date_opening_day_after_settlement_uses_its_start_date():
    case = CASES["cb7-from-date-opens-s-plus-1"]
    inputs = case["inputs"]
    (window,) = inputs["call_schedule"]
    assert window["type"] == "FROM_DATE"
    assert _d(window["start_date"]) == _d(inputs["settlement"]) + timedelta(days=1)
    entries = case["expected"]["call_yields"]
    assert [(e["call_type"], e["redemption_date"], e["redemption_price"]) for e in entries] == [
        ("FROM_DATE", "2026-12-16", 102), ("UNKNOWN_CALL_TYPE", "2030-06-15", 100)]


# ---------- the oracle can fail: a broken copy of each case is rejected ----------

def _broken(case_id: str, change) -> dict:
    case = copy.deepcopy(CASES[case_id])
    change(case["expected"]["call_yields"])
    return case


def _apple_on_settlement(entries):
    entries[0]["redemption_date"] = entries[0]["notice_date"] = "2026-12-01"


def _cb7_one_time_included(entries):
    entries.insert(0, {"redemption_date": "2026-12-15", "redemption_price": 104.5, "call_type": "ONE_TIME",
                       "yield_pct_semiannual_bey": 0})


def _s_plus_1_moved_to_s_plus_31(entries):
    entries[0]["redemption_date"] = "2027-01-15"


@pytest.mark.parametrize("case_id, change", [
    ("aapl-3.35-2027-par-call-open", _apple_on_settlement),
    ("cb7-one-time-on-settlement", _cb7_one_time_included),
    ("cb7-from-date-opens-s-plus-1", _s_plus_1_moved_to_s_plus_31),
], ids=["apple-on-settlement", "cb7-one-time-included", "s-plus-1-moved-to-s-plus-31"])
def test_oracle_rejects_a_broken_case(case_id, change):
    with pytest.raises(AssertionError):
        _assert_follows_rule(_broken(case_id, change))


def test_oracle_rejects_a_notice_date_without_the_ruling():
    case = copy.deepcopy(CASES["aapl-3.35-2027-par-call-open"])
    del case["expected"]["call_yields"][0]["notice_date_source"]
    with pytest.raises(AssertionError):
        _assert_follows_rule(case)


# ---------- oracle boundaries (dates only) ----------

def _bond(settlement: str, maturity: str, *schedule) -> dict:
    return {"settlement": settlement, "maturity": maturity, "call_schedule": [
        {"start_date": start, "price": price, "type": kind} for start, price, kind in schedule]}


@pytest.mark.parametrize("inputs, dates", [
    # A window opening exactly on settlement is open: the notice date.
    (_bond("2026-12-01", "2030-06-01", ("2026-12-01", 101, "FROM_DATE")), ["2026-12-31", "2030-06-01"]),
    # The notice date on the window's end: ignored ("not before").
    (_bond("2026-12-01", "2026-12-31", ("2026-06-01", 100, "PAR_CALL")), ["2026-12-31"]),
    # A short-dated bond: the notice date is after maturity, maturity only.
    (_bond("2026-12-01", "2026-12-20", ("2026-06-01", 100, "PAR_CALL")), ["2026-12-20"]),
    # A step-down whose next step starts inside the 30 days uses its own start_date.
    (_bond("2026-12-01", "2030-06-01", ("2026-06-01", 102, "FROM_DATE"), ("2026-12-20", 101, "FROM_DATE")),
     ["2026-12-20", "2030-06-01"]),
    # A ONE_TIME call inside the notice period, after settlement, is as before.
    (_bond("2026-12-01", "2030-06-01", ("2026-12-11", 101, "ONE_TIME")), ["2026-12-11", "2030-06-01"]),
    # A ONE_TIME call before settlement is excluded.
    (_bond("2026-12-01", "2030-06-01", ("2026-11-30", 101, "ONE_TIME")), ["2030-06-01"]),
    # Unadjusted: a notice date on a Saturday stays there.
    (_bond("2026-12-03", "2030-06-01", ("2026-06-01", 100, "PAR_CALL")), ["2027-01-02", "2030-06-01"]),
], ids=["start-on-settlement", "notice-on-window-end", "short-dated", "step-down-inside-notice",
        "one-time-inside-notice", "one-time-before-settlement", "weekend-notice-unadjusted"])
def test_oracle_boundaries(inputs, dates):
    assert [when.isoformat() for when, *_ in _oracle_redemption_dates(inputs)] == dates


def test_weekend_notice_date_is_a_saturday():
    assert _d("2027-01-02").weekday() == 5


# ---------- guardrail 3: the LM-551 fixture is untouched ----------

def test_lm551_fixture_unchanged():
    assert hashlib.sha256(LM551_FIXTURE.read_bytes()).hexdigest() == LM551_FIXTURE_SHA256


# ---------- guardrail 1: no existing value or field changes on the wire ----------

def _shape_of(root: Path) -> dict:
    fds = wire_diff.compile_set(root)
    kept = [f for f in fds.file if f.name in PROTO_FILES]
    assert sorted(f.name for f in kept) == sorted(PROTO_FILES)
    del fds.file[:]
    fds.file.extend(kept)
    return wire_diff.shape(fds)


def test_wire_shape_of_the_edited_protos_unchanged_since_base():
    archive = subprocess.run(["git", "archive", "--format=tar", BASE, "ledger-models-protos"], cwd=REPO_ROOT,
                             check=True, capture_output=True).stdout
    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(fileobj=BytesIO(archive)) as tar:
            tar.extractall(tmp, filter="data")
        before = _shape_of(Path(tmp) / "ledger-models-protos")
    after = _shape_of(PROTOS)
    changed = sorted(k for k in before if after.get(k) != before[k])
    assert changed == []
    call_type = ".fintekkers.models.security.bond.CallTypeProto"
    assert {k: v for k, v in after.items() if call_type in k} == {k: v for k, v in before.items() if call_type in k}
