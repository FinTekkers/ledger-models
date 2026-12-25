"""Transaction input rules: Python counterpart of Java's TransactionRules
(docs/adr/typed-input-errors.md). Pure: proto in, violations out.

The security rules run on an inline security, with field paths prefixed
`security.`. Child structure (LM-438) is checked at every level of
child_transactions: at most one cash child, and no two children with the
same UUID. Each violation is on `child_transactions[i]` (nested:
`child_transactions[1].child_transactions[0]`) and its object_id is the UUID
of the transaction that owns the list. A child with no UUID, or an empty one,
is never a duplicate. A child whose security is a link is not counted as
cash: hydrate it first.

Trade price (LM-463): an inline `price` (not is_link) whose raw price_type is
UNKNOWN_PRICE_TYPE gives one violation on `price.price_type`, with object_id
the price's UUID. Every other value passes, including an unrecognised number.
A link price is never checked, and child transactions' prices are not
checked.

Principal paydown shape (LM-603), checked on every PRINCIPAL_PAYDOWN at any
level: exactly one PRINCIPAL_PAYDOWN_OFFSET child, its cash inflow, on a cash
security, with the paydown's quantity (compared by value, so 100 equals
100.00). No offset child gives a violation on `child_transactions`; each
further offset one on `child_transactions[i]`; an offset with no security, or
an inline non-cash one, one on `child_transactions[i].security`; an offset
whose quantity is unset or differs one on `child_transactions[i].quantity`.
The quantity check is skipped when the paydown's own quantity is unset.
object_id is the paydown's UUID. An offset whose security is a link is
accepted: a separate exemption from `_is_cash`, which counts a link as not
cash, because a pure validator cannot fetch it. A second inline-cash offset
also gets the second-cash-child violation on the same field, reported first.

Settlement lifecycle (LM-645 in Java, ported in LM-646; see
docs/adr/cash_settlement_lifecycle.md): a top-level settlement_status of
PENDING or SETTLED with no settlement_date gives one violation on
`settlement_date`; UNSPECIFIED, unset and unrecognised numbers pass as
before. Exception (LM-676): a PENDING DEPOSIT with dividend_id set needs no
settlement_date, as a dividend's pay date may not be known yet; the same
row as SETTLED, or without dividend_id, still needs one. A FEE on an inline
non-cash security gives one violation on `security`; a link security is not checked. `validate_transition` checks a
move from a stored transaction to its update. object_id is the
transaction's UUID. The field names and messages are Java's, character for
character.

Option events (LM-688; see docs/adr/option_events_and_position_effect.md),
checked at every level. An OPTION_EXERCISE or OPTION_ASSIGNMENT has exactly
two children, directly on it: one underlier (non-cash) leg and one cash leg,
in either order. A missing leg gives one violation on `child_transactions`
(OPTION_EVENT_LEG_MISSING); each child past the one underlier and the one cash
leg one on `child_transactions[i]` (OPTION_EVENT_EXTRA_LEG). A child whose
security is a link fills whichever slot the inline children leave open. An
OPTION_EXPIRY has no children: each one gives a violation on
`child_transactions[i]` (OPTION_EXPIRY_HAS_CHILD). object_id is the event's
UUID.

Position effect (LM-688): position_effect OPEN on an inline non-option
security gives one violation on `position_effect`, at every level: on a child
it is `child_transactions[i].position_effect` with object_id the owner of the
list, else the transaction's own UUID. CLOSE, unset and unrecognised numbers
pass, and so does OPEN on a link security, which the service checks again
once resolved.

Premium basis adjustment (LM-690; see
docs/adr/option_events_and_position_effect.md), checked at every level.
premium_basis_adjustment is required on the underlier (inline non-cash) leg of
an OPTION_EXERCISE or OPTION_ASSIGNMENT, zero allowed: missing gives one
violation on `child_transactions[i].premium_basis_adjustment`
(PREMIUM_ADJUSTMENT_MISSING). It is refused on every other transaction: the
event's cash leg, any other child, and every top-level transaction
(PREMIUM_ADJUSTMENT_NOT_ALLOWED, on `premium_basis_adjustment`). A leg whose
security is a link is not checked. object_id is the owner of the list for a
child, else the transaction's own UUID. Python only validates it; Java and JS
build the legs.

Trade after expiry (LM-687; see docs/adr/option_contract.md): a top-level
trade_date after the inline security's option_details.expiry_date gives one
violation on `trade_date`, code OPTION_TRADE_AFTER_EXPIRY, object_id the
transaction's UUID. A trade on expiry_date passes. The dates are compared as
calendar dates (year, month, day). It is skipped when the security is a link
or has no option_details, or when either date is unset.

The Transaction wrapper does not call these rules,
so stored rows that break them still load; writers such as loaders call
`validate` / `require_valid` before sending.
"""

