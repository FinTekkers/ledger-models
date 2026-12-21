"""LM-595 metric 5: the 20 approved golden cases for WEIGHTED_AVERAGE_LIFE and
the MBS effective MODIFIED_DURATION, CONVEXITY and DV01, plus two Bond
modified-duration guardrail cases.

The oracle is test code only, written from the measure.proto spec: WAL on the
month grid t_k = (w + k - 1) / 12; MBS prices P(y) = sum CF_k / (1 + y/12)^(k
- 1 + w) bumped 1bp each way; Bond modified duration from the street YTM
(MacaulayDuration / (1 + y/f), unchanged). No ledger-models code or engine
runs. Inputs, expected values and tolerances come only from
ledger-models-protos/fixtures/mbs_risk_golden_cases.json.
"""
import inspect
import json
from datetime import date
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
FIXTURE = json.loads((REPO_ROOT / "ledger-models-protos" / "fixtures" / "mbs_risk_golden_cases.json").read_text())
CASES = FIXTURE["cases"]
APPROVED_IDS = {
    "mbs-wal-pool-a-par", "mbs-wal-pool-a-price-independent", "mbs-wal-pool-a-mid-period", "mbs-wal-pool-b-12m",
    "mbs-wal-bullet-12m", "mbs-wal-position-face",
    "mbs-effdur-pool-a-par", "mbs-effconv-pool-a-par", "mbs-dv01-pool-a-par",
    "mbs-effdur-pool-a-discount", "mbs-effconv-pool-a-discount", "mbs-dv01-pool-a-discount",
    "mbs-effdur-pool-a-mid-period", "mbs-effconv-pool-a-mid-period", "mbs-dv01-pool-a-mid-period",
    "mbs-effdur-pool-a-negative-yield", "mbs-effconv-pool-a-negative-yield", "mbs-dv01-pool-a-negative-yield",
    "bond-guardrail-moddur-actact", "bond-guardrail-moddur-30360",
}
BY_ID = {c["id"]: c for c in CASES}


# ---------- oracle: MBS ----------

def wal(principal_schedule: list, w: float) -> float:
    """WAL = sum(t_k * P_k) / sum(P_k), t_k = (w + k - 1) / 12 years. Takes no
    yield or price: WAL is price-independent."""
    total = sum(principal_schedule)
    return sum((w + k - 1) / 12 * p for k, p in enumerate(principal_schedule, start=1)) / total


def _mbs_price(cash_flows: list, w: float, y: float) -> float:
    """Full price per 100 face, discounted monthly: CF_k / (1 + y/12)^(k - 1 + w)."""
    return sum(cf / (1 + y / 12) ** (k - 1 + w) for k, cf in enumerate(cash_flows, start=1))


def _bumped(inputs: dict):
    y, dy, w, cfs = inputs["yield"], inputs["bump"], inputs["w"], inputs["cash_flows"]
    return _mbs_price(cfs, w, y), _mbs_price(cfs, w, y + dy), _mbs_price(cfs, w, y - dy), dy


def mbs_modified_duration(inputs: dict) -> float:
    base, up, down, dy = _bumped(inputs)
    return (down - up) / (2 * dy * base)


def mbs_convexity(inputs: dict) -> float:
    base, up, down, dy = _bumped(inputs)
    return (down + up - 2 * base) / (dy ** 2 * base)


def mbs_dv01(inputs: dict) -> float:
    """Per the position's face: (P_down - P_up) / 2 * face / 100."""
    _, up, down, _ = _bumped(inputs)
    return (down - up) / 2 * inputs["face"] / 100


# ---------- oracle: Bond (existing MODIFIED_DURATION formula) ----------

