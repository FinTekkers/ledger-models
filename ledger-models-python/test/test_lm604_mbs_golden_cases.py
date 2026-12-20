"""LM-604: the 4 approved golden cases for the measures the mbs input type
keeps, MARKET_VALUE and YIELD_TO_MATURITY.

The oracle is test code only: a street-convention price/yield pair (the
first discount exponent is the fraction of the coupon period left at
settlement, compounded at the coupon frequency, no date adjusted). No
ledger-models code or engine runs; this proves the approved numbers hold, not
that the MBS engine computes them (valuation-service tests that). Inputs,
expected values, tolerances and units come only from
ledger-models-protos/fixtures/mbs_measures_golden_cases.json.
"""
import json
from datetime import date
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
FIXTURE = json.loads((REPO_ROOT / "ledger-models-protos" / "fixtures" / "mbs_measures_golden_cases.json").read_text())
CASES = FIXTURE["cases"]
APPROVED_IDS = {"mv-ct925-2030-actact", "mv-ct925-2030-30360", "ytm-ct925-2030-actact", "ytm-ct925-2030-30360"}
UNITS = {"YIELD_TO_MATURITY": "percent", "MARKET_VALUE": "per 100 face"}


def _add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    return date(d.year + month // 12, month % 12 + 1, d.day)


def _coupon_dates(inputs: dict) -> list:
    """Coupon dates from maturity back to the last one on or before settlement."""
    step = 12 // inputs["frequency"]
    settlement = date.fromisoformat(inputs["settlement"])
    dates = [date.fromisoformat(inputs["maturity"])]
    while dates[-1] > settlement:
        dates.append(_add_months(dates[-1], -step))
    return dates[::-1]


def _days(start: date, end: date, day_count: str) -> int:
    if day_count == "ACT/ACT ICMA":
        return (end - start).days
    if day_count == "30/360 US":
        d1 = min(start.day, 30)
        d2 = 30 if end.day == 31 and d1 == 30 else end.day
        return 360 * (end.year - start.year) + 30 * (end.month - start.month) + (d2 - d1)
    raise AssertionError(f"no oracle for day count {day_count}")


def _schedule(inputs: dict):
    """(coupon per 100 face, accrued fraction of the period, remaining coupon count)."""
    dates = _coupon_dates(inputs)
    settlement = date.fromisoformat(inputs["settlement"])
    accrued = _days(dates[0], settlement, inputs["day_count"]) / _days(dates[0], dates[1], inputs["day_count"])
    coupon = inputs["coupon_rate"] * inputs["face"] / inputs["frequency"]
    return coupon, accrued, len(dates) - 1


def _dirty(inputs: dict, yield_pct: float) -> float:
    coupon, accrued, n = _schedule(inputs)
    v = 1 / (1 + yield_pct / 100 / inputs["frequency"])
    w = 1 - accrued
    return sum(coupon * v ** (k + w) for k in range(n)) + inputs["redemption"] * v ** (n - 1 + w)


def _yield_pct(inputs: dict) -> float:
    coupon, accrued, _ = _schedule(inputs)
    target = inputs["clean_price"] + coupon * accrued
    lo, hi = 0.0, 100.0
    for _ in range(200):
        guess = (lo + hi) / 2
        if _dirty(inputs, guess) > target:
            lo = guess
        else:
            hi = guess
    return (lo + hi) / 2


def test_fixture_holds_exactly_the_approved_cases():
    ids = [case["id"] for case in CASES]
    assert len(ids) == len(set(ids))
    assert set(ids) == APPROVED_IDS


@pytest.mark.parametrize("case", CASES, ids=[case["id"] for case in CASES])
def test_golden_case(case):
    assert case["unit"] == UNITS[case["measure"]]
    tolerance = case["tolerance"]["abs"]
    if case["measure"] == "YIELD_TO_MATURITY":
        # Percent in the fixture; the catalog's YIELD_TO_MATURITY is a decimal, 0-1 scale.
        assert 0 < case["expected"] / 100 < 1
        actual = _yield_pct(case["inputs"])
    else:
        assert case["inputs"]["basis"] == "dirty price per 100 face"
        actual = _dirty(case["inputs"], case["inputs"]["yield_pct"])
    assert abs(actual - case["expected"]) <= tolerance, (actual, case["expected"])