from decimal import Decimal
from typing import Optional
from uuid import UUID

from fintekkers.models.price.price_type_pb2 import PriceTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.transaction.position_effect_pb2 import PositionEffectProto
from fintekkers.models.transaction.settlement_status_pb2 import SettlementStatusProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.util.errors.field_violation_pb2 import FieldViolationProto
from fintekkers.wrappers.models import price_rules
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.security import security_rules
from fintekkers.wrappers.models.security.option_rules import is_option
from fintekkers.wrappers.models.util.decimal import decode_decimal, is_decimal_set

SECURITY_PREFIX = "security."
CHILD_TRANSACTIONS = "child_transactions"
SECOND_CASH_CHILD = "second cash child"
DUPLICATE_CHILD_ID = "duplicate child id"
PRICE_PREFIX = "price."
UNKNOWN_TRADE_PRICE_TYPE = "price_type is UNKNOWN_PRICE_TYPE on an inline trade price"
QUANTITY = "quantity"
SECURITY = "security"
PAYDOWN_OFFSET_MISSING = "missing principal paydown offset"
PAYDOWN_OFFSET_EXTRA = "second principal paydown offset"
PAYDOWN_OFFSET_NOT_CASH = "principal paydown offset not on cash"
PAYDOWN_OFFSET_QUANTITY = "principal paydown offset quantity differs from the paydown"
# Settlement lifecycle (LM-645), the same in every language.
SETTLEMENT_DATE = "settlement_date"
SETTLEMENT_STATUS = "settlement_status"
IS_CANCELLED = "is_cancelled"
SETTLEMENT_DATE_REQUIRED = "settlement_date is required when settlement_status is PENDING or SETTLED"
FEE_NOT_CASH = "FEE is only allowed on a cash security"
SETTLED_TO_PENDING = "a SETTLED transaction cannot move back to PENDING"
CANCELLED_FROZEN = "a cancelled transaction cannot change its settlement_status or is_cancelled"
# Message prefix for any other status move the proto comments do not allow, e.g. back to UNSPECIFIED.
SETTLEMENT_STATUS_MOVE_NOT_ALLOWED = "settlement_status move not allowed"
# Option events and position effect (LM-688), the same in every language.
POSITION_EFFECT = "position_effect"
POSITION_EFFECT_OPEN_NOT_OPTION = "position_effect OPEN is only allowed on an option"
OPTION_EVENT_LEG_MISSING = "missing option event leg"
OPTION_EVENT_EXTRA_LEG = "extra option event leg"
OPTION_EXPIRY_HAS_CHILD = "an option expiry has no children"
# Trade after expiry (LM-687), the same in every language.
# Field name and message prefixes of the premium basis adjustment violations (LM-690), the same in every language.
PREMIUM_BASIS_ADJUSTMENT = "premium_basis_adjustment"
PREMIUM_ADJUSTMENT_MISSING = "missing premium_basis_adjustment"
PREMIUM_ADJUSTMENT_NOT_ALLOWED = "premium_basis_adjustment is only allowed on an option event's underlier leg"
TRADE_DATE = "trade_date"
TRADE_AFTER_EXPIRY = "trade_date is after the option's expiry_date"
OPTION_TRADE_AFTER_EXPIRY = "OPTION_TRADE_AFTER_EXPIRY"


