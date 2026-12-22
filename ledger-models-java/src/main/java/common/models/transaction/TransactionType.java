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
    FEE(BigDecimal.ONE.multiply(BigDecimal.valueOf(-1)), TransactionTypeProto.FEE);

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