import { PriceTypeProto } from '../../../fintekkers/models/price/price_type_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { PositionEffectProto } from '../../../fintekkers/models/transaction/position_effect_pb';
import { SettlementStatusProto } from '../../../fintekkers/models/transaction/settlement_status_pb';
import type { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import type { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import type { UUIDProto } from '../../../fintekkers/models/util/uuid_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { ModelValidationError, violation } from '../errors';
import { PRICE_TYPE } from '../price/price_rules';
import { isOption } from '../security/option_rules';
import { validate as validateSecurity } from '../security/security_rules';
import { decodeDecimal, isUnsetDecimal, toDecimalJs } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import type { Decimal } from 'decimal.js';

/**
 * Transaction input rules: JS counterpart of Java's TransactionRules
 * (docs/adr/typed-input-errors.md). Pure: proto in, violations out.
 *
 * The security rules run on an inline security, with field paths prefixed
 * `security.`. Child structure (LM-438) is checked at every level of
 * child_transactions: at most one cash child, and no two children with the
 * same UUID. Each violation is on `child_transactions[i]` (nested:
 * `child_transactions[1].child_transactions[0]`) and its object_id is the
 * UUID of the transaction that owns the list. A child with no UUID, or an
 * empty one, is never a duplicate. A child whose security is a link is not
 * counted as cash: hydrate it first.
 *
 * Trade price (LM-463): an inline `price` (not is_link) whose raw price_type
 * is UNKNOWN_PRICE_TYPE gives one violation on `price.price_type`, with
 * object_id the price's UUID. Every other value passes, including an
 * unrecognised number. A link price is never checked, and child
 * transactions' prices are not checked.
 *
 * Principal paydown shape (LM-603), checked on every PRINCIPAL_PAYDOWN at any
 * level: exactly one PRINCIPAL_PAYDOWN_OFFSET child, its cash inflow, on a
 * cash security, with the paydown's quantity (compared by value, so 100
 * equals 100.00). No offset child gives a violation on `child_transactions`;
 * each further offset one on `child_transactions[i]`; an offset with no
 * security, or an inline non-cash one, one on
 * `child_transactions[i].security`; an offset whose quantity is unset or
 * differs one on `child_transactions[i].quantity`. The quantity check is
 * skipped when the paydown's own quantity is unset. object_id is the
 * paydown's UUID. An offset whose security is a link is accepted: a separate
 * exemption from `isCash`, which counts a link as not cash, because a pure
 * validator cannot fetch it. A second inline-cash offset also gets the
 * second-cash-child violation on the same field, reported first.
 *
 * Settlement lifecycle (LM-645 in Java, ported in LM-646; see
 * docs/adr/cash_settlement_lifecycle.md): a top-level settlement_status of
 * PENDING or SETTLED with no settlement_date gives one violation on
 * `settlement_date`; UNSPECIFIED, unset and unrecognised numbers pass as
 * before. Exception (LM-676): a PENDING DEPOSIT with dividend_id set needs no
 * settlement_date, as a dividend's pay date may not be known yet; the same
 * row as SETTLED, or without dividend_id, still needs one. A FEE on an inline
 * non-cash security gives one violation on `security`; a link security is not
 * checked. `validateTransition` checks a
 * move from a stored transaction to its update. object_id is the
 * transaction's UUID. The field names and messages are Java's, character for
 * character.
 *
 * Option events (LM-688; see docs/adr/option_events_and_position_effect.md),
 * checked at every level. An OPTION_EXERCISE or OPTION_ASSIGNMENT has exactly
 * two children, directly on it: one underlier (non-cash) leg and one cash
 * leg, in either order. A missing leg gives one violation on
 * `child_transactions` (OPTION_EVENT_LEG_MISSING); each child past the one
 * underlier and the one cash leg one on `child_transactions[i]`
 * (OPTION_EVENT_EXTRA_LEG). A child whose security is a link fills whichever
 * slot the inline children leave open. An OPTION_EXPIRY has no children:
 * each one gives a violation on `child_transactions[i]`
 * (OPTION_EXPIRY_HAS_CHILD). object_id is the event's UUID.
 *
 * Position effect (LM-688): position_effect OPEN on an inline non-option
 * security gives one violation on `position_effect`, at every level: on a
 * child it is `child_transactions[i].position_effect` with object_id the
 * owner of the list, else the transaction's own UUID. CLOSE, unset and
 * unrecognised numbers pass, and so does OPEN on a link security, which the
 * service checks again once resolved.
 *
 * Premium basis adjustment (LM-690; see
 * docs/adr/option_events_and_position_effect.md), checked at every level.
 * premium_basis_adjustment is required on the underlier (inline non-cash) leg
 * of an OPTION_EXERCISE or OPTION_ASSIGNMENT, zero allowed: missing gives one
 * violation on `child_transactions[i].premium_basis_adjustment`
 * (PREMIUM_ADJUSTMENT_MISSING). It is refused on every other transaction: the
 * event's cash leg, any other child, and every top-level transaction
 * (PREMIUM_ADJUSTMENT_NOT_ALLOWED, on `premium_basis_adjustment`). A leg whose
 * security is a link is not checked. object_id is the owner of the list for a
 * child, else the transaction's own UUID.
 *
 * Trade after expiry (LM-687; see docs/adr/option_contract.md): a top-level
 * trade_date after the inline security's option_details.expiry_date gives one
 * violation on `trade_date`, code OPTION_TRADE_AFTER_EXPIRY, object_id the
 * transaction's UUID. A trade on expiry_date passes. The dates are compared as
 * calendar dates (year, month, day), never as JS `Date`s, so no time zone can
 * shift them. It is skipped when the security is a link or has no
 * option_details, or when either date is unset.
 *
 * The Transaction wrapper does not call
 * these rules, so stored rows that break them still load; writers call
 * `validate` / `requireValid` before sending.
 */

export const SECURITY_PREFIX = 'security.';
export const CHILD_TRANSACTIONS = 'child_transactions';
export const SECOND_CASH_CHILD = 'second cash child';
export const DUPLICATE_CHILD_ID = 'duplicate child id';
export const PRICE_PREFIX = 'price.';
export const UNKNOWN_TRADE_PRICE_TYPE = 'price_type is UNKNOWN_PRICE_TYPE on an inline trade price';
export const TRANSACTION_TYPE = 'transaction_type';
export const QUANTITY = 'quantity';
export const SECURITY = 'security';
export const PAYDOWN_OFFSET_MISSING = 'missing principal paydown offset';
export const PAYDOWN_OFFSET_EXTRA = 'second principal paydown offset';
export const PAYDOWN_OFFSET_NOT_CASH = 'principal paydown offset not on cash';
export const PAYDOWN_OFFSET_QUANTITY = 'principal paydown offset quantity differs from the paydown';
/** Message when a cash child is asked for on an offset, the same in Java and JS. */
export const PAYDOWN_OFFSET_HAS_NO_CASH_CHILD =
    'a principal paydown offset is the cash child of a paydown; it has no cash child';
/** Field names and messages of the settlement lifecycle violations (LM-645), the same in every language. */
export const SETTLEMENT_DATE = 'settlement_date';
export const SETTLEMENT_STATUS = 'settlement_status';
export const IS_CANCELLED = 'is_cancelled';
export const SETTLEMENT_DATE_REQUIRED = 'settlement_date is required when settlement_status is PENDING or SETTLED';
export const FEE_NOT_CASH = 'FEE is only allowed on a cash security';
export const SETTLED_TO_PENDING = 'a SETTLED transaction cannot move back to PENDING';
export const CANCELLED_FROZEN = 'a cancelled transaction cannot change its settlement_status or is_cancelled';
/** Message prefix for any other status move the proto comments do not allow, e.g. back to UNSPECIFIED. */
export const SETTLEMENT_STATUS_MOVE_NOT_ALLOWED = 'settlement_status move not allowed';
/** Field name and message prefixes of the option event and position effect violations (LM-688), the same in every language. */
export const POSITION_EFFECT = 'position_effect';
export const POSITION_EFFECT_OPEN_NOT_OPTION = 'position_effect OPEN is only allowed on an option';
export const OPTION_EVENT_LEG_MISSING = 'missing option event leg';
export const OPTION_EVENT_EXTRA_LEG = 'extra option event leg';
export const OPTION_EXPIRY_HAS_CHILD = 'an option expiry has no children';
/** Field name and message prefixes of the premium basis adjustment violations (LM-690), the same in every language. */
export const PREMIUM_BASIS_ADJUSTMENT = 'premium_basis_adjustment';
export const PREMIUM_ADJUSTMENT_MISSING = 'missing premium_basis_adjustment';
export const PREMIUM_ADJUSTMENT_NOT_ALLOWED = "premium_basis_adjustment is only allowed on an option event's underlier leg";
/** Field name, message and code of the trade-after-expiry violation (LM-687), the same in every language. */
export const TRADE_DATE = 'trade_date';
export const TRADE_AFTER_EXPIRY = "trade_date is after the option's expiry_date";
export const OPTION_TRADE_AFTER_EXPIRY = 'OPTION_TRADE_AFTER_EXPIRY';

/** Returns every field-level violation on this transaction, or an empty array when it is valid. */
export function validate(proto: TransactionProto): FieldViolationProto[] {
    const out: FieldViolationProto[] = [];
    const security = proto.getSecurity();
    if (security) {
        for (const v of validateSecurity(security)) {
            const prefixed = v.cloneMessage();
            prefixed.setField(SECURITY_PREFIX + v.getField());
            out.push(prefixed);
        }
    }
    addPositionEffectViolation(proto, POSITION_EFFECT, idOf(proto.getUuid()), out);
    if (proto.hasPremiumBasisAdjustment()) {
        const id = idOf(proto.getUuid());
        out.push(violation(PREMIUM_BASIS_ADJUSTMENT, id,
            `${PREMIUM_ADJUSTMENT_NOT_ALLOWED}: transaction ${display(id)} is not an option event leg`));
    }
    addChildViolations(proto, '', out);
    addPriceViolation(proto, out);
    addSettlementDateViolation(proto, out);
    addFeeViolation(proto, out);
    addTradeAfterExpiryViolation(proto, out);
    return out;
}

/**
 * Field-level violations for moving a stored transaction from `prior` to
 * `next`; empty when the move is allowed. Same rules and order as Java
 * TransactionRules.validateTransition: nothing leaves cancelled (checked
 * first), SETTLED never moves back to PENDING, and the only other status
 * changes allowed are UNSPECIFIED to PENDING or SETTLED, and PENDING to
 * SETTLED. Keeping the status and changing settlement_date is allowed. It
 * does not call `validate`; callers run both. object_id is `next`'s UUID, or
 * `prior`'s when `next` has none.
 */
export function validateTransition(prior: TransactionProto, next: TransactionProto): FieldViolationProto[] {
    const id = idOf(next.getUuid()) ?? idOf(prior.getUuid());
    const out: FieldViolationProto[] = [];
    // Raw numbers, so an unrecognised value is compared as Java compares it.
    const from = prior.getSettlementStatus();
    const to = next.getSettlementStatus();
    if (prior.getIsCancelled()) {
        if (!next.getIsCancelled()) out.push(violation(IS_CANCELLED, id, CANCELLED_FROZEN));
        if (from !== to) out.push(violation(SETTLEMENT_STATUS, id, CANCELLED_FROZEN));
        return out;
    }
    if (from === to) return out;
    if (from === SettlementStatusProto.SETTLED && to === SettlementStatusProto.PENDING) {
        out.push(violation(SETTLEMENT_STATUS, id, SETTLED_TO_PENDING));
    } else if (!isAllowedStatusMove(from, to)) {
        out.push(violation(SETTLEMENT_STATUS, id,
            `${SETTLEMENT_STATUS_MOVE_NOT_ALLOWED}: ${statusName(from)} -> ${statusName(to)}`));
    }
    return out;
}

/** Throws ModelValidationError carrying every violation if `validateTransition` finds any. */
export function requireValidTransition(prior: TransactionProto, next: TransactionProto): void {
    const violations = validateTransition(prior, next);
    if (violations.length > 0) throw new ModelValidationError(violations);
}

/** A status change the proto comments allow: UNSPECIFIED to PENDING or SETTLED, and PENDING to SETTLED. */
function isAllowedStatusMove(from: number, to: number): boolean {
    if (from === SettlementStatusProto.UNSPECIFIED) {
        return to === SettlementStatusProto.PENDING || to === SettlementStatusProto.SETTLED;
    }
    return from === SettlementStatusProto.PENDING && to === SettlementStatusProto.SETTLED;
}

/** The enum name, or the number when this build does not know it (as Java). */
function statusName(value: number): string {
    const name = Object.keys(SettlementStatusProto).find(
        k => SettlementStatusProto[k as keyof typeof SettlementStatusProto] === value);
    return name ?? String(value);
}

/**
 * LM-645: PENDING and SETTLED need a settlement_date. Top level only: cash children copy the parent's.
 * LM-676: a PENDING DEPOSIT with dividend_id set is exempt, as the dividend's pay date may not be known yet.
 */
function addSettlementDateViolation(proto: TransactionProto, out: FieldViolationProto[]): void {
    const status = proto.getSettlementStatus();
    if (status !== SettlementStatusProto.PENDING && status !== SettlementStatusProto.SETTLED) return;
    if (proto.hasSettlementDate()) return;
    if (isPendingDividendCredit(proto)) return;
    out.push(violation(SETTLEMENT_DATE, idOf(proto.getUuid()), SETTLEMENT_DATE_REQUIRED));
}

/** LM-676: a PENDING DEPOSIT linked to a dividend, the credit before the dividend's pay date is known. */
function isPendingDividendCredit(proto: TransactionProto): boolean {
    return proto.getSettlementStatus() === SettlementStatusProto.PENDING
        && proto.getTransactionType() === TransactionTypeProto.DEPOSIT
        && proto.hasDividendId();
}

/** LM-645: a FEE is booked on cash. A link security is not checked, as it cannot be fetched here. */
function addFeeViolation(proto: TransactionProto, out: FieldViolationProto[]): void {
    if (proto.getTransactionType() !== TransactionTypeProto.FEE) return;
    const security = proto.getSecurity();
    if (!security || security.getIsLink() || isCash(proto)) return;
    out.push(violation(SECURITY, idOf(proto.getUuid()), FEE_NOT_CASH));
}

/**
 * LM-687: no trade after the option's expiry_date. A link security is not checked, as it cannot be
 * fetched here; dates are compared as calendar dates, never as timestamps.
 */
function addTradeAfterExpiryViolation(proto: TransactionProto, out: FieldViolationProto[]): void {
    const security = proto.getSecurity();
    if (!security || security.getIsLink() || !security.hasOptionDetails()) return;
    const expiry = security.getOptionDetails()?.getExpiryDate();
    const trade = proto.getTradeDate();
    if (!expiry || !trade) return;
    if (compareDates(trade, expiry) <= 0) return;
    out.push(violation(TRADE_DATE, idOf(proto.getUuid()), TRADE_AFTER_EXPIRY, OPTION_TRADE_AFTER_EXPIRY));
}

/** Calendar order of two dates by year, then month, then day. */
function compareDates(a: LocalDateProto, b: LocalDateProto): number {
    return (a.getYear() - b.getYear()) || (a.getMonth() - b.getMonth()) || (a.getDay() - b.getDay());
}

/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export function requireValid(proto: TransactionProto): void {
    const violations = validate(proto);
    if (violations.length > 0) throw new ModelValidationError(violations);
}

function addChildViolations(parent: TransactionProto, prefix: string, out: FieldViolationProto[]): void {
    const parentId = idOf(parent.getUuid());
    let seenCash = false;
    let firstCashId: UUID | undefined;
    const seenIds = new Set<string>();
    parent.getChildtransactionsList().forEach((child, i) => {
        const field = `${prefix}${CHILD_TRANSACTIONS}[${i}]`;
        const childId = idOf(child.getUuid());
        if (isCash(child)) {
            if (seenCash) {
                out.push(violation(field, parentId,
                    `${SECOND_CASH_CHILD}: transaction ${display(parentId)} already has cash child `
                    + `${display(firstCashId)}; ${display(childId)} is a second one`));
            } else {
                seenCash = true;
                firstCashId = childId;
            }
        }
        if (childId) {
            const key = childId.toString();
            if (seenIds.has(key)) {
                out.push(violation(field, parentId,
                    `${DUPLICATE_CHILD_ID}: transaction ${display(parentId)} already has a child with id ${key}`));
            }
            seenIds.add(key);
        }
        addPositionEffectViolation(child, `${field}.${POSITION_EFFECT}`, parentId, out);
        addPremiumAdjustmentViolation(parent, child, `${field}.${PREMIUM_BASIS_ADJUSTMENT}`, parentId, out);
        addChildViolations(child, `${field}.`, out);
    });
    addPaydownViolations(parent, parentId, prefix, out);
    addOptionEventViolations(parent, parentId, prefix, out);
}

/** LM-688: OPEN is how a position goes short, and only an option can be short. A link is not checked. */
function addPositionEffectViolation(proto: TransactionProto, field: string, objectId: UUID | undefined,
                                    out: FieldViolationProto[]): void {
    if (proto.getPositionEffect() !== PositionEffectProto.OPEN) return;
    const security = proto.getSecurity();
    if (!security || security.getIsLink() || isOption(security)) return;
    out.push(violation(field, objectId,
        `${POSITION_EFFECT_OPEN_NOT_OPTION}: transaction ${display(idOf(proto.getUuid()))} is not on an option`));
}

/**
 * LM-690: an option event's underlier leg carries premium_basis_adjustment (zero allowed); no other child
 * does. A link leg is not checked, as the validator cannot tell whether it is cash.
 */
function addPremiumAdjustmentViolation(parent: TransactionProto, child: TransactionProto, field: string,
                                       parentId: UUID | undefined, out: FieldViolationProto[]): void {
    const type = parent.getTransactionType();
    const optionEvent = type === TransactionTypeProto.OPTION_EXERCISE || type === TransactionTypeProto.OPTION_ASSIGNMENT;
    if (optionEvent && isLinkLeg(child)) return;
    const childId = idOf(child.getUuid());
    if (optionEvent && !isCash(child)) {
        if (!child.hasPremiumBasisAdjustment()) {
            out.push(violation(field, parentId, `${PREMIUM_ADJUSTMENT_MISSING}: underlier leg ${display(childId)}`
                + ` of option event ${display(parentId)} has none`));
        }
    } else if (child.hasPremiumBasisAdjustment()) {
        out.push(violation(field, parentId,
            `${PREMIUM_ADJUSTMENT_NOT_ALLOWED}: transaction ${display(childId)} is not an option event's underlier leg`));
    }
}

/**
 * LM-688: an exercise or assignment has one underlier leg and one cash leg, in either order; an expiry has
 * no children. A link leg fills whichever slot the inline legs leave open.
 */
function addOptionEventViolations(parent: TransactionProto, parentId: UUID | undefined, prefix: string,
                                  out: FieldViolationProto[]): void {
    const type = parent.getTransactionType();
    const children = parent.getChildtransactionsList();
    if (type === TransactionTypeProto.OPTION_EXPIRY) {
        children.forEach((child, i) => {
            out.push(violation(`${prefix}${CHILD_TRANSACTIONS}[${i}]`, parentId,
                `${OPTION_EXPIRY_HAS_CHILD}: expiry ${display(parentId)} has child ${display(idOf(child.getUuid()))}`));
        });
        return;
    }
    if (type !== TransactionTypeProto.OPTION_EXERCISE && type !== TransactionTypeProto.OPTION_ASSIGNMENT) return;
    const inline = children.filter(c => !isLinkLeg(c));
    const inlineCash = inline.some(isCash);
    const inlineUnderlier = inline.some(c => !isCash(c));
    let underlierFilled = false;
    let cashFilled = false;
    children.forEach((child, i) => {
        let filled: boolean;
        if (isLinkLeg(child)) {
            if (!inlineUnderlier && !underlierFilled) filled = underlierFilled = true;
            else if (!inlineCash && !cashFilled) filled = cashFilled = true;
            else filled = false;
        } else if (isCash(child)) {
            filled = !cashFilled;
            cashFilled = true;
        } else {
            filled = !underlierFilled;
            underlierFilled = true;
        }
        if (!filled) {
            out.push(violation(`${prefix}${CHILD_TRANSACTIONS}[${i}]`, parentId,
                `${OPTION_EVENT_EXTRA_LEG}: option event ${display(parentId)} already has its underlier and cash `
                + `legs; ${display(idOf(child.getUuid()))} is extra`));
        }
    });
    if (!underlierFilled) {
        out.push(violation(prefix + CHILD_TRANSACTIONS, parentId,
            `${OPTION_EVENT_LEG_MISSING}: option event ${display(parentId)} has no underlier leg`));
    }
    if (!cashFilled) {
        out.push(violation(prefix + CHILD_TRANSACTIONS, parentId,
            `${OPTION_EVENT_LEG_MISSING}: option event ${display(parentId)} has no cash leg`));
    }
}

/** A leg whose security is a link: the validator cannot tell whether it is cash. */
function isLinkLeg(child: TransactionProto): boolean {
    return child.getSecurity()?.getIsLink() === true;
}

/** LM-603: a PRINCIPAL_PAYDOWN has exactly one cash PRINCIPAL_PAYDOWN_OFFSET child with its quantity. */
function addPaydownViolations(parent: TransactionProto, parentId: UUID | undefined, prefix: string,
                              out: FieldViolationProto[]): void {
    if (parent.getTransactionType() !== TransactionTypeProto.PRINCIPAL_PAYDOWN) return;
    const paydownQuantity = quantityOrUndefined(parent);
    let seenOffset = false;
    let firstOffsetId: UUID | undefined;
    parent.getChildtransactionsList().forEach((child, i) => {
        if (child.getTransactionType() !== TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET) return;
        const field = `${prefix}${CHILD_TRANSACTIONS}[${i}]`;
        const childId = idOf(child.getUuid());
        if (seenOffset) {
            out.push(violation(field, parentId,
                `${PAYDOWN_OFFSET_EXTRA}: paydown ${display(parentId)} already has offset `
                + `${display(firstOffsetId)}; ${display(childId)} is a second one`));
        } else {
            seenOffset = true;
            firstOffsetId = childId;
        }
        // A link offset is accepted: the validator cannot fetch it (not the isCash rule).
        const security = child.getSecurity();
        if (!security || (!security.getIsLink() && !isCash(child))) {
            out.push(violation(`${field}.${SECURITY}`, parentId,
                `${PAYDOWN_OFFSET_NOT_CASH}: offset ${display(childId)} of paydown ${display(parentId)}`));
        }
        if (paydownQuantity !== undefined) {
            const offsetQuantity = quantityOrUndefined(child);
            if (offsetQuantity === undefined || !offsetQuantity.equals(paydownQuantity)) {
                const has = offsetQuantity === undefined ? 'no quantity' : offsetQuantity.toFixed();
                out.push(violation(`${field}.${QUANTITY}`, parentId,
                    `${PAYDOWN_OFFSET_QUANTITY}: offset ${display(childId)} has ${has}, `
                    + `paydown ${display(parentId)} has ${paydownQuantity.toFixed()}`));
            }
        }
    });
    if (!seenOffset) {
        out.push(violation(prefix + CHILD_TRANSACTIONS, parentId,
            `${PAYDOWN_OFFSET_MISSING}: paydown ${display(parentId)} has no PRINCIPAL_PAYDOWN_OFFSET child`));
    }
}

/** The transaction's quantity, or undefined when it is unset or not a valid decimal. */
function quantityOrUndefined(proto: TransactionProto): Decimal | undefined {
    const raw = proto.getQuantity();
    if (!raw || isUnsetDecimal(raw)) return undefined;
    try {
        return toDecimalJs(decodeDecimal(raw));
    } catch (e) {
        if (e instanceof ModelValidationError) return undefined;
        throw e;
    }
}

/** LM-463: an inline trade price must have a price_type; a link price is never checked. */
function addPriceViolation(proto: TransactionProto, out: FieldViolationProto[]): void {
    const price = proto.getPrice();
    if (!price || price.getIsLink()) return;
    // Raw number, so an unrecognised value is not rejected.
    if (price.getPriceType() === PriceTypeProto.UNKNOWN_PRICE_TYPE) {
        out.push(violation(PRICE_PREFIX + PRICE_TYPE, idOf(price.getUuid()), UNKNOWN_TRADE_PRICE_TYPE));
    }
}

/** Same test as Java Security.isCash() on an inline security; a link is not cash. */
export function isCash(child: TransactionProto): boolean {
    const security = child.getSecurity();
    if (!security || security.getIsLink()) return false;
    return security.getProductType() === ProductTypeProto.CURRENCY || security.hasCashDetails();
}

/** The UUID, or undefined when it is unset or not 16 bytes. */
function idOf(uuid: UUIDProto | undefined): UUID | undefined {
    const raw = uuid?.getRawUuid_asU8();
    return raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
}

function display(id: UUID | undefined): string {
    return id ? id.toString() : 'null';
}
