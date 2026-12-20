from decimal import ROUND_HALF_EVEN, Context, Decimal
from typing import Optional

from fintekkers.wrappers.models.errors import ModelValidationError, violation

# Same rule in Java (PrincipalPaydown), Rust and JS; see
# docs/adr/principal_paydown_pattern.md.
_SCALE = Decimal(1).scaleb(-12)
# Local context: wide enough that the product stays exact before the one
# 12-place rounding. The caller's decimal.getcontext() is never touched.
_CONTEXT = Context(prec=60, rounding=ROUND_HALF_EVEN)

CURRENT_FACE = "current_face"
OLD_FACTOR = "old_factor"
NEW_FACTOR = "new_factor"


def principal_paydown_amount(
    current_face: Optional[Decimal],
    old_factor: Optional[Decimal],
    new_factor: Optional[Decimal],
) -> Decimal:
    """Face returned when a security's factor drops from old_factor to new_factor.

    amount = current_face * (old_factor - new_factor) / old_factor, i.e.
    current_face * (1 - new_factor / old_factor). The product is exact; the
    one division is rounded to 12 decimal places HALF_EVEN with trailing
    zeros removed. The one place this formula lives; services call it.

    Raises ModelValidationError naming current_face, old_factor or new_factor
    when an input is None, old_factor <= 0, new_factor < 0 or
    new_factor > old_factor. Nothing is defaulted.
    """
    for field, value in ((CURRENT_FACE, current_face), (OLD_FACTOR, old_factor), (NEW_FACTOR, new_factor)):
        if value is None:
            raise _error(field, f"{field} is required but unset")
    if old_factor <= 0:
        raise _error(OLD_FACTOR, f"old_factor must be greater than 0, got {old_factor}")
    if new_factor < 0:
        raise _error(NEW_FACTOR, f"new_factor must not be negative, got {new_factor}")
    if new_factor > old_factor:
        raise _error(NEW_FACTOR, f"new_factor {new_factor} is greater than old_factor {old_factor}")

    returned = _CONTEXT.multiply(current_face, _CONTEXT.subtract(old_factor, new_factor))
    amount = _CONTEXT.divide(returned, old_factor).quantize(_SCALE, context=_CONTEXT)
    return _strip_trailing_zeros(amount)


def _error(field: str, message: str) -> ModelValidationError:
    return ModelValidationError([violation(field, None, message)])


def _strip_trailing_zeros(value: Decimal) -> Decimal:
    # normalize() alone turns 1500000 into 1.5E+6; keep integers in plain form.
    if value == value.to_integral_value():
        return value.quantize(Decimal(1), context=_CONTEXT)
    return value.normalize(_CONTEXT)
