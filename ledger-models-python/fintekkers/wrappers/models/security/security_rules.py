"""Security input rules: Python counterpart of Java's SecurityRules
(docs/adr/typed-input-errors.md). Pure: proto in, violations out.

Holds the TBILL coupon rule (LM-258, docs/adr/tbill_coupon_validation.md)
and the call-term rules (LM-552, docs/adr/call_schedule_validation.md);
LM-255b adds the bond rules Java already has.
The wrapper constructors do not call these rules, so stored rows that break
them still load; writers call `validate` / `require_valid` before saving.
"""

from datetime import date
from typing import Optional
from uuid import UUID

from fintekkers.models.security.bond.call_schedule_pb2 import CallTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.requests.util.errors.field_violation_pb2 import FieldViolationProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.security import option_rules
from fintekkers.wrappers.models.util.decimal import decode_decimal, is_decimal_set

COUPON_RATE = "bond_details.coupon_rate"
CALLABLE = "bond_details.callable"
CALL_DATE = "bond_details.call_date"
CALL_SCHEDULE = "bond_details.call_schedule"


def call_schedule_field(index: int, leaf: str) -> str:
    """The path of one call schedule entry's field, e.g.
    `bond_details.call_schedule[1].start_date`."""
    return f"{CALL_SCHEDULE}[{index}].{leaf}"


def validate(proto: SecurityProto) -> list[FieldViolationProto]:
    """Returns every field-level violation on this security, or an empty
    list when it is valid. A link security returns an empty list: hydrate it
    first to have its fields checked."""
    if proto.is_link:
        return []
    out: list[FieldViolationProto] = []
    object_id = _object_id_of(proto)
    coupon = _tbill_coupon_violation(proto, object_id)
    if coupon is not None:
        out.append(coupon)
    out.extend(_call_term_violations(proto, object_id))
    # LM-685: options only (docs/adr/option_contract.md).
    out.extend(option_rules.violations(proto, object_id))
    return out


def require_valid(proto: SecurityProto) -> None:
    """Raises ModelValidationError carrying every violation if `validate` finds any."""
    violations = validate(proto)
    if violations:
        raise ModelValidationError(violations)


def _tbill_coupon_violation(proto: SecurityProto, object_id: Optional[UUID]) -> Optional[FieldViolationProto]:
    """A TBILL pays no coupon, so coupon_rate must be unset or 0. Uses the
    explicit product_type only. Units are not checked. A value that does not
    decode is skipped."""
    if proto.product_type != ProductTypeProto.TBILL:
        return None
    if not proto.HasField("bond_details") or not proto.bond_details.HasField("coupon_rate"):
        return None
    raw = proto.bond_details.coupon_rate
    if not is_decimal_set(raw):
        return None
    try:
        coupon = decode_decimal(raw)
    except ModelValidationError:
        return None
    if coupon == 0:
        return None
    return violation(COUPON_RATE, object_id, f"coupon_rate must be null or 0 for a TBILL: coupon_rate={coupon:f}")


def _call_term_violations(proto: SecurityProto, object_id: Optional[UUID]) -> list[FieldViolationProto]:
    """LM-552 call-term rules, the same in all four languages. Unset or
    invalid dates are skipped. A callable bond with no schedule, or with only
    call_date, is valid."""
    out: list[FieldViolationProto] = []
    if not proto.HasField("bond_details"):
        return out
    bond = proto.bond_details
    schedule = bond.call_schedule

    # R1: a schedule needs callable.
    if len(schedule) > 0 and not bond.callable:
        out.append(violation(CALLABLE, object_id, "callable must be true when call_schedule is set"))

    maturity = _date_of(bond.maturity_date) if bond.HasField("maturity_date") else None
    previous: Optional[date] = None
    first_par_call: Optional[date] = None
    for i, entry in enumerate(schedule):
        start = _date_of(entry.start_date) if entry.HasField("start_date") else None
        start_field = call_schedule_field(i, "start_date")
        # R2: entries sorted, strictly ascending start_date.
        if start is not None and previous is not None and start <= previous:
            out.append(violation(start_field, object_id,
                                 f"start_date must be after the previous entry's: start_date={start}, previous={previous}"))
        # R3: every entry falls before maturity_date.
        if start is not None and maturity is not None and start >= maturity:
            out.append(violation(start_field, object_id,
                                 f"start_date must be before maturity_date: start_date={start}, maturity={maturity}"))
        # R4: a MAKE_WHOLE entry has a spread (zero counts as set).
        if entry.type == CallTypeProto.MAKE_WHOLE and (
            not entry.HasField("make_whole_spread_bps") or not is_decimal_set(entry.make_whole_spread_bps)
        ):
            out.append(violation(call_schedule_field(i, "make_whole_spread_bps"), object_id,
                                 "make_whole_spread_bps is required for a MAKE_WHOLE entry"))
        if entry.type == CallTypeProto.PAR_CALL and start is not None and (
            first_par_call is None or start < first_par_call
        ):
            first_par_call = start
        previous = start

    # R5: call_date equals the earliest PAR_CALL start_date, when both are set.
    call_date = _date_of(bond.call_date) if bond.HasField("call_date") else None
    if call_date is not None and first_par_call is not None and call_date != first_par_call:
        out.append(violation(CALL_DATE, object_id,
                             f"call_date must equal the first PAR_CALL start_date: call_date={call_date}, "
                             f"first PAR_CALL={first_par_call}"))
    return out


def _date_of(proto: LocalDateProto) -> Optional[date]:
    """The date, or None when it is unset or invalid: month 13, or a year
    outside 1-9999 (date's range, so all four languages agree)."""
    if not 1 <= proto.year <= 9999:
        return None
    try:
        return date(proto.year, proto.month, proto.day)
    except ValueError:
        return None


def _object_id_of(proto: SecurityProto) -> Optional[UUID]:
    """The security's UUID, or None when it has none or it is not 16 bytes."""
    if not proto.HasField("uuid") or len(proto.uuid.raw_uuid) != 16:
        return None
    return UUID(bytes=proto.uuid.raw_uuid)
