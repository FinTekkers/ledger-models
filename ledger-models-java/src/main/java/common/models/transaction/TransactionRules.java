package common.models.transaction;

import common.models.errors.InvalidDecimalException;
import common.models.errors.ModelValidationException;
import common.models.price.PriceRules;
import common.models.security.OptionRules;
import common.models.security.SecurityRules;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.PositionEffectProto;
import fintekkers.models.transaction.SettlementStatusProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.models.util.Uuid.UUIDProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Field-level input rules for a transaction (LM-255). The shared
 * {@link SecurityRules} apply to the transaction's inline security, with
 * field paths prefixed {@code security.}; {@code object_id} stays the
 * security's UUID.
 *
 * <p>Child structure (LM-438), checked at every level of
 * {@code child_transactions}: at most one cash child, and no two children with
 * the same UUID. Each violation is on {@code child_transactions[i]} (nested:
 * {@code child_transactions[1].child_transactions[0]}) and its
 * {@code object_id} is the UUID of the transaction that owns the list. A child
 * with no UUID, or an empty one, is never a duplicate. The parent link is not
 * in the proto, so {@link Transaction#addChildTransaction} checks it instead.
 *
 * <p>Trade price (LM-463): an inline {@code price} (not {@code is_link})
 * whose raw {@code price_type} is {@code UNKNOWN_PRICE_TYPE} gives one
 * violation on {@code price.price_type}, with {@code object_id} the price's
 * UUID. Every other value passes, including an unrecognised number. A link
 * price is never checked, and child transactions' prices are not checked.
 *
 * <p>Principal paydown shape (LM-603), checked on every {@code PRINCIPAL_PAYDOWN}
 * at any level: exactly one {@code PRINCIPAL_PAYDOWN_OFFSET} child, its cash
 * inflow, on a cash security, with the paydown's quantity (compared by value,
 * so 100 equals 100.00). No offset child gives a violation on
 * {@code child_transactions}; each further offset one on
 * {@code child_transactions[i]}; an offset with no security, or an inline
 * non-cash one, one on {@code child_transactions[i].security}; an offset whose
 * quantity is unset or differs one on {@code child_transactions[i].quantity}.
 * The quantity check is skipped when the paydown's own quantity is unset.
 * {@code object_id} is the paydown's UUID. An offset whose security is a link
 * is accepted: this is a separate exemption from {@code isCash}, which counts
 * a link as not cash, because a pure validator cannot fetch it. A second
 * inline-cash offset also gets the {@link #SECOND_CASH_CHILD} violation on the
 * same field, reported first.
 *
 * <p>Settlement lifecycle (LM-645; see docs/adr/cash_settlement_lifecycle.md):
 * a top-level {@code settlement_status} of {@code PENDING} or {@code SETTLED}
 * with no {@code settlement_date} gives one violation on
 * {@code settlement_date}; {@code UNSPECIFIED}, unset and unrecognised numbers
 * pass as before. Exception (LM-676): a {@code PENDING} {@code DEPOSIT} with
 * {@code dividend_id} set needs no {@code settlement_date}, as a dividend's pay
 * date may not be known yet; the same row as {@code SETTLED}, or without
 * {@code dividend_id}, still needs one. A {@code FEE} on an inline non-cash
 * security gives one violation on {@code security}. {@link #validateTransition} checks a move
 * from a stored transaction to its update. {@code object_id} is the
 * transaction's UUID.
 *
 * <p>Option events (LM-688; see docs/adr/option_events_and_position_effect.md), checked at every level. An
 * {@code OPTION_EXERCISE} or {@code OPTION_ASSIGNMENT} has exactly two children, directly on it: one underlier
 * (non-cash) leg and one cash leg, in either order. A missing leg gives one violation on
 * {@code child_transactions} ({@link #OPTION_EVENT_LEG_MISSING}); each child past the one underlier and the
 * one cash leg one on {@code child_transactions[i]} ({@link #OPTION_EVENT_EXTRA_LEG}). A child whose security
 * is a link fills whichever slot the inline children leave open, as the validator cannot fetch it. A second
 * inline-cash leg also gets the {@link #SECOND_CASH_CHILD} violation, reported first. An {@code OPTION_EXPIRY}
 * has no children: each one gives a violation on {@code child_transactions[i]}
 * ({@link #OPTION_EXPIRY_HAS_CHILD}). {@code object_id} is the event's UUID.
 *
 * <p>Position effect (LM-688): {@code position_effect = OPEN} on an inline non-option security gives one
 * violation on {@code position_effect} ({@link #POSITION_EFFECT_OPEN_NOT_OPTION}), at every level: on a child
 * it is {@code child_transactions[i].position_effect} with {@code object_id} the owner of the list, else the
 * transaction's own UUID. {@code CLOSE}, unset and unrecognised numbers pass, and so does {@code OPEN} on a
 * link security, which the service checks again once resolved.
 *
 * <p>Premium basis adjustment (LM-690; see docs/adr/option_events_and_position_effect.md), checked at every
 * level. {@code premium_basis_adjustment} is required on the underlier (inline non-cash) leg of an
 * {@code OPTION_EXERCISE} or {@code OPTION_ASSIGNMENT}, zero allowed: missing gives one violation on
 * {@code child_transactions[i].premium_basis_adjustment} ({@link #PREMIUM_ADJUSTMENT_MISSING}). It is refused on
 * every other transaction: the event's cash leg, any other child, and every top-level transaction
 * ({@link #PREMIUM_ADJUSTMENT_NOT_ALLOWED}, on {@code premium_basis_adjustment}). A leg whose security is a link
 * is not checked. {@code object_id} is the owner of the list for a child, else the transaction's own UUID.
 *
 * <p>Trade after expiry (LM-687; see docs/adr/option_contract.md): a top-level
 * {@code trade_date} after the inline security's {@code option_details.expiry_date}
 * gives one violation on {@code trade_date}, code {@link #OPTION_TRADE_AFTER_EXPIRY},
 * {@code object_id} the transaction's UUID. A trade on expiry_date passes. The dates
 * are compared as calendar dates (year, month, day). It is skipped when the security
 * is a link or has no option_details, or when either date is unset.
 *
 * <p>Pure: a link security is not fetched, so it yields no violations and a
 * child whose security is a link is not counted as cash. Hydrate the
 * transaction first to have its security checked.
 */
public final class TransactionRules {
    public static final String SECURITY_PREFIX = "security.";
    public static final String CHILD_TRANSACTIONS = "child_transactions";
    /** Message prefix of the second-cash-child violation, the same in every language. */
    public static final String SECOND_CASH_CHILD = "second cash child";
    /** Message prefix of the repeated-child-ID violation, the same in every language. */
    public static final String DUPLICATE_CHILD_ID = "duplicate child id";
    /** Field-path prefix for the trade price's violations (LM-463). */
    public static final String PRICE_PREFIX = "price.";
    /** Message of the unknown-trade-price-type violation, the same in every language. */
    public static final String UNKNOWN_TRADE_PRICE_TYPE = "price_type is UNKNOWN_PRICE_TYPE on an inline trade price";

    /** Field name of the transaction type, for violations on it. */
    public static final String TRANSACTION_TYPE = "transaction_type";
    /** Field name of the quantity, for violations on it. */
    public static final String QUANTITY = "quantity";
    /** Field name of the security, for violations on it. */
    public static final String SECURITY = "security";
    /** Message prefix of the principal paydown shape violations (LM-603), the same in every language. */
    public static final String PAYDOWN_OFFSET_MISSING = "missing principal paydown offset";
    public static final String PAYDOWN_OFFSET_EXTRA = "second principal paydown offset";
    public static final String PAYDOWN_OFFSET_NOT_CASH = "principal paydown offset not on cash";
    public static final String PAYDOWN_OFFSET_QUANTITY = "principal paydown offset quantity differs from the paydown";
    /** Message when a cash child is asked for on an offset, the same in Java and JS. */
    public static final String PAYDOWN_OFFSET_HAS_NO_CASH_CHILD =
            "a principal paydown offset is the cash child of a paydown; it has no cash child";

    /** Field names and messages of the settlement lifecycle violations (LM-645), the same in every language. */
    public static final String SETTLEMENT_DATE = "settlement_date";
    public static final String SETTLEMENT_STATUS = "settlement_status";
    public static final String IS_CANCELLED = "is_cancelled";
    public static final String SETTLEMENT_DATE_REQUIRED =
            "settlement_date is required when settlement_status is PENDING or SETTLED";
    public static final String FEE_NOT_CASH = "FEE is only allowed on a cash security";
    public static final String SETTLED_TO_PENDING = "a SETTLED transaction cannot move back to PENDING";
    public static final String CANCELLED_FROZEN =
            "a cancelled transaction cannot change its settlement_status or is_cancelled";
    /** Message prefix for any other status move the proto comments do not allow, e.g. back to UNSPECIFIED. */
    public static final String SETTLEMENT_STATUS_MOVE_NOT_ALLOWED = "settlement_status move not allowed";
    /** Field name and message prefixes of the option event and position effect violations (LM-688), the same in every language. */
    public static final String POSITION_EFFECT = "position_effect";
    public static final String POSITION_EFFECT_OPEN_NOT_OPTION = "position_effect OPEN is only allowed on an option";
    public static final String OPTION_EVENT_LEG_MISSING = "missing option event leg";
    public static final String OPTION_EVENT_EXTRA_LEG = "extra option event leg";
    public static final String OPTION_EXPIRY_HAS_CHILD = "an option expiry has no children";
    /** Field name and message prefixes of the premium basis adjustment violations (LM-690), the same in every language. */
    public static final String PREMIUM_BASIS_ADJUSTMENT = "premium_basis_adjustment";
    public static final String PREMIUM_ADJUSTMENT_MISSING = "missing premium_basis_adjustment";
    public static final String PREMIUM_ADJUSTMENT_NOT_ALLOWED =
            "premium_basis_adjustment is only allowed on an option event's underlier leg";
    /** Message prefix when a transaction type has no cash child rule, the same in Java and JS. */
    public static final String NO_CASH_CHILD_RULE = "no cash child rule for";
    /** Field name, message and code of the trade-after-expiry violation (LM-687), the same in every language. */
    public static final String TRADE_DATE = "trade_date";
    public static final String TRADE_AFTER_EXPIRY = "trade_date is after the option's expiry_date";
    public static final String OPTION_TRADE_AFTER_EXPIRY = "OPTION_TRADE_AFTER_EXPIRY";

    private TransactionRules() {}

    /** Returns every field-level violation on this transaction, or an empty list when it is valid. */
    public static List<FieldViolationProto> validate(TransactionProto proto) {
        Objects.requireNonNull(proto, "TransactionProto must not be null");
        List<FieldViolationProto> out = new ArrayList<>();
        if (proto.hasSecurity()) {
            for (FieldViolationProto v : SecurityRules.validate(proto.getSecurity())) {
                out.add(v.toBuilder().setField(SECURITY_PREFIX + v.getField()).build());
            }
        }
        addPositionEffectViolation(proto, POSITION_EFFECT, idOf(proto.hasUuid() ? proto.getUuid() : null), out);
        if (proto.hasPremiumBasisAdjustment()) {
            UUID id = idOf(proto.hasUuid() ? proto.getUuid() : null);
            out.add(ModelValidationException.violation(PREMIUM_BASIS_ADJUSTMENT, id,
                    PREMIUM_ADJUSTMENT_NOT_ALLOWED + ": transaction " + id + " is not an option event leg"));
        }
        addChildViolations(proto, "", out);
        addPriceViolation(proto, out);
        addSettlementDateViolation(proto, out);
        addFeeViolation(proto, out);
        addTradeAfterExpiryViolation(proto, out);
        return out;
    }

    /**
     * Field-level violations for moving a stored transaction from {@code prior} to {@code next}; empty when the
     * move is allowed. It follows the lifecycle in settlement_status.proto: PENDING may move to SETTLED, PENDING
     * or SETTLED may be cancelled, nothing moves back to PENDING and nothing leaves cancelled. UNSPECIFIED may
     * move to PENDING or SETTLED, as rows do today. Where the comments are silent the move is refused: back to
     * UNSPECIFIED, to or from an unrecognised number. Keeping the status and changing {@code settlement_date}
     * is allowed. It does not call {@link #validate}; callers run both. {@code object_id} is {@code next}'s UUID,
     * or {@code prior}'s when {@code next} has none.
     */
    public static List<FieldViolationProto> validateTransition(TransactionProto prior, TransactionProto next) {
        Objects.requireNonNull(prior, "prior TransactionProto must not be null");
        Objects.requireNonNull(next, "next TransactionProto must not be null");
        UUID id = idOf(next.hasUuid() ? next.getUuid() : null);
        if (id == null) id = idOf(prior.hasUuid() ? prior.getUuid() : null);
        List<FieldViolationProto> out = new ArrayList<>();
        int from = prior.getSettlementStatusValue();
        int to = next.getSettlementStatusValue();
        // Cancelled is frozen. These rules run first, so the UNSPECIFIED-may-move rule below never lets a
        // cancelled transaction change.
        if (prior.getIsCancelled()) {
            if (!next.getIsCancelled()) out.add(ModelValidationException.violation(IS_CANCELLED, id, CANCELLED_FROZEN));
            if (from != to) out.add(ModelValidationException.violation(SETTLEMENT_STATUS, id, CANCELLED_FROZEN));
            return out;
        }
        if (from == to) return out;
        if (from == SettlementStatusProto.SETTLED_VALUE && to == SettlementStatusProto.PENDING_VALUE) {
            out.add(ModelValidationException.violation(SETTLEMENT_STATUS, id, SETTLED_TO_PENDING));
        } else if (!isAllowedStatusMove(from, to)) {
            out.add(ModelValidationException.violation(SETTLEMENT_STATUS, id, SETTLEMENT_STATUS_MOVE_NOT_ALLOWED
                    + ": " + statusName(from) + " -> " + statusName(to)));
        }
        return out;
    }

    /** Throws {@link ModelValidationException} carrying every violation if {@link #validateTransition} finds any. */
    public static void requireValidTransition(TransactionProto prior, TransactionProto next) {
        List<FieldViolationProto> violations = validateTransition(prior, next);
        if (!violations.isEmpty()) throw new ModelValidationException(violations);
    }

    /** A status change the proto comments allow: UNSPECIFIED to PENDING or SETTLED, and PENDING to SETTLED. */
    private static boolean isAllowedStatusMove(int from, int to) {
        if (from == SettlementStatusProto.UNSPECIFIED_VALUE) {
            return to == SettlementStatusProto.PENDING_VALUE || to == SettlementStatusProto.SETTLED_VALUE;
        }
        return from == SettlementStatusProto.PENDING_VALUE && to == SettlementStatusProto.SETTLED_VALUE;
    }

    private static String statusName(int value) {
        SettlementStatusProto status = SettlementStatusProto.forNumber(value);
        return status != null ? status.name() : String.valueOf(value);
    }

    /**
     * LM-645: PENDING and SETTLED need a settlement_date. Top level only: cash children copy the parent's.
     * LM-676: a PENDING DEPOSIT with dividend_id set is exempt, as the dividend's pay date may not be known yet.
     */
    private static void addSettlementDateViolation(TransactionProto proto, List<FieldViolationProto> out) {
        int status = proto.getSettlementStatusValue();
        if (status != SettlementStatusProto.PENDING_VALUE && status != SettlementStatusProto.SETTLED_VALUE) return;
        if (proto.hasSettlementDate()) return;
        if (isPendingDividendCredit(proto)) return;
        out.add(ModelValidationException.violation(SETTLEMENT_DATE,
                idOf(proto.hasUuid() ? proto.getUuid() : null), SETTLEMENT_DATE_REQUIRED));
    }

    /** LM-676: a PENDING DEPOSIT linked to a dividend, the credit before the dividend's pay date is known. */
    private static boolean isPendingDividendCredit(TransactionProto proto) {
        return proto.getSettlementStatusValue() == SettlementStatusProto.PENDING_VALUE
                && proto.getTransactionTypeValue() == TransactionTypeProto.DEPOSIT_VALUE
                && proto.hasDividendId();
    }

    /** LM-645: a FEE is booked on cash. A link security is not checked, as it cannot be fetched here. */
    private static void addFeeViolation(TransactionProto proto, List<FieldViolationProto> out) {
        if (proto.getTransactionTypeValue() != TransactionTypeProto.FEE_VALUE) return;
        if (!proto.hasSecurity() || proto.getSecurity().getIsLink() || isCash(proto)) return;
        out.add(ModelValidationException.violation(SECURITY,
                idOf(proto.hasUuid() ? proto.getUuid() : null), FEE_NOT_CASH));
    }

    /**
     * LM-687: no trade after the option's expiry_date. A link security is not checked, as it cannot be
     * fetched here; dates are compared as calendar dates, never as timestamps.
     */
    private static void addTradeAfterExpiryViolation(TransactionProto proto, List<FieldViolationProto> out) {
        if (!proto.hasSecurity() || proto.getSecurity().getIsLink() || !proto.getSecurity().hasOptionDetails()) return;
        OptionDetailsProto option = proto.getSecurity().getOptionDetails();
        if (!option.hasExpiryDate() || !proto.hasTradeDate()) return;
        if (compareDates(proto.getTradeDate(), option.getExpiryDate()) <= 0) return;
        out.add(ModelValidationException.violation(TRADE_DATE,
                idOf(proto.hasUuid() ? proto.getUuid() : null), TRADE_AFTER_EXPIRY, OPTION_TRADE_AFTER_EXPIRY));
    }

    /** Calendar order of two dates by year, then month, then day. */
    private static int compareDates(LocalDateProto a, LocalDateProto b) {
        int cmp = Integer.compareUnsigned(a.getYear(), b.getYear());
        if (cmp == 0) cmp = Integer.compareUnsigned(a.getMonth(), b.getMonth());
        if (cmp == 0) cmp = Integer.compareUnsigned(a.getDay(), b.getDay());
        return cmp;
    }

    /** Throws {@link ModelValidationException} carrying every violation if {@link #validate} finds any. */
    public static void requireValid(TransactionProto proto) {
        List<FieldViolationProto> violations = validate(proto);
        if (!violations.isEmpty()) throw new ModelValidationException(violations);
    }

    private static void addChildViolations(TransactionProto parent, String prefix, List<FieldViolationProto> out) {
        UUID parentId = idOf(parent.hasUuid() ? parent.getUuid() : null);
        UUID firstCashId = null;
        boolean seenCash = false;
        Set<UUID> seenIds = new HashSet<>();
        for (int i = 0; i < parent.getChildTransactionsCount(); i++) {
            TransactionProto child = parent.getChildTransactions(i);
            String field = prefix + CHILD_TRANSACTIONS + "[" + i + "]";
            UUID childId = idOf(child.hasUuid() ? child.getUuid() : null);
            if (isCash(child)) {
                if (seenCash) {
                    out.add(ModelValidationException.violation(field, parentId, SECOND_CASH_CHILD
                            + ": transaction " + parentId + " already has cash child " + firstCashId
                            + "; " + childId + " is a second one"));
                } else {
                    seenCash = true;
                    firstCashId = childId;
                }
            }
            if (childId != null && !seenIds.add(childId)) {
                out.add(ModelValidationException.violation(field, parentId, DUPLICATE_CHILD_ID
                        + ": transaction " + parentId + " already has a child with id " + childId));
            }
            addPositionEffectViolation(child, field + "." + POSITION_EFFECT, parentId, out);
            addPremiumAdjustmentViolation(parent, child, field + "." + PREMIUM_BASIS_ADJUSTMENT, parentId, out);
            addChildViolations(child, field + ".", out);
        }
        addPaydownViolations(parent, parentId, prefix, out);
        addOptionEventViolations(parent, parentId, prefix, out);
    }

    /** LM-688: OPEN is how a position goes short, and only an option can be short. A link is not checked. */
    private static void addPositionEffectViolation(TransactionProto proto, String field, UUID objectId,
                                                   List<FieldViolationProto> out) {
        if (proto.getPositionEffectValue() != PositionEffectProto.OPEN_VALUE) return;
        if (!proto.hasSecurity() || proto.getSecurity().getIsLink() || OptionRules.isOption(proto.getSecurity())) return;
        out.add(ModelValidationException.violation(field, objectId, POSITION_EFFECT_OPEN_NOT_OPTION
                + ": transaction " + idOf(proto.hasUuid() ? proto.getUuid() : null) + " is not on an option"));
    }

    /**
     * LM-690: an option event's underlier leg carries premium_basis_adjustment (zero allowed); no other child
     * does. A link leg is not checked, as the validator cannot tell whether it is cash.
     */
    private static void addPremiumAdjustmentViolation(TransactionProto parent, TransactionProto child, String field,
                                                      UUID parentId, List<FieldViolationProto> out) {
        int type = parent.getTransactionTypeValue();
        boolean optionEvent = type == TransactionTypeProto.OPTION_EXERCISE_VALUE
                || type == TransactionTypeProto.OPTION_ASSIGNMENT_VALUE;
        if (optionEvent && isLinkLeg(child)) return;
        UUID childId = idOf(child.hasUuid() ? child.getUuid() : null);
        if (optionEvent && !isCash(child)) {
            if (!child.hasPremiumBasisAdjustment()) {
                out.add(ModelValidationException.violation(field, parentId, PREMIUM_ADJUSTMENT_MISSING
                        + ": underlier leg " + childId + " of option event " + parentId + " has none"));
            }
        } else if (child.hasPremiumBasisAdjustment()) {
            out.add(ModelValidationException.violation(field, parentId, PREMIUM_ADJUSTMENT_NOT_ALLOWED
                    + ": transaction " + childId + " is not an option event's underlier leg"));
        }
    }

    /**
     * LM-688: an exercise or assignment has one underlier leg and one cash leg, in either order; an expiry has
     * no children. A link leg fills whichever slot the inline legs leave open.
     */
    private static void addOptionEventViolations(TransactionProto parent, UUID parentId, String prefix,
                                                 List<FieldViolationProto> out) {
        int type = parent.getTransactionTypeValue();
        if (type == TransactionTypeProto.OPTION_EXPIRY_VALUE) {
            for (int i = 0; i < parent.getChildTransactionsCount(); i++) {
                out.add(ModelValidationException.violation(prefix + CHILD_TRANSACTIONS + "[" + i + "]", parentId,
                        OPTION_EXPIRY_HAS_CHILD + ": expiry " + parentId + " has child "
                                + idOf(parent.getChildTransactions(i).hasUuid()
                                ? parent.getChildTransactions(i).getUuid() : null)));
            }
            return;
        }
        if (type != TransactionTypeProto.OPTION_EXERCISE_VALUE && type != TransactionTypeProto.OPTION_ASSIGNMENT_VALUE) {
            return;
        }
        boolean inlineUnderlier = false, inlineCash = false;
        for (TransactionProto child : parent.getChildTransactionsList()) {
            if (isLinkLeg(child)) continue;
            if (isCash(child)) inlineCash = true;
            else inlineUnderlier = true;
        }
        boolean underlierFilled = false, cashFilled = false;
        for (int i = 0; i < parent.getChildTransactionsCount(); i++) {
            TransactionProto child = parent.getChildTransactionsList().get(i);
            boolean filled;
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
                out.add(ModelValidationException.violation(prefix + CHILD_TRANSACTIONS + "[" + i + "]", parentId,
                        OPTION_EVENT_EXTRA_LEG + ": option event " + parentId + " already has its underlier and cash"
                                + " legs; " + idOf(child.hasUuid() ? child.getUuid() : null) + " is extra"));
            }
        }
        if (!underlierFilled) {
            out.add(ModelValidationException.violation(prefix + CHILD_TRANSACTIONS, parentId,
                    OPTION_EVENT_LEG_MISSING + ": option event " + parentId + " has no underlier leg"));
        }
        if (!cashFilled) {
            out.add(ModelValidationException.violation(prefix + CHILD_TRANSACTIONS, parentId,
                    OPTION_EVENT_LEG_MISSING + ": option event " + parentId + " has no cash leg"));
        }
    }

    /** A leg whose security is a link: the validator cannot tell whether it is cash. */
    private static boolean isLinkLeg(TransactionProto child) {
        return child.hasSecurity() && child.getSecurity().getIsLink();
    }

    /** LM-603: a PRINCIPAL_PAYDOWN has exactly one cash PRINCIPAL_PAYDOWN_OFFSET child with its quantity. */
    private static void addPaydownViolations(TransactionProto parent, UUID parentId, String prefix,
                                             List<FieldViolationProto> out) {
        if (parent.getTransactionTypeValue() != TransactionTypeProto.PRINCIPAL_PAYDOWN_VALUE) return;
        BigDecimal paydownQuantity = decimalOrNull(parent);
        boolean seenOffset = false;
        UUID firstOffsetId = null;
        for (int i = 0; i < parent.getChildTransactionsCount(); i++) {
            TransactionProto child = parent.getChildTransactions(i);
            if (child.getTransactionTypeValue() != TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET_VALUE) continue;
            String field = prefix + CHILD_TRANSACTIONS + "[" + i + "]";
            UUID childId = idOf(child.hasUuid() ? child.getUuid() : null);
            if (seenOffset) {
                out.add(ModelValidationException.violation(field, parentId, PAYDOWN_OFFSET_EXTRA
                        + ": paydown " + parentId + " already has offset " + firstOffsetId
                        + "; " + childId + " is a second one"));
            } else {
                seenOffset = true;
                firstOffsetId = childId;
            }
            // A link offset is accepted: the validator cannot fetch it (not the isCash rule).
            if (!child.hasSecurity() || (!child.getSecurity().getIsLink() && !isCash(child))) {
                out.add(ModelValidationException.violation(field + "." + SECURITY, parentId,
                        PAYDOWN_OFFSET_NOT_CASH + ": offset " + childId + " of paydown " + parentId));
            }
            if (paydownQuantity != null) {
                BigDecimal offsetQuantity = decimalOrNull(child);
                if (offsetQuantity == null || offsetQuantity.compareTo(paydownQuantity) != 0) {
                    out.add(ModelValidationException.violation(field + "." + QUANTITY, parentId,
                            PAYDOWN_OFFSET_QUANTITY + ": offset " + childId + " has "
                                    + (offsetQuantity == null ? "no quantity" : offsetQuantity.toPlainString())
                                    + ", paydown " + parentId + " has " + paydownQuantity.toPlainString()));
                }
            }
        }
        if (!seenOffset) {
            out.add(ModelValidationException.violation(prefix + CHILD_TRANSACTIONS, parentId,
                    PAYDOWN_OFFSET_MISSING + ": paydown " + parentId + " has no PRINCIPAL_PAYDOWN_OFFSET child"));
        }
    }

    /** The transaction's quantity, or null when it is unset or not a valid decimal. */
    private static BigDecimal decimalOrNull(TransactionProto proto) {
        if (!proto.hasQuantity() || ProtoSerializationUtil.isUnsetDecimal(proto.getQuantity())) return null;
        try {
            return ProtoSerializationUtil.deserializeBigDecimal(proto.getQuantity());
        } catch (InvalidDecimalException e) {
            return null;
        }
    }

    /** LM-463: an inline trade price must have a price_type; a link price is never checked. */
    private static void addPriceViolation(TransactionProto proto, List<FieldViolationProto> out) {
        if (!proto.hasPrice()) return;
        PriceProto price = proto.getPrice();
        if (price.getIsLink()) return;
        // Raw number, so an unrecognised value is not rejected.
        if (price.getPriceTypeValue() == PriceTypeProto.UNKNOWN_PRICE_TYPE_VALUE) {
            out.add(ModelValidationException.violation(PRICE_PREFIX + PriceRules.PRICE_TYPE,
                    idOf(price.hasUuid() ? price.getUuid() : null), UNKNOWN_TRADE_PRICE_TYPE));
        }
    }

    /** Same test as {@code Security.isCash()} on an inline security; a link is not cash. */
    private static boolean isCash(TransactionProto child) {
        if (!child.hasSecurity()) return false;
        SecurityProto security = child.getSecurity();
        if (security.getIsLink()) return false;
        return security.getProductType() == ProductTypeProto.CURRENCY || security.hasCashDetails();
    }

    /** The UUID, or null when it is unset or not 16 bytes. */
    private static UUID idOf(UUIDProto uuid) {
        if (uuid == null || uuid.getRawUuid().size() != 16) return null;
        return ProtoSerializationUtil.deserializeUUID(uuid);
    }
}
