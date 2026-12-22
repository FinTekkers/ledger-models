"""LM-667 golden cases: a bill discount rate priced as
100 × (1 − d × days / 360), rounded to 4 dp. The cases come from
test-fixtures/golden/lm-667.json, never from the code under test. The helper
is imported from the path its caller uses. A failure is escalated, never tuned.
"""
import json
from decimal import Decimal
from pathlib import Path

import pytest

from fintekkers.wrappers.models.security.bill_rate import bill_price_from_discount_rate

REPO_ROOT = Path(__file__).resolve().parents[3]
CASES = json.loads((REPO_ROOT / "test-fixtures" / "golden" / "lm-667.json").read_text())["rate_cases"]
FOUR_DP = Decimal("0.0001")


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_rate_case(case):
    price = bill_price_from_discount_rate(Decimal(case["discount_rate"]), case["days"])
    assert isinstance(price, Decimal)
    assert price.quantize(FOUR_DP) == Decimal(case["expected"])


def test_cases_are_the_metric_values():
    assert [(c["discount_rate"], c["days"], c["expected"]) for c in CASES] == [
        ("0.05", 182, "97.4722"),
        ("0.05", 28, "99.6111"),
        ("0.05", 364, "94.9444"),
    ]


def test_docstring_states_the_formula():
    assert "100 × (1 − d × days / 360)" in bill_price_from_discount_rate.__doc__


def test_negative_days_is_a_value_error():
    with pytest.raises(ValueError):
        bill_price_from_discount_rate(Decimal("0.05"), -1)


def test_float_rate_is_a_type_error():
    with pytest.raises(TypeError):
        bill_price_from_discount_rate(0.05, 182)


@pytest.mark.parametrize("rate, expected", [("0.05", "97.4722"), (0, "100.0000")], ids=["str", "int"])
def test_str_and_int_rates_return_a_decimal(rate, expected):
    price = bill_price_from_discount_rate(rate, 182)
    assert isinstance(price, Decimal)
    assert price.quantize(FOUR_DP) == Decimal(expected)
