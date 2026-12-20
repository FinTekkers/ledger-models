package common.models.transaction;

import common.models.errors.InvalidDecimalException;
import common.models.errors.ModelValidationException;
import common.models.price.PriceRules;
import common.models.security.SecurityRules;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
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
        addChildViolations(proto, "", out);
        addPriceViolation(proto, out);
        return out;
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
            addChildViolations(child, field + ".", out);
        }
        addPaydownViolations(parent, parentId, prefix, out);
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
