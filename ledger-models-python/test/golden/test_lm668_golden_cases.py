"""LM-668 golden cases: MATURITY_PROFIT_LOSS and COUPON_INCOME, with
PROFIT_LOSS and REALIZED_PROFIT_LOSS alongside so the four parts can be
summed. The cases come from test-fixtures/golden/lm-668.json, whose expected
values are typed-in numbers from the item's success metric.

ledger-models ships no calculator for these measures (ledger-service computes
them, LS-306), so the cases are checked against a test-only oracle written
from the formulas in the measure.proto comments. LS-306 runs the same cases
against the real calculator. A failure is escalated, never tuned.
"""
import json
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
GOLDEN = json.loads((REPO_ROOT / "test-fixtures" / "golden" / "lm-668.json").read_text())
SECURITIES = GOLDEN["securities"]
CASES = {c["id"]: c for c in GOLDEN["cases"]}
CENT = Decimal("0.01")
NO_COUPON = {"TBILL", "STRIPS"}
PARTS = ("COUPON_INCOME", "PROFIT_LOSS", "REALIZED_PROFIT_LOSS", "MATURITY_PROFIT_LOSS")

# The success metric's numbers, typed in here so the fixture cannot drift
# from them (QA R2).
METRIC_VALUES = {
    "note-full-period": ({"COUPON_INCOME": "20000"}, None),
    "note-half-held": (
        {"COUPON_INCOME": "20000", "PROFIT_LOSS": "-10000", "REALIZED_PROFIT_LOSS": "0", "MATURITY_PROFIT_LOSS": "0"},
        "10000",
    ),
    "note-half-matures": (
        {"COUPON_INCOME": "10000", "PROFIT_LOSS": "0", "REALIZED_PROFIT_LOSS": "0", "MATURITY_PROFIT_LOSS": "0"},
        "10000",
    ),
    "bill-to-maturity": (
        {"MATURITY_PROFIT_LOSS": "10000", "REALIZED_PROFIT_LOSS": "0", "COUPON_INCOME": "0", "PROFIT_LOSS": "0"},
        "10000",
    ),
}


# ---------- test-only oracle, from the measure.proto formulas ----------

def _d(text: str) -> date:
    return date.fromisoformat(text)


