"""Dividend tax-split rules (LM-676): Python counterpart of Java's
DividendRules (docs/adr/dividend.md). Pure: proto in, violations out. The
cases in ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json
pin the same answers in Java, Rust and JS.

Rules, checked in this order, only when `tax_splits` is not empty (empty
means unknown and is valid): `amount` is a set, readable decimal, else a
violation on `amount`; each split's `amount_per_share` is a set, readable
decimal, else a violation on `tax_splits[i].amount_per_share`; and, when all
of those hold, the splits sum exactly to `amount`, else one violation on
`tax_splits`. "Exactly" is numeric equality with exact decimal maths: scale
is ignored, so 0.3 + 0.20 equals 0.50, and the sum runs in a local context
wide enough for any decoded decimal with Inexact trapped, so it never rounds
at the default 28 digits. The global decimal context is never touched.
Never raises on bad or unset input; None is checked as an empty
DividendProto.
"""

from decimal import Decimal, Inexact, localcontext
from typing import Optional
from uuid import UUID

from fintekkers.models.security.corporate_action.dividend_pb2 import DividendProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.requests.util.errors.field_violation_pb2 import FieldViolationProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.util.decimal import MAX_DIGITS, MAX_SCALE, decode_decimal, is_decimal_set

AMOUNT = "amount"
TAX_SPLITS = "tax_splits"

# Every decoded decimal has at most MAX_DIGITS digits and scale MAX_SCALE,
# so an exact sum of any count needs fewer digits than this.
_EXACT_PRECISION = MAX_DIGITS + MAX_SCALE + 64


def amount_per_share(index: int) -> str:
    """The field path of split `index`'s amount_per_share, e.g.
    `tax_splits[1].amount_per_share`."""
    return f"{TAX_SPLITS}[{index}].amount_per_share"


def validate(proto: Optional[DividendProto]) -> list[FieldViolationProto]:
    """Returns every field-level violation on this dividend, or an empty list
    when it is valid."""
    p = proto if proto is not None else DividendProto()
    out: list[FieldViolationProto] = []
    if not p.tax_splits:
        return out
    object_id = _object_id_of(p)
    amount = _read(p.amount) if p.HasField(AMOUNT) else None
    if amount is None:
        out.append(violation(AMOUNT, object_id, "amount is required when tax_splits is set"))
    parts: list[Decimal] = []
    for i, split in enumerate(p.tax_splits):
        part = _read(split.amount_per_share) if split.HasField("amount_per_share") else None
        if part is None:
            out.append(violation(amount_per_share(i), object_id, "amount_per_share is required on every tax split"))
        else:
            parts.append(part)
    if amount is not None and len(parts) == len(p.tax_splits) and _exact_sum(parts) != amount:
        out.append(violation(TAX_SPLITS, object_id, "tax_splits must sum exactly to amount"))
    return out


def require_valid(proto: Optional[DividendProto]) -> None:
    """Raises ModelValidationError carrying every violation if `validate` finds any."""
    violations = validate(proto)
    if violations:
        raise ModelValidationError(violations)


def _exact_sum(parts: list[Decimal]) -> Decimal:
    with localcontext() as ctx:
        ctx.prec = _EXACT_PRECISION
        ctx.traps[Inexact] = True
        return sum(parts, Decimal(0))


def _read(d: DecimalValueProto) -> Optional[Decimal]:
    """The exact value, or None when the decimal is unset or unreadable, so
    validate never raises."""
    if not is_decimal_set(d):
        return None
    try:
        return decode_decimal(d)
    except ModelValidationError:
        return None


def _object_id_of(proto: DividendProto) -> Optional[UUID]:
    """The dividend's UUID, or None when it has none or it is not 16 bytes."""
    if not proto.HasField("uuid") or len(proto.uuid.raw_uuid) != 16:
        return None
    return UUID(bytes=proto.uuid.raw_uuid)
