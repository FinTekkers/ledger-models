"""LM-667: price a Treasury bill from its bank discount rate.

Used to turn a NY Fed open-market operation's bill rate into a price
(PriceSourceProto.NYFED_OPERATION). Python only: it has one caller.
See docs/adr/price_source.md.
"""
from decimal import Decimal
from typing import Union

_HUNDRED = Decimal(100)
_DAYS_IN_YEAR = Decimal(360)


def bill_price_from_discount_rate(discount_rate: Union[Decimal, int, str], days: int) -> Decimal:
    """Price per 100 face of a bill quoted on a bank discount basis.

    price = 100 × (1 − d × days / 360)

    d is a decimal fraction (Decimal("0.05") is 5%). days is the actual
    number of days to maturity. The result is not rounded.

    Raises TypeError if discount_rate is a float: a binary float would put
    rounding error into the price, so pass a Decimal, int or str. Raises
    ValueError if days is negative.
    """
    if isinstance(discount_rate, float):
        raise TypeError("discount_rate must be a Decimal, int or str, not float")
    if days < 0:
        raise ValueError(f"days must not be negative: {days}")
    d = Decimal(discount_rate)
    return _HUNDRED * (1 - d * days / _DAYS_IN_YEAR)
