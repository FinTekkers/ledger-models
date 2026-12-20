"""LM-579 golden cases: a Treasury in its final coupon period, against the contract.

STREET on a TREASURY_NOTE or TREASURY_BOND with a fixed coupon and one cash
flow left prices with simple interest over the rest of the period:
dirty = (100 + C/f) / (1 + (y/f) x DSR/E), E the actual days in the coupon
period (BondInput.yield_convention). ledger-models carries the convention; the
valuation service does the maths (VS-177, VS-217). So each approved case is
evaluated through the test-only spec oracle (lm571_spec_oracle), which mirrors
the proto comments, never through code under test. Expected values and
tolerances come from test-fixtures/golden/lm-579.json, copied verbatim from
the approved list.

final_period_form is the form a case asks for, not a proto field:
yield_convention carries it. No case is skipped, marked xfail or given its own
tolerance. A case that fails is escalated to the owner, never tuned.
"""
import json
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest

from fintekkers.models.security.coupon_frequency_pb2 import CouponFrequencyProto
from fintekkers.models.security.coupon_type_pb2 import CouponTypeProto
from fintekkers.models.security.day_count_convention_pb2 import DayCountConventionProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import BondDetailsProto, SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.valuation.product_inputs_pb2 import BondInput, ProductInput, YieldConventionProto
from fintekkers.wrappers.models.security.product_inputs import check_product_input
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal
from golden import lm571_spec_oracle

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE = json.loads((REPO_ROOT / "test-fixtures" / "golden" / "lm-579.json").read_text())
CASES = FIXTURE["cases"]
BY_ID = {c["id"]: c for c in CASES}

# The approved list, by id and in order. Changing it needs an owner ruling.
APPROVED_IDS = [
    "final-period-simple-interest-clean",
    "final-period-simple-dirty",
    "final-period-simple-accrued",
    "final-period-simple-yield-from-clean",
    "final-period-compounded-default-clean",
    "final-period-simple-after-coupon-clean",
    "final-period-simple-day-before-maturity",
    "final-period-simple-e184-clean",
    "final-period-simple-e184-yield",
    "final-period-simple-leap-feb-clean",
    "final-period-simple-negative-yield",
    "two-periods-left-stays-compounded-clean",
]
# The cases a compounding-only contract (before LM-579) gets wrong: every
# price or yield of a final-period Treasury under STREET. Accrued interest does
# not depend on the yield, so final-period-simple-accrued is not one of them.
MOVED_BY_LM579 = [
    "final-period-simple-interest-clean",
    "final-period-simple-dirty",
    "final-period-simple-yield-from-clean",
    "final-period-simple-after-coupon-clean",
    "final-period-simple-day-before-maturity",
    "final-period-simple-e184-clean",
    "final-period-simple-e184-yield",
    "final-period-simple-leap-feb-clean",
    "final-period-simple-negative-yield",
]
_FREQUENCY = {1: CouponFrequencyProto.ANNUALLY, 2: CouponFrequencyProto.SEMIANNUALLY,
              4: CouponFrequencyProto.QUARTERLY, 12: CouponFrequencyProto.MONTHLY}
_FORM = {"simple_interest": YieldConventionProto.STREET, "compounded": YieldConventionProto.COMPOUNDED}


def _date(iso: str) -> LocalDateProto:
    d = date.fromisoformat(iso)
    return LocalDateProto(year=d.year, month=d.month, day=d.day)


def _dec(value) -> object:
    # str keeps the fixture's digits: 0.0925 stays "0.0925".
    return encode_decimal(Decimal(str(value)))


def _bond_input(inputs: dict, convention=None) -> BondInput:
    # issue_date is not in the approved inputs and is left unset.
    security = SecurityProto(
        uuid=UUIDProto(raw_uuid=UUID(int=579).bytes),
        product_type=ProductTypeProto.Value(inputs["security_type"]),
        issuer_name="LM-579 golden case",
        bond_details=BondDetailsProto(
            # coupon_rate is in percent on the security (9.25 = 9.25%).
            coupon_rate=_dec(Decimal(str(inputs["coupon_rate"])) * 100),
            coupon_type=CouponTypeProto.FIXED,
            coupon_frequency=_FREQUENCY[inputs["coupon_frequency"]],
            face_value=_dec(inputs["redemption"]),
            maturity_date=_date(inputs["maturity_date"]),
            day_count=DayCountConventionProto.Value(inputs["day_count"]),
        ),
    )
    if convention is None:
        convention = YieldConventionProto.Value(inputs["yield_convention"])
    bond = BondInput(security=security, yield_convention=convention)
    if "yield" in inputs:
        bond.yield_to_maturity.CopyFrom(_dec(inputs["yield"]))
    if "clean_price" in inputs:
        bond.clean_price.CopyFrom(_dec(inputs["clean_price"]))
    return bond


