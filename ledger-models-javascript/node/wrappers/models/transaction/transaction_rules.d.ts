import type { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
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
export declare const SECURITY_PREFIX = "security.";
export declare const CHILD_TRANSACTIONS = "child_transactions";
export declare const SECOND_CASH_CHILD = "second cash child";
export declare const DUPLICATE_CHILD_ID = "duplicate child id";
export declare const PRICE_PREFIX = "price.";
export declare const UNKNOWN_TRADE_PRICE_TYPE = "price_type is UNKNOWN_PRICE_TYPE on an inline trade price";
export declare const TRANSACTION_TYPE = "transaction_type";
export declare const QUANTITY = "quantity";
export declare const SECURITY = "security";
export declare const PAYDOWN_OFFSET_MISSING = "missing principal paydown offset";
export declare const PAYDOWN_OFFSET_EXTRA = "second principal paydown offset";
export declare const PAYDOWN_OFFSET_NOT_CASH = "principal paydown offset not on cash";
export declare const PAYDOWN_OFFSET_QUANTITY = "principal paydown offset quantity differs from the paydown";
/** Message when a cash child is asked for on an offset, the same in Java and JS. */
export declare const PAYDOWN_OFFSET_HAS_NO_CASH_CHILD = "a principal paydown offset is the cash child of a paydown; it has no cash child";
/** Field names and messages of the settlement lifecycle violations (LM-645), the same in every language. */
export declare const SETTLEMENT_DATE = "settlement_date";
export declare const SETTLEMENT_STATUS = "settlement_status";
export declare const IS_CANCELLED = "is_cancelled";
export declare const SETTLEMENT_DATE_REQUIRED = "settlement_date is required when settlement_status is PENDING or SETTLED";
export declare const FEE_NOT_CASH = "FEE is only allowed on a cash security";
export declare const SETTLED_TO_PENDING = "a SETTLED transaction cannot move back to PENDING";
export declare const CANCELLED_FROZEN = "a cancelled transaction cannot change its settlement_status or is_cancelled";
/** Message prefix for any other status move the proto comments do not allow, e.g. back to UNSPECIFIED. */
export declare const SETTLEMENT_STATUS_MOVE_NOT_ALLOWED = "settlement_status move not allowed";
/** Field name and message prefixes of the option event and position effect violations (LM-688), the same in every language. */
export declare const POSITION_EFFECT = "position_effect";
export declare const POSITION_EFFECT_OPEN_NOT_OPTION = "position_effect OPEN is only allowed on an option";
export declare const OPTION_EVENT_LEG_MISSING = "missing option event leg";
export declare const OPTION_EVENT_EXTRA_LEG = "extra option event leg";
export declare const OPTION_EXPIRY_HAS_CHILD = "an option expiry has no children";
/** Field name and message prefixes of the premium basis adjustment violations (LM-690), the same in every language. */
export declare const PREMIUM_BASIS_ADJUSTMENT = "premium_basis_adjustment";
export declare const PREMIUM_ADJUSTMENT_MISSING = "missing premium_basis_adjustment";
export declare const PREMIUM_ADJUSTMENT_NOT_ALLOWED = "premium_basis_adjustment is only allowed on an option event's underlier leg";
/** Field name, message and code of the trade-after-expiry violation (LM-687), the same in every language. */
export declare const TRADE_DATE = "trade_date";
export declare const TRADE_AFTER_EXPIRY = "trade_date is after the option's expiry_date";
export declare const OPTION_TRADE_AFTER_EXPIRY = "OPTION_TRADE_AFTER_EXPIRY";
/** Returns every field-level violation on this transaction, or an empty array when it is valid. */
export declare function validate(proto: TransactionProto): FieldViolationProto[];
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
export declare function validateTransition(prior: TransactionProto, next: TransactionProto): FieldViolationProto[];
/** Throws ModelValidationError carrying every violation if `validateTransition` finds any. */
export declare function requireValidTransition(prior: TransactionProto, next: TransactionProto): void;
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export declare function requireValid(proto: TransactionProto): void;
/** Same test as Java Security.isCash() on an inline security; a link is not cash. */
export declare function isCash(child: TransactionProto): boolean;
