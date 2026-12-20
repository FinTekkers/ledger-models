"""LM-579: the Treasury final-period rule under STREET.

STREET on a TREASURY_NOTE or TREASURY_BOND with a fixed coupon and one cash
flow left means dirty = (100 + C/f) / (1 + (y/f) x DSR/E), E the actual days in
the coupon period. CORP_BOND and AGENCY keep MSRB Rule G-33 on actual days /
360; every other type stays COMPOUNDED. The BondInput.yield_convention and
YieldConventionProto.STREET comments and docs/adr/yield_convention.md state
it, and the test-only spec oracle (golden/lm571_spec_oracle) mirrors it.

Comments are found by the name they document, never by line number.
"""
import re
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
from fintekkers.requests.valuation.product_inputs_pb2 import YieldConventionProto
from fintekkers.wrappers.models.util.decimal import encode_decimal
from golden import lm571_spec_oracle

REPO_ROOT = Path(__file__).resolve().parents[3]
PRODUCT_INPUTS = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "requests" / "valuation" / "product_inputs.proto"
ADR = REPO_ROOT / "docs" / "adr" / "yield_convention.md"

STREET = YieldConventionProto.STREET
COMPOUNDED = YieldConventionProto.COMPOUNDED
TREASURY_TYPES = {ProductTypeProto.TREASURY_NOTE, ProductTypeProto.TREASURY_BOND}
G33_TYPES = {ProductTypeProto.CORP_BOND, ProductTypeProto.AGENCY}
FORMULA = "dirty = (100 + C/f) / (1 + (y/f) × DSR/E)"


def _block(path: Path, declaration: str) -> str:
    """The `//` comment lines directly above the line that declares
    `declaration` (`name =`), plus that line."""
    lines = path.read_text().splitlines()
    pattern = re.compile(rf"(^|\s){re.escape(declaration)}\s*=")
    matches = [i for i, line in enumerate(lines) if pattern.search(line.split("//")[0])]
    assert len(matches) == 1, f"{declaration} in {path.name}: {matches}"
    end = start = matches[0]
    while start > 0 and lines[start - 1].strip().startswith("//"):
        start -= 1
    return "\n".join(lines[start:end + 1])


def _prose(text: str) -> str:
    """Comment markers and Markdown backticks dropped, whitespace collapsed."""
    return " ".join(text.replace("//", " ").replace("`", "").split())


def _treasury_gaps(text: str) -> list:
    """Every Treasury-rule element the text is missing; empty when it has
    them all."""
    prose = _prose(text)
    required = {
        "formula": FORMULA in prose,
        "E basis": "E is the actual days in the coupon period" in prose
                   or "E = actual days in the coupon period" in prose,
        "DSR": "the actual days from the effective settlement date" in prose,
        "STREET selects it": "STREET" in prose,
        "TREASURY_NOTE and TREASURY_BOND": "TREASURY_NOTE and TREASURY_BOND" in prose,
        "LM-522 phrases kept": all(p in prose for p in (
            "Other bond types ignore it", "G-33(b)(ii)(B)(2)", "actual days / 360")),
        "old Treasury sentence gone": "no Treasury final-period rule is defined here" not in prose,
    }
    return [name for name, ok in required.items() if not ok]


def _security(product_type=ProductTypeProto.TREASURY_NOTE, coupon_type=CouponTypeProto.FIXED,
              day_count=DayCountConventionProto.ACT_ACT_ICMA) -> SecurityProto:
    """9.25% semi-annual, maturing 2030-06-01: the approved golden bond."""
    return SecurityProto(
        uuid=UUIDProto(raw_uuid=UUID(int=579).bytes),
        product_type=product_type,
        bond_details=BondDetailsProto(
            coupon_rate=encode_decimal(Decimal("9.25")),
            coupon_type=coupon_type,
            coupon_frequency=CouponFrequencyProto.SEMIANNUALLY,
            face_value=encode_decimal(Decimal("100")),
            maturity_date=LocalDateProto(year=2030, month=6, day=1),
            day_count=day_count,
        ),
    )


FINAL_PERIOD = date(2030, 3, 1)  # E = 182 actual days, DSR = 92


# --- The comments and ADR state the rule (metric line 1) ---------------------------