def validate(proto: TransactionProto) -> list[FieldViolationProto]:
    """Returns every field-level violation on this transaction, or an empty
    list when it is valid."""
    out: list[FieldViolationProto] = []
    if proto.HasField("security"):
        for v in security_rules.validate(proto.security):
            prefixed = FieldViolationProto()
            prefixed.CopyFrom(v)
            prefixed.field = SECURITY_PREFIX + v.field
            out.append(prefixed)
    _add_position_effect_violation(proto, POSITION_EFFECT, _id_of(proto.uuid), out)
    if proto.HasField("premium_basis_adjustment"):
        own_id = _id_of(proto.uuid)
        out.append(violation(PREMIUM_BASIS_ADJUSTMENT, own_id,
                             f"{PREMIUM_ADJUSTMENT_NOT_ALLOWED}: transaction {own_id} is not an option event leg"))
    _add_child_violations(proto, "", out)
    _add_price_violation(proto, out)
    _add_settlement_date_violation(proto, out)
    _add_fee_violation(proto, out)
    _add_trade_after_expiry_violation(proto, out)
    return out


def require_valid(proto: TransactionProto) -> None:
    """Raises ModelValidationError carrying every violation if `validate` finds any."""
    violations = validate(proto)
    if violations:
        raise ModelValidationError(violations)


def validate_transition(prior: TransactionProto, next: TransactionProto) -> list[FieldViolationProto]:
    """Field-level violations for moving a stored transaction from `prior` to
    `next`; empty when the move is allowed. Same rules and order as Java
    TransactionRules.validateTransition: nothing leaves cancelled (checked
    first), SETTLED never moves back to PENDING, and the only other status
    changes allowed are UNSPECIFIED to PENDING or SETTLED, and PENDING to
    SETTLED. Keeping the status and changing settlement_date is allowed. It
    does not call `validate`; callers run both. object_id is `next`'s UUID,
    or `prior`'s when `next` has none."""
    object_id = _id_of(next.uuid)
    if object_id is None:
        object_id = _id_of(prior.uuid)
    out: list[FieldViolationProto] = []
    # Raw numbers, so an unrecognised value is compared as Java compares it.
    from_status = prior.settlement_status
    to_status = next.settlement_status
    if prior.is_cancelled:
        if not next.is_cancelled:
            out.append(violation(IS_CANCELLED, object_id, CANCELLED_FROZEN))
        if from_status != to_status:
            out.append(violation(SETTLEMENT_STATUS, object_id, CANCELLED_FROZEN))
        return out
    if from_status == to_status:
        return out
    if from_status == SettlementStatusProto.SETTLED and to_status == SettlementStatusProto.PENDING:
        out.append(violation(SETTLEMENT_STATUS, object_id, SETTLED_TO_PENDING))
    elif not _is_allowed_status_move(from_status, to_status):
        out.append(violation(SETTLEMENT_STATUS, object_id,
                             f"{SETTLEMENT_STATUS_MOVE_NOT_ALLOWED}: {_status_name(from_status)} -> "
                             f"{_status_name(to_status)}"))
    return out


def require_valid_transition(prior: TransactionProto, next: TransactionProto) -> None:
    """Raises ModelValidationError carrying every violation if `validate_transition` finds any."""
    violations = validate_transition(prior, next)
    if violations:
        raise ModelValidationError(violations)


def _is_allowed_status_move(from_status: int, to_status: int) -> bool:
    """A status change the proto comments allow: UNSPECIFIED to PENDING or SETTLED, and PENDING to SETTLED."""
    if from_status == SettlementStatusProto.UNSPECIFIED:
        return to_status in (SettlementStatusProto.PENDING, SettlementStatusProto.SETTLED)
    return from_status == SettlementStatusProto.PENDING and to_status == SettlementStatusProto.SETTLED