def _add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    return date(d.year + month // 12, month % 12 + 1, d.day)


def _days(start: date, end: date, day_count: str) -> int:
    if day_count == "ACT/ACT ICMA":
        return (end - start).days
    if day_count == "30/360 US":
        d1 = min(start.day, 30)
        d2 = 30 if end.day == 31 and d1 == 30 else end.day
        return 360 * (end.year - start.year) + 30 * (end.month - start.month) + (d2 - d1)
    raise AssertionError(f"no oracle for day count {day_count}")


def bond_modified_duration(inputs: dict) -> float:
    """Street YTM from the clean price (w = DSC/E, flow k at k - 1 + w
    periods), then MacaulayDuration / (1 + y/f)."""
    f = inputs["frequency"]
    settlement = date.fromisoformat(inputs["settlement"])
    dates = [date.fromisoformat(inputs["maturity"])]
    while dates[-1] > settlement:
        dates.append(_add_months(dates[-1], -12 // f))
    dates = dates[::-1]
    pcd, ncd = dates[0], dates[1]
    e = _days(pcd, ncd, inputs["day_count"])
    a = _days(pcd, settlement, inputs["day_count"])
    w = (e - a) / e
    coupon = inputs["coupon"] * 100 / f
    flows = [coupon] * (len(dates) - 2) + [100 + coupon]
    dirty = inputs["clean_price"] + coupon * a / e

    def price(y: float) -> float:
        return sum(cf / (1 + y / f) ** (k - 1 + w) for k, cf in enumerate(flows, start=1))

    lo, hi = -0.5, 1.0
    for _ in range(200):
        guess = (lo + hi) / 2
        lo, hi = (guess, hi) if price(guess) > dirty else (lo, guess)
    y = (lo + hi) / 2
    macaulay = sum((k - 1 + w) / f * cf / (1 + y / f) ** (k - 1 + w) for k, cf in enumerate(flows, start=1)) / dirty
    return macaulay / (1 + y / f)


def _actual(case: dict) -> float:
    inputs, measure = case["inputs"], case["measure"]
    if inputs["product"] == "Bond":
        assert measure == "modified_duration", case["id"]
        return bond_modified_duration(inputs)
    if measure == "weighted_average_life":
        return wal(inputs["principal_schedule"], inputs["w"])
    if inputs.get("compounding") != "monthly" or inputs.get("payment_frequency") != 12:
        raise AssertionError(f"{case['id']}: no oracle for this compounding")
    return {"modified_duration": mbs_modified_duration, "convexity": mbs_convexity, "dv01": mbs_dv01}[measure](inputs)


# ---------- tests ----------

def test_fixture_holds_exactly_the_approved_cases():
    ids = [c["id"] for c in CASES]
    assert len(ids) == len(set(ids)) == 20
    assert set(ids) == APPROVED_IDS
    for case in CASES:
        assert "expected" in case and "abs" in case["tolerance"], case["id"]


@pytest.mark.parametrize("case_id", sorted(APPROVED_IDS))
def test_golden_case(case_id):
    case = BY_ID[case_id]
    assert abs(_actual(case) - case["expected"]) <= case["tolerance"]["abs"]


def test_wal_is_price_independent():
    case = BY_ID["mbs-wal-pool-a-price-independent"]
    inputs = case["inputs"]
    # The oracle takes no yield or price.
    assert list(inspect.signature(wal).parameters) == ["principal_schedule", "w"]
    # Reprice the same schedule at the fixture yield and 500bp higher: the
    # price moves, WAL does not.
    cash_flows = BY_ID["mbs-effdur-pool-a-par"]["inputs"]["cash_flows"]
    assert _mbs_price(cash_flows, inputs["w"], inputs["yield"]) == pytest.approx(inputs["price"], abs=1e-6)
    assert _mbs_price(cash_flows, inputs["w"], inputs["yield"] + 0.05) < inputs["price"]
    for y in (inputs["yield"], inputs["yield"] + 0.05):
        price = _mbs_price(cash_flows, inputs["w"], y)
        assert abs(wal(inputs["principal_schedule"], inputs["w"]) - case["expected"]) <= case["tolerance"]["abs"], (y, price)


@pytest.mark.parametrize("case_id", sorted(i for i in APPROVED_IDS if i.startswith(("mbs-effdur-", "mbs-dv01-"))))
def test_mbs_duration_and_dv01_are_positive(case_id):
    # Guardrail 1: positive when price falls as yield rises, as for Bond.
    assert BY_ID[case_id]["expected"] > 0
    assert _actual(BY_ID[case_id]) > 0


def test_mbs_convexity_is_positive():
    for case_id in ("mbs-effconv-pool-a-par", "mbs-effconv-pool-a-negative-yield"):
        assert BY_ID[case_id]["expected"] > 0
        assert _actual(BY_ID[case_id]) > 0


def test_dv01_scales_with_position_face():
    inputs = dict(BY_ID["mbs-dv01-pool-a-par"]["inputs"])
    per_100 = mbs_dv01(inputs)
    inputs["face"] = 1_000_000
    assert mbs_dv01(inputs) == pytest.approx(10_000 * per_100, rel=1e-12)