def _cents(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def _accrued(security: dict, settle: date, face: Decimal) -> Decimal:
    """ACT/ACT ICMA accrued interest for `face` settling on `settle`, as
    PROFIT_LOSS's AccruedInterest. 0 for a product that pays no coupon."""
    if security["product_type"] in NO_COUPON:
        return Decimal(0)
    dates = [_d(c) for c in security["coupon_dates"]]
    last = max(c for c in dates if c <= settle)
    following = min(c for c in dates if c > settle)
    per_period = Decimal(security["coupon_rate"]) / security["coupon_frequency"]
    return _cents(per_period * Decimal((settle - last).days) / Decimal((following - last).days) * face)


def _closes(case: dict, index: int) -> list:
    return [c for c in case["closes"] if c["lot"] == index]


def coupon_income(case: dict):
    """(value, warnings). Coupons on dates c with S_i < c <= min(C_i, as_of),
    S_i the lot's settlement date and C_i the close's settlement date, less the accrued paid on lots closed by a sale or
    maturity, plus the accrued received on sales."""
    security = SECURITIES[case["security"]]
    if security["product_type"] in NO_COUPON:
        return Decimal(0), []
    if not case["lots"] or any("open_date" not in lot for lot in case["lots"]):
        return None, ["LOT_INCOMPLETE"]
    as_of = _d(case["as_of"])
    per_period = Decimal(security["coupon_rate"]) / security["coupon_frequency"]
    total = Decimal(0)
    for i, lot in enumerate(case["lots"]):
        closes = _closes(case, i)
        end = min([as_of] + [_d(c["settle_date"]) for c in closes])
        for c in (_d(x) for x in security["coupon_dates"]):
            if _d(lot["settle_date"]) < c <= end:
                closed_before = sum((Decimal(x["face"]) for x in closes if _d(x["settle_date"]) < c), Decimal(0))
                total += _cents((Decimal(lot["face"]) - closed_before) * per_period)
        for close in closes:
            total -= _accrued(security, _d(lot["settle_date"]), Decimal(close["face"]))
            if close["type"] == "SALE":
                total += _accrued(security, _d(close["settle_date"]), Decimal(close["face"]))
    return total, []


def maturity_profit_loss(case: dict):
    """(value, warnings). Σ (100 / 100 − lot_price / 100) × matured face."""
    total = Decimal(0)
    for i, lot in enumerate(case["lots"]):
        for close in _closes(case, i):
            if close["type"] != "MATURATION":
                continue
            if "price" not in lot or "open_date" not in lot:
                return None, ["LOT_INCOMPLETE"]
            total += (Decimal(100) / 100 - Decimal(lot["price"]) / 100) * Decimal(close["face"])
    return _cents(total), []


def realized_profit_loss(case: dict):
    """Clean, sales only: Σ (sale_price − lot_price) / 100 × matched face."""
    total = Decimal(0)
    for i, lot in enumerate(case["lots"]):
        for close in _closes(case, i):
            if close["type"] == "SALE":
                total += (Decimal(close["price"]) - Decimal(lot["price"])) / 100 * Decimal(close["face"])
    return _cents(total), []


def profit_loss(case: dict):
    """Full market value − full cost over the open face (TRANSACTION view); 0
    for a fully closed position."""
    security = SECURITIES[case["security"]]
    as_of = _d(case["as_of"])
    market = cost = Decimal(0)
    for i, lot in enumerate(case["lots"]):
        open_face = Decimal(lot["face"]) - sum((Decimal(c["face"]) for c in _closes(case, i)), Decimal(0))
        if open_face == 0:
            continue
        market += _cents(Decimal(case["clean_price"]) / 100 * open_face) + _accrued(security, as_of, open_face)
        cost += _cents(Decimal(lot["price"]) / 100 * open_face) + _accrued(security, _d(lot["settle_date"]), open_face)
    return market - cost, []


ORACLE = {
    "COUPON_INCOME": coupon_income,
    "MATURITY_PROFIT_LOSS": maturity_profit_loss,
    "REALIZED_PROFIT_LOSS": realized_profit_loss,
    "PROFIT_LOSS": profit_loss,
}


# ---------- the cases ----------

def test_fixture_values_are_the_metric_literals():
    # QA R2: every expected value is a typed-in number, equal to the test's
    # constants; nothing computes or rewrites them.
    assert set(CASES) == set(METRIC_VALUES)
    for case_id, (expected, total) in METRIC_VALUES.items():
        assert CASES[case_id]["expected"] == expected, case_id
        assert CASES[case_id].get("expected_sum") == total, case_id


@pytest.mark.parametrize(
    "case_id, measure",
    [(case_id, measure) for case_id, case in CASES.items() for measure in case["expected"]],
)
def test_each_part_matches(case_id, measure):
    value, warnings = ORACLE[measure](CASES[case_id])
    assert value == Decimal(CASES[case_id]["expected"][measure]), (case_id, measure)
    assert warnings == []


def test_note_full_period_coupon_income():
    # Metric 2: 1,000,000 × 4% / 2 = 20,000.
    assert coupon_income(CASES["note-full-period"]) == (Decimal(20000), [])


def test_half_period_lot_pays_10000_accrued():
    case = CASES["note-half-held"]
    lot = case["lots"][0]
    assert _accrued(SECURITIES[case["security"]], _d(lot["settle_date"]), Decimal(lot["face"])) == Decimal(
        lot["accrued_paid"]) == Decimal(10000)


@pytest.mark.parametrize("case_id", ["note-half-held", "note-half-matures", "bill-to-maturity"])
def test_four_parts_add_up(case_id):
    # QA R1: each part is asserted on its own (above), then the sum.
    case = CASES[case_id]
    total = sum(ORACLE[part](case)[0] for part in PARTS)
    assert total == Decimal(case["expected_sum"]) == Decimal(10000)


def test_held_lot_keeps_coupons_out_of_profit_loss():
    # Guardrail: coupons stay out of PROFIT_LOSS. Held on the coupon date,
    # PROFIT_LOSS is −10,000 (the accrued paid), not +10,000.
    assert profit_loss(CASES["note-half-held"]) == (Decimal(-10000), [])


def test_matured_lot_moves_the_accrued_into_coupon_income():
    assert coupon_income(CASES["note-half-matures"]) == (Decimal(10000), [])
    assert maturity_profit_loss(CASES["note-half-matures"]) == (Decimal(0), [])


def test_bill_to_maturity():
    # Metric 3, QA R3: maturity P&L +10,000; REALIZED_PROFIT_LOSS 0 (no
    # sale, so the maturity amount does not leak into it); COUPON_INCOME a
    # set 0 with no warning.
    case = CASES["bill-to-maturity"]
    assert maturity_profit_loss(case) == (Decimal(10000), [])
    assert realized_profit_loss(case) == (Decimal(0), [])
    value, warnings = coupon_income(case)
    assert value is not None and value == Decimal(0)
    assert warnings == []