def _status_name(value: int) -> str:
    """The enum name, or the number when this build does not know it (as Java)."""
    try:
        return SettlementStatusProto.Name(value)
    except ValueError:
        return str(value)


def _add_settlement_date_violation(proto: TransactionProto, out: list[FieldViolationProto]) -> None:
    """LM-645: PENDING and SETTLED need a settlement_date. Top level only: cash children copy the parent's.
    LM-676: a PENDING DEPOSIT with dividend_id set is exempt, as the dividend's pay date may not be known yet."""
    if proto.settlement_status not in (SettlementStatusProto.PENDING, SettlementStatusProto.SETTLED):
        return
    if proto.HasField("settlement_date"):
        return
    if _is_pending_dividend_credit(proto):
        return
    out.append(violation(SETTLEMENT_DATE, _id_of(proto.uuid), SETTLEMENT_DATE_REQUIRED))


def _is_pending_dividend_credit(proto: TransactionProto) -> bool:
    """LM-676: a PENDING DEPOSIT linked to a dividend, the credit before the dividend's pay date is known."""
    return (proto.settlement_status == SettlementStatusProto.PENDING
            and proto.transaction_type == TransactionTypeProto.DEPOSIT
            and proto.HasField("dividend_id"))


def _add_fee_violation(proto: TransactionProto, out: list[FieldViolationProto]) -> None:
    """LM-645: a FEE is booked on cash. A link security is not checked, as it cannot be fetched here."""
    if proto.transaction_type != TransactionTypeProto.FEE:
        return
    if not proto.HasField("security") or proto.security.is_link or _is_cash(proto):
        return
    out.append(violation(SECURITY, _id_of(proto.uuid), FEE_NOT_CASH))


def _add_trade_after_expiry_violation(proto: TransactionProto, out: list[FieldViolationProto]) -> None:
    """LM-687: no trade after the option's expiry_date. A link security is not checked, as it cannot be
    fetched here; dates are compared as calendar dates, never as timestamps."""
    if not proto.HasField("security") or proto.security.is_link:
        return
    if proto.security.WhichOneof("non_bond_details") != "option_details":
        return
    option = proto.security.option_details
    if not option.HasField("expiry_date") or not proto.HasField("trade_date"):
        return
    if _date_key(proto.trade_date) <= _date_key(option.expiry_date):
        return
    out.append(violation(TRADE_DATE, _id_of(proto.uuid), TRADE_AFTER_EXPIRY, OPTION_TRADE_AFTER_EXPIRY))


def _date_key(d: LocalDateProto) -> tuple[int, int, int]:
    """Calendar order of a date: year, then month, then day."""
    return (d.year, d.month, d.day)


def _add_child_violations(parent: TransactionProto, prefix: str, out: list[FieldViolationProto]) -> None:
    parent_id = _id_of(parent.uuid)
    seen_cash = False
    first_cash_id: Optional[UUID] = None
    seen_ids: set[UUID] = set()
    for i, child in enumerate(parent.childTransactions):
        field = f"{prefix}{CHILD_TRANSACTIONS}[{i}]"
        child_id = _id_of(child.uuid)
        if _is_cash(child):
            if seen_cash:
                out.append(violation(field, parent_id,
                                     f"{SECOND_CASH_CHILD}: transaction {parent_id} already has cash child "
                                     f"{first_cash_id}; {child_id} is a second one"))
            else:
                seen_cash = True
                first_cash_id = child_id
        if child_id is not None:
            if child_id in seen_ids:
                out.append(violation(field, parent_id,
                                     f"{DUPLICATE_CHILD_ID}: transaction {parent_id} already has a child "
                                     f"with id {child_id}"))
            seen_ids.add(child_id)
        _add_position_effect_violation(child, f"{field}.{POSITION_EFFECT}", parent_id, out)
        _add_premium_adjustment_violation(parent, child, f"{field}.{PREMIUM_BASIS_ADJUSTMENT}", parent_id, out)
        _add_child_violations(child, field + ".", out)
    _add_paydown_violations(parent, parent_id, prefix, out)
    _add_option_event_violations(parent, parent_id, prefix, out)


