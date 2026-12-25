package common.models.transaction;

import fintekkers.models.transaction.TransactionTypeProto;

import java.math.BigDecimal;

public enum TransactionType {
    UNKNOWN(null, TransactionTypeProto.UNKNOWN),
    BUY(BigDecimal.ONE, TransactionTypeProto.BUY),
    SELL(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.SELL),
    DEPOSIT(BigDecimal.ONE, TransactionTypeProto.DEPOSIT),
    WITHDRAWAL(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.WITHDRAWAL),

    MATURATION(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.MATURATION),
    MATURATION_OFFSET(BigDecimal.ONE, TransactionTypeProto.MATURATION_OFFSET),
    //Maturation event is used for things like bonds. The direction is negative because it applies to the amount
    //of the security being reduced due to the maturation. The cash impact will be the reverse

    /**
     * The security leg of a principal paydown: part of the face is returned at par and the face falls by
     * {@code quantity}; the security stays live. Same directions as the maturation pair. The amount comes from
     * {@code PrincipalPaydown.amount}; see docs/adr/principal_paydown_pattern.md.
     */
    PRINCIPAL_PAYDOWN(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.PRINCIPAL_PAYDOWN),
    /**
     * The cash inflow child of a {@link #PRINCIPAL_PAYDOWN}: exactly one per paydown, on a cash security,
     * with quantity equal to the paydown's (LM-603). It is the paydown's cash child, so it has no cash child
     * of its own. {@link TransactionRules#validate} checks this shape; it accepts an offset whose security
     * is a link, which it cannot fetch.
     */
    PRINCIPAL_PAYDOWN_OFFSET(BigDecimal.ONE, TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET),
    /**
     * A fee paid: a cash payout, booked on the cash security like {@link #WITHDRAWAL}, so it has no cash
     * child. See docs/adr/cash_settlement_lifecycle.md.
     */
    FEE(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.FEE),

    /**
     * A long option is exercised (LM-688): it removes the long option, so its direction is -1. The parent is on
     * the option and has exactly two children directly on it: one underlier leg and one cash leg, in either
     * order. {@link TransactionRules#validate} checks this shape. See
     * docs/adr/option_events_and_position_effect.md.
     */
    OPTION_EXERCISE(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.OPTION_EXERCISE),
    /**
     * A short option is assigned (LM-688): it removes the short option, so its direction is +1. Children as
     * {@link #OPTION_EXERCISE}.
     */
    OPTION_ASSIGNMENT(BigDecimal.ONE, TransactionTypeProto.OPTION_ASSIGNMENT),
    /**
     * An option expires (LM-688); it has no children. Only for an in-the-money option left unexercised, or one
     * with no underlier close. Quantity is positive. The -1 is for a long lot: for a short lot the ledger takes
     * the side from the lots it closes (LS-331), so {@link Transaction#getDirectedQuantity} has the wrong sign
     * for a short lot.
     */
    OPTION_EXPIRY(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.OPTION_EXPIRY);

    private final BigDecimal directionMultiplier;
    private final TransactionTypeProto proto;

    TransactionType(BigDecimal directionMultiplier,
                    TransactionTypeProto proto) {
        this.directionMultiplier = directionMultiplier;
        this.proto = proto;
    }

    public BigDecimal getDirectionMultiplier() {
        return directionMultiplier;
    }

    public TransactionTypeProto getProto() {
        return proto;
    }
}