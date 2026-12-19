"""LM-589 metrics 3 and 4: principal_paydown_amount against the shared golden
cases. Parity with Java PrincipalPaydownTest, JS principal_paydown.test.ts and
Rust principal_paydown_test.rs.

Cases live in ledger-models-protos/fixtures/principal_paydown_golden_cases.json;
expected values come from that file only, never from the code under test.
"""
import json
from decimal import Decimal
from pathlib import Path
from typing import Optional

import pytest

from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.principal_paydown import principal_paydown_amount


def _fixture() -> dict:
    for parent in Path(__file__).resolve().parents:
        path = parent / "ledger-models-protos" / "fixtures" / "principal_paydown_golden_cases.json"
        if path.exists():
            with path.open(encoding="utf-8") as f:
                return json.load(f)
    raise FileNotFoundError("principal_paydown_golden_cases.json not found above this test")


FIXTURE = _fixture()


def _decimal(case: dict, key: str) -> Optional[Decimal]:
    value = case[key]
    return None if value is None else Decimal(value)


def _inputs(case: dict):
    return _decimal(case, "current_face"), _decimal(case, "old_factor"), _decimal(case, "new_factor")


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda c: c["id"])
def test_amount_matches_the_golden_case(case):
    amount = principal_paydown_amount(*_inputs(case))

    assert amount == Decimal(case["amount"])
    assert str(amount) == case["amount"]


@pytest.mark.parametrize("case", FIXTURE["error_cases"], ids=lambda c: c["id"])
def test_bad_input_raises_typed_error_naming_the_field(case):
    with pytest.raises(ModelValidationError) as e:
        principal_paydown_amount(*_inputs(case))

    assert e.value.field == case["field"]
    assert len(e.value.violations) == 1
    assert isinstance(e.value, ValueError)
