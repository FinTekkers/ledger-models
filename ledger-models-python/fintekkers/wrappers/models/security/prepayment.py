"""CPR to PSA for an agency MBS pool's history (LM-590). Same rule in Java /
Rust / Python / JS-TS, driven by one golden fixture
(test-fixtures/prepayment/cpr-to-psa.json). See
docs/adr/mbs_pool_history_and_prepayment.md and the
PrepaymentAssumptionProto comment in product_inputs.proto (the spec).

    PSA = 100 × avgCPR / (6 × min(WALA, 30) / 30)

avgCPR is the mean cpr (a percentage, 6 = 6% CPR) of the latest 3 months by
month; WALA is the latest month's wala. Only the latest WALA is used. The
result is rounded to 6 decimal places, half-even, from exact integer
arithmetic (500 × ΣCPR / (3 × min(WALA, 30))), never float or context
division, so every language gives the same digits; trailing zeros are
dropped (100, not 100.000000).

A pure helper: the builder (for_security_mbs) never calls it. Callers derive
the speed first and pass it in.
"""

from __future__ import annotations

from decimal import Decimal
from typing import List, Sequence, Tuple

from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.requests.valuation.product_inputs_pb2 import (
    PoolMonthProto,
    PrepaymentAssumptionProto,
    PrepaymentConventionProto,
    PrepaymentSourceProto,
)
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal, is_decimal_set

# The field every cpr_to_psa error names.
FIELD = "history"
MONTHS = 3
RAMP_MONTHS = 30
PLACES = 6


def cpr_to_psa(history: Sequence[PoolMonthProto]) -> DecimalValueProto:
    """The PSA speed (100 = 100% PSA) of the latest 3 months of `history`, in
    any order. Raises ModelValidationError on `history` for fewer than 3
    months, a month with no month, a duplicate month, a missing or negative
    cpr in the latest 3, or a latest wala of 0 or less."""
    months = list(history)
    if len(months) < MONTHS:
        raise _bad(f"cprToPsa needs at least {MONTHS} months of history, got {len(months)}")
    keyed: List[Tuple[Tuple[int, int, int], PoolMonthProto]] = []
    for month in months:
        if not month.HasField("month"):
            raise _bad("every history month needs its month")
        keyed.append(((month.month.year, month.month.month, month.month.day), month))
    keys = [k for k, _ in keyed]
    for key in keys:
        if keys.count(key) > 1:
            raise _bad(f"duplicate history month {_iso(key)}")
    latest = [m for _, m in sorted(keyed, key=lambda km: km[0], reverse=True)[:MONTHS]]
    cprs = []
    for month in latest:
        key = (month.month.year, month.month.month, month.month.day)
        if not (month.HasField("cpr") and is_decimal_set(month.cpr)):
            raise _bad(f"history month {_iso(key)} has no cpr")
        cpr = decode_decimal(month.cpr)
        if cpr < 0:
            raise _bad(f"history month {_iso(key)} has a negative cpr {cpr}")
        cprs.append(cpr)
    wala = latest[0].wala
    if wala <= 0:
        raise _bad(f"the latest history month needs a wala above 0, got {wala}")
    return encode_decimal(_psa(cprs, min(wala, RAMP_MONTHS)))


def derived_psa(history: Sequence[PoolMonthProto]) -> PrepaymentAssumptionProto:
    """{PSA, cpr_to_psa(history), DERIVED}: the prepayment assumption to pass
    to for_security_mbs. Raises as cpr_to_psa does."""
    return PrepaymentAssumptionProto(
        convention=PrepaymentConventionProto.PSA,
        speed=cpr_to_psa(history),
        source=PrepaymentSourceProto.DERIVED,
    )


def _psa(cprs: Sequence[Decimal], ramp: int) -> Decimal:
    """500 × Σcprs / (3 × ramp), rounded half-even to PLACES, exact."""
    scale = max(-c.as_tuple().exponent for c in cprs)
    scale = max(scale, 0)
    total = sum(int(c.scaleb(scale)) for c in cprs)
    numerator = 500 * total * 10 ** PLACES
    denominator = MONTHS * ramp * 10 ** scale
    quotient, remainder = divmod(numerator, denominator)
    if 2 * remainder > denominator or (2 * remainder == denominator and quotient % 2 == 1):
        quotient += 1
    places = PLACES
    while places > 0 and quotient % 10 == 0:
        quotient //= 10
        places -= 1
    return Decimal(quotient).scaleb(-places)


def _iso(key: Tuple[int, int, int]) -> str:
    return f"{key[0]:04d}-{key[1]:02d}-{key[2]:02d}"


def _bad(message: str) -> ModelValidationError:
    return ModelValidationError([violation(FIELD, None, message)])