def _add_position_effect_violation(proto: TransactionProto, field: str, object_id: Optional[UUID],
                                   out: list[FieldViolationProto]) -> None:
    """LM-688: OPEN is how a position goes short, and only an option can be short. A link is not checked."""
    if proto.position_effect != PositionEffectProto.OPEN:
        return
    if not proto.HasField("security") or proto.security.is_link or is_option(proto.security):
        return
    out.append(violation(field, object_id,
                         f"{POSITION_EFFECT_OPEN_NOT_OPTION}: transaction {_id_of(proto.uuid)} is not on an option"))


def _add_premium_adjustment_violation(parent: TransactionProto, child: TransactionProto, field: str,
                                      parent_id: Optional[UUID], out: list[FieldViolationProto]) -> None:
    """LM-690: an option event's underlier leg carries premium_basis_adjustment (zero allowed); no other child
    does. A link leg is not checked, as the validator cannot tell whether it is cash."""
    option_event = parent.transaction_type in (TransactionTypeProto.OPTION_EXERCISE,
                                               TransactionTypeProto.OPTION_ASSIGNMENT)
    if option_event and _is_link_leg(child):
        return
    child_id = _id_of(child.uuid)
    if option_event and not _is_cash(child):
        if not child.HasField("premium_basis_adjustment"):
            out.append(violation(field, parent_id, f"{PREMIUM_ADJUSTMENT_MISSING}: underlier leg {child_id} of "
                                                   f"option event {parent_id} has none"))
    elif child.HasField("premium_basis_adjustment"):
        out.append(violation(field, parent_id, f"{PREMIUM_ADJUSTMENT_NOT_ALLOWED}: transaction {child_id} is not "
                                               f"an option event's underlier leg"))


def _add_option_event_violations(parent: TransactionProto, parent_id: Optional[UUID], prefix: str,
                                 out: list[FieldViolationProto]) -> None:
    """LM-688: an exercise or assignment has one underlier leg and one cash leg, in either order; an expiry
    has no children. A link leg fills whichever slot the inline legs leave open."""
    if parent.transaction_type == TransactionTypeProto.OPTION_EXPIRY:
        for i, child in enumerate(parent.childTransactions):
            out.append(violation(f"{prefix}{CHILD_TRANSACTIONS}[{i}]", parent_id,
                                 f"{OPTION_EXPIRY_HAS_CHILD}: expiry {parent_id} has child {_id_of(child.uuid)}"))
        return
    if parent.transaction_type not in (TransactionTypeProto.OPTION_EXERCISE, TransactionTypeProto.OPTION_ASSIGNMENT):
        return
    inline = [c for c in parent.childTransactions if not _is_link_leg(c)]
    inline_cash = any(_is_cash(c) for c in inline)
    inline_underlier = any(not _is_cash(c) for c in inline)
    underlier_filled = cash_filled = False
    for i, child in enumerate(parent.childTransactions):
        if _is_link_leg(child):
            if not inline_underlier and not underlier_filled:
                filled = underlier_filled = True
            elif not inline_cash and not cash_filled:
                filled = cash_filled = True
            else:
                filled = False
        elif _is_cash(child):
            filled = not cash_filled
            cash_filled = True
        else:
            filled = not underlier_filled
            underlier_filled = True
        if not filled:
            out.append(violation(f"{prefix}{CHILD_TRANSACTIONS}[{i}]", parent_id,
                                 f"{OPTION_EVENT_EXTRA_LEG}: option event {parent_id} already has its underlier "
                                 f"and cash legs; {_id_of(child.uuid)} is extra"))
    if not underlier_filled:
        out.append(violation(prefix + CHILD_TRANSACTIONS, parent_id,
                             f"{OPTION_EVENT_LEG_MISSING}: option event {parent_id} has no underlier leg"))
    if not cash_filled:
        out.append(violation(prefix + CHILD_TRANSACTIONS, parent_id,
                             f"{OPTION_EVENT_LEG_MISSING}: option event {parent_id} has no cash leg"))


