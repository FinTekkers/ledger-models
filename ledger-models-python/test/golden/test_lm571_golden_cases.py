"""LM-571 golden cases: a bond priced from a yield, against the contract.

ledger-models carries the yield; the valuation service solves the price
(VS-217). So each approved case is evaluated through the test-only spec
oracle (lm571_spec_oracle), which mirrors the proto comments, never through
code under test. Expected values and tolerances come from
test-fixtures/golden/lm-571.json, copied verbatim from the approved list.

Each case is built as a client would send it: a TREASURY_NOTE BondInput with
yield_to_maturity set (clean_price for the price-only case) and
yield_convention as the case gives it, and it must pass check_product_input
first. No case is skipped, marked xfail or given its own tolerance. A case
that fails is escalated to the owner, never tuned.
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
from fintekkers.wrappers.models.util.decimal import encode_decimal
from golden import lm571_spec_oracle

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE = json.loads((REPO_ROOT / "test-fixtures" / "golden" / "lm-571.json").read_text())
CASES = FIXTURE["cases"]

# The approved list, by id (R7). Changing it needs an owner ruling.
# final-period-simple-interest-clean was removed by owner ruling (18 Dec): it
# expects a Treasury final-period simple-interest rule this contract does not
# define. It moves to LM-579 (#579), which adds that rule.
APPROVED_IDS = [
    "we-icma-clean-from-yield",
    "we-icma-dirty-from-yield",
    "we-icma-accrued-from-yield",
    "we-icma-modified-duration-from-yield",
    "we-icma-macaulay-duration-from-yield",
    "we-30360-clean-from-yield",
    "we-30360-accrued-from-yield",
    "we-30360-modified-duration-from-yield",
    "price-only-ytm-unchanged",
    "par-yield-on-coupon-date",
    "par-yield-mid-period-icma",
    "par-yield-mid-period-30360",
    "par-yield-day-before-coupon",
    "zero-yield-clean",
    "zero-yield-modified-duration",
    "zero-yield-convexity",
    "zero-yield-dv01",
    "negative-yield-clean",
    "eom-leap-feb29-30360-clean",
    "eom-leap-feb29-icma-clean",
    "eom-feb28-30360-clean",
]
_FREQUENCY = {1: CouponFrequencyProto.ANNUALLY, 2: CouponFrequencyProto.SEMIANNUALLY,
              4: CouponFrequencyProto.QUARTERLY, 12: CouponFrequencyProto.MONTHLY}
_CONVENTION = {"compounded": YieldConventionProto.COMPOUNDED, "street": YieldConventionProto.STREET}


def _date(iso: str) -> LocalDateProto:
    d = date.fromisoformat(iso)
    return LocalDateProto(year=d.year, month=d.month, day=d.day)


def _dec(value) -> object:
    # str keeps the fixture's digits: 0.152529 stays "0.152529".
    return encode_decimal(Decimal(str(value)))


def _bond_input(inputs: dict) -> BondInput:
    security = SecurityProto(
        uuid=UUIDProto(raw_uuid=UUID(int=571).bytes),
        product_type=ProductTypeProto.TREASURY_NOTE,
        issuer_name="LM-571 golden case",
        bond_details=BondDetailsProto(
            # coupon_rate is in percent on the security (9.25 = 9.25%).
            coupon_rate=_dec(Decimal(str(inputs["coupon_rate"])) * 100),
            coupon_type=CouponTypeProto.FIXED,
            coupon_frequency=_FREQUENCY[inputs["frequency"]],
            face_value=_dec(inputs["face"]),
            issue_date=_date(inputs["issue_date"]),
            maturity_date=_date(inputs["maturity_date"]),
            day_count=DayCountConventionProto.Value(inputs["day_count"]),
        ),
    )
    bond = BondInput(security=security, yield_convention=_CONVENTION[inputs["yield_convention"]])
    if "yield" in inputs:
        bond.yield_to_maturity.CopyFrom(_dec(inputs["yield"]))
    if "clean_price" in inputs:
        bond.clean_price.CopyFrom(_dec(inputs["clean_price"]))
    return bond


def test_fixture_is_the_approved_list():
    assert [c["id"] for c in CASES] == APPROVED_IDS
    for case in CASES:
        assert case["inputs"]["product"] == "BondInput"
        assert set(case["tolerance"]) == {"abs"} and case["tolerance"]["abs"] > 0


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_golden_case(case):
    inputs = case["inputs"]
    bond = _bond_input(inputs)
    # A price or a yield, never both: every case is a valid request.
    assert bond.HasField("yield_to_maturity") != bond.HasField("clean_price")
    check_product_input(ProductInput(bond=bond))
    got = lm571_spec_oracle.evaluate(bond, date.fromisoformat(inputs["settlement_date"]), case["measure"])
    assert abs(got - case["expected"]) <= case["tolerance"]["abs"], (
        f"{case['id']}: {case['measure']} = {got:.10f} under the proto spec, "
        f"expected {case['expected']} within {case['tolerance']['abs']}. Escalate to the owner; never tune.")
