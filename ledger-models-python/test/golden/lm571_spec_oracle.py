"""LM-571 spec oracle: the fixed-coupon bond formulas exactly as the proto
comments state them. Test-only; never exported from the package.

The proto comments are the spec, and this module only mirrors them: if the
oracle and the valuation service disagree, the proto text decides. It reads
the bond's terms from a SecurityProto and its price or yield from a BondInput,
so the golden cases go through the same messages a client sends.

What it mirrors:
- Coupon schedule: BondDetailsProto (security.proto, LM-569). Coupon date k is
  maturity_date minus k regular periods of 12 / coupon_frequency months, each
  computed from maturity_date, on the month's last day when maturity_date is
  a month end.
- Day counts: DayCountConventionProto. ACT_ACT_ICMA counts actual days within
  the regular period; THIRTY_360_US is the ISDA 2006 4.16(f) bond basis (D1 31
  -> 30; D2 31 -> 30 when D1 >= 30; no February adjustment), with 360 / f
  days in a period.
- ACCRUED_INTEREST per 100 face: coupon_rate / f x days since the last coupon
  / days in the period. It does not depend on price.
- YIELD_TO_MATURITY (COMPOUNDED, the Street/SIFMA stub convention):
  dirty = sum CF_k / (1 + y/f)^(k-1+w), w = DSC/E. On 30/360, DSC = E minus
  the 30/360 days accrued.
- DIRTY_PRICE = clean + accrued; CLEAN_PRICE solved from a yield = dirty -
  accrued (BondInput.yield_to_maturity, LM-571).
- MACAULAY_DURATION, MODIFIED_DURATION, CONVEXITY and DV01 as measure.proto
  states them; DV01 on the case's face.
- yield_convention STREET (BondInput.yield_convention), on a bond with one
  cash flow left: MSRB Rule G-33 on actual days / 360 for CORP_BOND and
  AGENCY; for a fixed-coupon TREASURY_NOTE or TREASURY_BOND, the Treasury
  final-period rule (LM-579), dirty = (100 + C/f) / (1 + (y/f) x DSR/E) with
  E the actual days in the coupon period, whatever the day count. Every other
  bond stays COMPOUNDED.
"""
import calendar
from datetime import date
from typing import Dict, List

from fintekkers.models.security.coupon_frequency_pb2 import CouponFrequencyProto
from fintekkers.models.security.coupon_type_pb2 import CouponTypeProto
from fintekkers.models.security.day_count_convention_pb2 import DayCountConventionProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.requests.valuation.product_inputs_pb2 import BondInput, YieldConventionProto
from fintekkers.wrappers.models.util.decimal import decode_decimal

_PER_YEAR = {
    CouponFrequencyProto.ANNUALLY: 1,
    CouponFrequencyProto.SEMIANNUALLY: 2,
    CouponFrequencyProto.QUARTERLY: 4,
    CouponFrequencyProto.MONTHLY: 12,
}
_STREET_TYPES = (ProductTypeProto.CORP_BOND, ProductTypeProto.AGENCY)
_TREASURY_SIMPLE_TYPES = (ProductTypeProto.TREASURY_NOTE, ProductTypeProto.TREASURY_BOND)


def _date(proto) -> date:
    return date(proto.year, proto.month, proto.day)


def _coupon_date(maturity: date, k: int, months: int) -> date:
    total = maturity.year * 12 + maturity.month - 1 - k * months
    year, month = divmod(total, 12)
    last = calendar.monthrange(year, month + 1)[1]
    month_end = maturity.day == calendar.monthrange(maturity.year, maturity.month)[1]
    return date(year, month + 1, last if month_end else min(maturity.day, last))


def _days_30_360_us(start: date, end: date) -> int:
    d1, d2 = start.day, end.day
    if d1 == 31:
        d1 = 30
    if d2 == 31 and d1 >= 30:
        d2 = 30
    return 360 * (end.year - start.year) + 30 * (end.month - start.month) + (d2 - d1)