def test_bond_input_comment_states_the_treasury_rule():
    comment = _block(PRODUCT_INPUTS, "yield_convention")
    assert _treasury_gaps(comment) == []
    prose = _prose(comment)
    assert "y = ((100 + C/f) / dirty − 1) × f × E / DSR" in prose
    assert "a coupon that is not fixed (e.g. a FLOAT TREASURY_NOTE)" in prose


def test_adr_records_the_decision():
    adr = ADR.read_text()
    assert _treasury_gaps(adr) == []
    assert "Amended by LM-579 (owner ruling, 18 Dec 2026)" in adr
    assert "A new enum value for the Treasury rule (LM-579)" in adr
    assert "A separate `final_period_form` field on `BondInput` (LM-579)" in adr


def test_street_value_names_both_bases():
    street = _prose(_block(PRODUCT_INPUTS, "STREET"))
    assert "For CORP_BOND and AGENCY: MSRB Rule G-33(b)(ii)(B)(2), actual days over 360" in street
    assert "For TREASURY_NOTE and TREASURY_BOND (LM-579)" in street
    assert FORMULA in street
    assert "E the actual days in the coupon period" in street


def test_treasury_check_fails_without_the_formula():
    comment = _block(PRODUCT_INPUTS, "yield_convention")
    without = "\n".join(line for line in comment.splitlines() if "dirty = (100 + C/f)" not in line)
    assert "formula" in _treasury_gaps(without)
    assert "old Treasury sentence gone" in _treasury_gaps(
        comment + "\n// (no Treasury final-period rule is defined here)")


# --- E basis: actual days, on every day count (metric line 1) ----------------------

def test_thirty_360_treasury_divides_by_actual_days():
    bond = lm571_spec_oracle.Bond(_security(day_count=DayCountConventionProto.THIRTY_360_US), FINAL_PERIOD)
    assert (bond.n, bond.e, bond.e_actual, bond.days_to_maturity) == (1, 180, 182, 92)
    y = 0.05
    assert bond.dirty_from_yield(y, STREET) == pytest.approx(104.625 / (1 + 0.025 * 92 / 182), abs=1e-12)
    assert bond.dirty_from_yield(y, STREET) != pytest.approx(104.625 / (1 + 0.025 * 92 / 180), abs=1e-6)


# --- Guardrails: no other type or coupon changes ----------------------------------

@pytest.mark.parametrize("product_type", ProductTypeProto.values(), ids=ProductTypeProto.keys())
def test_only_treasury_notes_and_bonds_take_the_treasury_rule(product_type):
    bond = lm571_spec_oracle.Bond(_security(product_type=product_type), FINAL_PERIOD)
    assert bond.n == 1
    assert bond.treasury_simple_applies(STREET) == (product_type in TREASURY_TYPES)
    assert bond.street_applies(STREET) == (product_type in G33_TYPES)
    assert not bond.treasury_simple_applies(COMPOUNDED) and not bond.street_applies(COMPOUNDED)
    if product_type not in TREASURY_TYPES | G33_TYPES:
        assert bond.dirty_from_yield(0.05, STREET) == bond.dirty_from_yield(0.05, COMPOUNDED)


def test_float_treasury_note_stays_compounded():
    bond = lm571_spec_oracle.Bond(_security(coupon_type=CouponTypeProto.FLOAT), FINAL_PERIOD)
    assert bond.n == 1
    assert not bond.treasury_simple_applies(STREET)
    assert bond.dirty_from_yield(0.05, STREET) == bond.dirty_from_yield(0.05, COMPOUNDED)


@pytest.mark.parametrize("product_type", sorted(G33_TYPES))
def test_corp_agency_basis_unchanged(product_type):
    """The LM-522 example on the G-33 branch: final coupon 1.675, dirty price
    100.75922, 70 days to maturity gives 4.674% on actual days / 360."""
    security = _security(product_type=product_type)
    security.bond_details.coupon_rate.CopyFrom(encode_decimal(Decimal("3.35")))
    settlement = date(2030, 3, 23)  # 70 days before 2030-06-01
    bond = lm571_spec_oracle.Bond(security, settlement)
    assert (bond.n, bond.days_to_maturity) == (1, 70)
    y = bond.yield_from_clean(100.75922 - bond.accrued, STREET)
    assert round(y * 100, 3) == 4.674