def _evaluate(case: dict, convention=None) -> float:
    inputs = case["inputs"]
    bond = _bond_input(inputs, convention)
    if case["measure"] == "accrued_interest":
        return lm571_spec_oracle.Bond(bond.security, _settlement(case)).accrued
    return lm571_spec_oracle.evaluate(bond, _settlement(case), case["measure"].upper())


def _settlement(case: dict) -> date:
    return date.fromisoformat(case["inputs"]["settlement_date"])


def test_fixture_is_the_approved_list():
    assert [c["id"] for c in CASES] == APPROVED_IDS
    for case in CASES:
        assert set(case["tolerance"]) == {"abs"} and case["tolerance"]["abs"] > 0


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_final_period_form_is_what_the_convention_selects(case):
    """The case's final_period_form is the form it asks for: simple_interest
    exactly when it sends STREET. The oracle takes the simple-interest branch
    only when that is asked for and the Treasury has one cash flow left; the
    two-periods-left case asks for it and stays compounded."""
    inputs = case["inputs"]
    convention = YieldConventionProto.Value(inputs["yield_convention"])
    assert _FORM[inputs["final_period_form"]] == convention
    bond = lm571_spec_oracle.Bond(_bond_input(inputs).security, _settlement(case))
    asked = inputs["final_period_form"] == "simple_interest"
    assert bond.treasury_simple_applies(convention) == (asked and bond.n == 1)
    assert bond.n == (2 if case["id"] == "two-periods-left-stays-compounded-clean" else 1)


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_golden_case(case):
    bond = _bond_input(case["inputs"])
    # A price or a yield, never both: every case is a valid request. Only the
    # accrued case sends neither; ACCRUED_INTEREST does not depend on price.
    assert not (bond.HasField("yield_to_maturity") and bond.HasField("clean_price"))
    if case["measure"] != "accrued_interest":
        assert bond.HasField("yield_to_maturity") != bond.HasField("clean_price")
    check_product_input(ProductInput(bond=bond))
    got = _evaluate(case)
    assert abs(got - case["expected"]) <= case["tolerance"]["abs"], (
        f"{case['id']}: {case['measure']} = {got:.10f} under the proto spec, "
        f"expected {case['expected']} within {case['tolerance']['abs']}. Escalate to the owner; never tune.")


def test_reverse_case_is_the_metric():
    """Metric: clean 101.0322284 under STREET returns 5% within 0.0001
    percentage points (1e-06 as a decimal yield). A wider fixture tolerance
    fails here, never silently."""
    case = BY_ID["final-period-simple-yield-from-clean"]
    inputs = case["inputs"]
    assert case["measure"] == "yield_to_maturity"
    assert inputs["clean_price"] == 101.0322284 and "yield" not in inputs
    assert inputs["yield_convention"] == "STREET"
    assert case["expected"] == 0.05
    assert case["tolerance"]["abs"] <= 1e-06


def test_compounded_control_is_the_metric():
    case = BY_ID["final-period-compounded-default-clean"]
    assert case["inputs"]["yield_convention"] == "COMPOUNDED"
    assert (case["measure"], case["expected"], case["tolerance"]["abs"]) == ("clean_price", 101.0401014, 1e-05)
    # Unset reads COMPOUNDED: the default prices the same as the control.
    default = _bond_input(case["inputs"], YieldConventionProto.COMPOUNDED)
    default.ClearField("yield_convention")
    got = lm571_spec_oracle.evaluate(default, _settlement(case), "CLEAN_PRICE")
    assert abs(got - case["expected"]) <= case["tolerance"]["abs"]


@pytest.mark.parametrize("case_id", ["final-period-simple-yield-from-clean", "final-period-simple-e184-yield"])
def test_reverse_matches_the_closed_form(case_id):
    """The bisection agrees with the reverse form the comment publishes:
    y = ((100 + C/f) / dirty - 1) x f x E / DSR."""
    case = BY_ID[case_id]
    bond_input = _bond_input(case["inputs"])
    bond = lm571_spec_oracle.Bond(bond_input.security, _settlement(case))
    dirty = float(decode_decimal(bond_input.clean_price)) + bond.accrued
    closed = ((100 + bond.coupon) / dirty - 1) * bond.f * bond.e_actual / bond.days_to_maturity
    assert abs(_evaluate(case) - closed) <= 1e-12


def test_only_the_final_period_cases_move():
    """Fail-first: under a compounding-only contract (what STREET on a
    Treasury meant before LM-579) exactly MOVED_BY_LM579 miss their expected
    values; the accrued case, the COMPOUNDED control and the two-periods-left
    case pass both before and after."""
    missed = [c["id"] for c in CASES
              if abs(_evaluate(c, YieldConventionProto.COMPOUNDED) - c["expected"]) > c["tolerance"]["abs"]]
    assert missed == MOVED_BY_LM579