class Bond:
    """One fixed-coupon bond at one settlement date, per 100 face."""

    def __init__(self, security: SecurityProto, settlement: date):
        details = security.bond_details
        self.product_type = security.product_type
        self.coupon_type = details.coupon_type
        self.f = _PER_YEAR[details.coupon_frequency]
        self.coupon = float(decode_decimal(details.coupon_rate)) / self.f  # per 100 face per period
        self.face = float(decode_decimal(details.face_value))
        maturity = _date(details.maturity_date)
        months = 12 // self.f
        k = 0
        while _coupon_date(maturity, k + 1, months) > settlement:
            k += 1
        nxt, last = _coupon_date(maturity, k, months), _coupon_date(maturity, k + 1, months)
        self.n = k + 1  # remaining flows
        self.e_actual = (nxt - last).days  # the Treasury final-period E, on every day count
        if details.day_count == DayCountConventionProto.THIRTY_360_US:
            self.e = 360 / self.f
            accrued_days = _days_30_360_us(last, settlement)
            self.dsc = self.e - accrued_days
        elif details.day_count == DayCountConventionProto.ACT_ACT_ICMA:
            self.e = (nxt - last).days
            accrued_days = (settlement - last).days
            self.dsc = (nxt - settlement).days
        else:
            raise ValueError(f"oracle: no rule for day count {details.day_count}")
        self.w = self.dsc / self.e
        self.accrued = self.coupon * accrued_days / self.e
        self.days_to_maturity = (maturity - settlement).days

    def _flows(self, y: float) -> List[float]:
        """PV_k of each remaining flow, k = 1..N, per 100 face."""
        return [(self.coupon + (100 if k == self.n else 0)) / (1 + y / self.f) ** (k - 1 + self.w)
                for k in range(1, self.n + 1)]

    def street_applies(self, convention: int) -> bool:
        return (convention == YieldConventionProto.STREET and self.product_type in _STREET_TYPES
                and self.n == 1)

    def treasury_simple_applies(self, convention: int) -> bool:
        return (convention == YieldConventionProto.STREET and self.product_type in _TREASURY_SIMPLE_TYPES
                and self.coupon_type == CouponTypeProto.FIXED and self.n == 1)

    def dirty_from_yield(self, y: float, convention: int) -> float:
        if self.street_applies(convention):
            # G-33(b)(ii)(B)(2) inverted, actual days / 360 (LM-522 owner ruling).
            return (100 + self.coupon) / (1 + y * self.days_to_maturity / 360)
        if self.treasury_simple_applies(convention):
            # Treasury final period, E = actual days in the period (LM-579 owner ruling).
            return (100 + self.coupon) / (1 + y / self.f * self.days_to_maturity / self.e_actual)
        return sum(self._flows(y))

    def yield_from_clean(self, clean: float, convention: int) -> float:
        dirty = clean + self.accrued
        lo, hi = -0.99 * self.f, 10.0
        for _ in range(300):
            guess = (lo + hi) / 2
            if self.dirty_from_yield(guess, convention) > dirty:
                lo = guess
            else:
                hi = guess
        return (lo + hi) / 2

    def measures(self, y: float, convention: int) -> Dict[str, float]:
        dirty = self.dirty_from_yield(y, convention)
        pv = self._flows(y)
        total = sum(pv)
        macaulay = sum((k - 1 + self.w) / self.f * pv[k - 1] for k in range(1, self.n + 1)) / total
        modified = macaulay / (1 + y / self.f)
        convexity = sum(pv[k - 1] * (k - 1 + self.w) * (k + self.w) / (self.f ** 2 * (1 + y / self.f) ** 2)
                        for k in range(1, self.n + 1)) / total
        return {
            "CLEAN_PRICE": dirty - self.accrued,
            "DIRTY_PRICE": dirty,
            "ACCRUED_INTEREST": self.accrued,
            "YIELD_TO_MATURITY": y,
            "MACAULAY_DURATION": macaulay,
            "MODIFIED_DURATION": modified,
            "CONVEXITY": convexity,
            "DV01": modified * dirty / 100 * self.face * 0.0001,
        }


def evaluate(bond_input: BondInput, settlement: date, measure: str) -> float:
    """`measure` for `bond_input` at `settlement`: from yield_to_maturity when
    it is set (the solved clean price), else from clean_price."""
    bond = Bond(bond_input.security, settlement)
    convention = bond_input.yield_convention
    if bond_input.HasField("yield_to_maturity"):
        y = float(decode_decimal(bond_input.yield_to_maturity))
    else:
        y = bond.yield_from_clean(float(decode_decimal(bond_input.clean_price)), convention)
    return bond.measures(y, convention)[measure]