def _is_link_leg(child: TransactionProto) -> bool:
    """A leg whose security is a link: the validator cannot tell whether it is cash."""
    return child.HasField("security") and child.security.is_link


def _add_paydown_violations(parent: TransactionProto, parent_id: Optional[UUID], prefix: str,
                            out: list[FieldViolationProto]) -> None:
    """LM-603: a PRINCIPAL_PAYDOWN has exactly one cash PRINCIPAL_PAYDOWN_OFFSET child with its quantity."""
    if parent.transaction_type != TransactionTypeProto.PRINCIPAL_PAYDOWN:
        return
    paydown_quantity = _quantity_or_none(parent)
    seen_offset = False
    first_offset_id: Optional[UUID] = None
    for i, child in enumerate(parent.childTransactions):
        if child.transaction_type != TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET:
            continue
        field = f"{prefix}{CHILD_TRANSACTIONS}[{i}]"
        child_id = _id_of(child.uuid)
        if seen_offset:
            out.append(violation(field, parent_id,
                                 f"{PAYDOWN_OFFSET_EXTRA}: paydown {parent_id} already has offset "
                                 f"{first_offset_id}; {child_id} is a second one"))
        else:
            seen_offset = True
            first_offset_id = child_id
        # A link offset is accepted: the validator cannot fetch it (not the _is_cash rule).
        if not child.HasField("security") or (not child.security.is_link and not _is_cash(child)):
            out.append(violation(f"{field}.{SECURITY}", parent_id,
                                 f"{PAYDOWN_OFFSET_NOT_CASH}: offset {child_id} of paydown {parent_id}"))
        if paydown_quantity is not None:
            offset_quantity = _quantity_or_none(child)
            if offset_quantity is None or offset_quantity != paydown_quantity:
                has = "no quantity" if offset_quantity is None else f"{offset_quantity:f}"
                out.append(violation(f"{field}.{QUANTITY}", parent_id,
                                     f"{PAYDOWN_OFFSET_QUANTITY}: offset {child_id} has {has}, "
                                     f"paydown {parent_id} has {paydown_quantity:f}"))
    if not seen_offset:
        out.append(violation(prefix + CHILD_TRANSACTIONS, parent_id,
                             f"{PAYDOWN_OFFSET_MISSING}: paydown {parent_id} has no PRINCIPAL_PAYDOWN_OFFSET child"))


def _quantity_or_none(proto: TransactionProto) -> Optional[Decimal]:
    """The transaction's quantity, or None when it is unset or not a valid decimal."""
    if not proto.HasField("quantity") or not is_decimal_set(proto.quantity):
        return None
    try:
        return decode_decimal(proto.quantity)
    except ModelValidationError:
        return None


def _add_price_violation(proto: TransactionProto, out: list[FieldViolationProto]) -> None:
    """LM-463: an inline trade price must have a price_type; a link price is never checked."""
    if not proto.HasField("price"):
        return
    price = proto.price
    if price.is_link:
        return
    # Raw number, so an unrecognised value is not rejected.
    if price.price_type == PriceTypeProto.UNKNOWN_PRICE_TYPE:
        out.append(violation(PRICE_PREFIX + price_rules.PRICE_TYPE,
                             _id_of(price.uuid),
                             UNKNOWN_TRADE_PRICE_TYPE))


def _is_cash(child: TransactionProto) -> bool:
    """Same test as Java Security.isCash() on an inline security; a link is not cash."""
    if not child.HasField("security"):
        return False
    security = child.security
    if security.is_link:
        return False
    return security.product_type == ProductTypeProto.CURRENCY or security.HasField("cash_details")


def _id_of(uuid: UUIDProto) -> Optional[UUID]:
    """The UUID, or None when it is unset (empty) or not 16 bytes."""
    if len(uuid.raw_uuid) != 16:
        return None
    return UUID(bytes=uuid.raw_uuid)
