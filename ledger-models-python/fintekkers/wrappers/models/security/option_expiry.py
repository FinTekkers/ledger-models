"""Option expiry rule (LM-687, docs/adr/option_contract.md "Expiry states"):
Python counterpart of Java's OptionExpiry, the same in all four languages
(test-fixtures/golden/lm-687.json). What happened to an option lot on its
expiry_date, checked in this order:

1. event_recorded: an expiry, exercise or assignment is already booked, so
   EVENT_RECORDED whatever the close.
2. No close: CLOSE_MISSING. Never a result computed from 0 or from an
   earlier close.
3. A CALL with close > strike, or a PUT with close < strike: IN_THE_MONEY.
4. Anything else, including close = strike (at the money): OUT_OF_THE_MONEY.

Close and strike are compared as exact Decimals (100 equals 100.00). A float
close is refused: Decimal compares with float without an error, so only this
check keeps floats out. Every result carries the option's expiry_date.

Pure: it reads no store, calls no service and reads no clock. LM-684 reuses
it for short lots.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Optional

from fintekkers.models.security.security_pb2 import OptionDetailsProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.security.option_rules import EXPIRY_DATE, OPTION_TYPE, STRIKE
from fintekkers.wrappers.models.util.decimal import decode_decimal, is_decimal_set

RAW_CLOSE = "raw_close"


class LotDirection(Enum):
    """The direction of the lot being expired."""
    LONG = "LONG"
    SHORT = "SHORT"


class OptionExpiryState(Enum):
    """What happened to the lot at expiry."""
    EVENT_RECORDED = "EVENT_RECORDED"
    OUT_OF_THE_MONEY = "OUT_OF_THE_MONEY"
    IN_THE_MONEY = "IN_THE_MONEY"
    CLOSE_MISSING = "CLOSE_MISSING"


@dataclass(frozen=True)
class OptionExpiryResult:
    """The state and the option's expiry_date."""
    state: OptionExpiryState
    expiry_date: date


def classify(details: OptionDetailsProto, direction: LotDirection,
             raw_close: Optional[Decimal], event_recorded: bool) -> OptionExpiryResult:
    """Classifies an option lot at expiry.

    `direction` does not change the state today; it is required so LM-684
    calls this same rule for short lots. `raw_close` is the underlier's raw
    traded close on expiry_date (never an adjusted close), or None when there
    is none. `event_recorded` is True when an expiry, exercise or assignment
    is recorded for the lot; the caller decides it from stored transactions.

    Raises ModelValidationError naming the field when option_type, strike or
    expiry_date is missing or invalid, or when raw_close is not a Decimal."""
    if not isinstance(direction, LotDirection):
        raise TypeError(f"direction must be a LotDirection, got {type(direction).__name__}")
    if raw_close is not None and not isinstance(raw_close, Decimal):
        raise _invalid(RAW_CLOSE, f"raw_close must be a Decimal, never a {type(raw_close).__name__}")
    if details.option_type not in (OptionDetailsProto.CALL, OptionDetailsProto.PUT):
        raise _invalid(OPTION_TYPE, "option_type must be CALL or PUT")
    strike = _strike(details)
    expiry_date = _expiry_date(details)

    if event_recorded:
        return OptionExpiryResult(OptionExpiryState.EVENT_RECORDED, expiry_date)
    if raw_close is None:
        return OptionExpiryResult(OptionExpiryState.CLOSE_MISSING, expiry_date)
    if details.option_type == OptionDetailsProto.CALL:
        in_the_money = raw_close > strike
    else:
        in_the_money = raw_close < strike
    state = OptionExpiryState.IN_THE_MONEY if in_the_money else OptionExpiryState.OUT_OF_THE_MONEY
    return OptionExpiryResult(state, expiry_date)


def _strike(details: OptionDetailsProto) -> Decimal:
    if not details.HasField("strike") or not is_decimal_set(details.strike):
        raise _invalid(STRIKE, "strike is required")
    try:
        return decode_decimal(details.strike)
    except ModelValidationError:
        raise _invalid(STRIKE, "strike is not a valid decimal") from None


def _expiry_date(details: OptionDetailsProto) -> date:
    if not details.HasField("expiry_date"):
        raise _invalid(EXPIRY_DATE, "expiry_date is required")
    d = details.expiry_date
    try:
        if not 1 <= d.year <= 9999:
            raise ValueError("year out of range")
        return date(d.year, d.month, d.day)
    except ValueError:
        raise _invalid(EXPIRY_DATE, "expiry_date is not a valid date") from None


def _invalid(field: str, message: str) -> ModelValidationError:
    return ModelValidationError([violation(field, None, message)])
