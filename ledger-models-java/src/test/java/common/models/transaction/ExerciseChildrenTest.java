package common.models.transaction;

import common.models.errors.ModelValidationException;
import common.models.security.Security;
import fintekkers.models.position.PositionStatusProto;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.portfolio.PortfolioSerializer;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;
import testutil.DummyEquityObjects;
import testutil.Options;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-690: the stock and cash legs of an exercise or assignment, with the Pub 550 premium on the stock leg. The
 * parent is built the one way a service builds it, {@link Transaction#Transaction(TransactionProto)}, with no
 * children. Same cases in JS (exercise_children.test.ts).
 */
class ExerciseChildrenTest {

    private static final UUID UNDERLYING_ID = UUID.fromString("69000000-0000-4000-8000-0000000000a1");

    private static final SecurityProto UNDERLYING_PROTO = SecurityProto.newBuilder()
            .setUuid(ProtoSerializationUtil.serializeUUID(UNDERLYING_ID))
            .setAsOf(ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.now()))
            .setProductType(ProductTypeProto.COMMON_STOCK)
            .setIssuerName("AMZN")
            .build();

    private static Security underlying() {
        return Security.fromProto(UNDERLYING_PROTO);
    }

    /** An AMZN option on {@link #UNDERLYING_ID}, multiplier 100. */
    private static SecurityProto option(OptionDetailsProto.OptionType kind, String strike) {
        return Options.option(Options.amazonCallDetails()
                .setOptionType(kind)
                .setStrike(Decimals.decimal(strike))
                .setUnderlier(SecurityProto.newBuilder().setIsLink(true)
                        .setUuid(ProtoSerializationUtil.serializeUUID(UNDERLYING_ID))));
    }

    /** The EXERCISE or ASSIGNMENT parent: {@code contracts} of {@code option}, no children. */
    private static Transaction event(TransactionTypeProto type, SecurityProto option, String contracts) {
        return new Transaction(TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.now()))
                .setPortfolio(PortfolioSerializer.getInstance().serialize(DummyEquityObjects.getDummyPortfolio()))
                .setSecurity(option)
                .setTransactionType(type)
                .setQuantity(Decimals.decimal(contracts))
                .setTradeDate(ProtoSerializationUtil.serializeLocalDate(LocalDate.of(2026, 10, 16)))
                .setSettlementDate(ProtoSerializationUtil.serializeLocalDate(LocalDate.of(2026, 10, 19)))
                .setPositionStatus(PositionStatusProto.EXECUTED)
                .build());
    }

    private static void assertDecimal(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), actual == null ? "null" : actual.toPlainString());
    }

    /**
     * Checks one golden: the stock leg's side, quantity, price, adjustment and cost or proceeds, the signed cash,
     * and the structure (guardrails 2 and 4): exactly two children, stock then cash, the stock leg with none and
     * no position_effect, no FEE child, and a clean {@link TransactionRules#validate}.
     */
    private static void assertLegs(Transaction parent, TransactionType side, String shares, String strike,
                                   String adjustment, String costOrProceeds, String signedCash) {
        List<Transaction> children = parent.getChildTransactions();
        assertEquals(2, children.size(), children.toString());
        Transaction stock = children.get(0);
        Transaction cash = children.get(1);

        assertFalse(stock.getSecurity().isCash());
        assertEquals(UNDERLYING_ID, stock.getSecurity().getID());
        assertEquals(side, stock.getTransactionType());
        assertDecimal(shares, stock.getQuantity());
        assertDecimal(strike, stock.getPrice().getPrice());
        assertDecimal(adjustment, stock.getPremiumBasisAdjustment());
        assertDecimal(costOrProceeds, stock.getPrice().getPrice().multiply(stock.getQuantity())
                .add(stock.getPremiumBasisAdjustment()));
        assertTrue(stock.getChildTransactions().isEmpty());
        assertNull(stock.getPositionEffect());

        assertTrue(cash.getSecurity().isCash());
        assertEquals(side == TransactionType.BUY ? TransactionType.WITHDRAWAL : TransactionType.DEPOSIT,
                cash.getTransactionType());
        assertDecimal(signedCash, cash.getDirectedQuantity());
        assertNull(cash.getPremiumBasisAdjustment());

        for (Transaction child : children) assertNotEquals(TransactionType.FEE, child.getTransactionType());
        assertEquals(List.of(), TransactionRules.validate(parent.getRawProto()));
    }

    /** Metric 1: a long call bought at 2.00, strike 100, exercised. */
    @Test
    void longCallExercised_buys100At100_cost10200() {
        Transaction parent = ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_EXERCISE, option(OptionDetailsProto.OptionType.CALL, "100"), "1"),
                underlying(), new BigDecimal("200.00"), 1, 0);
        assertLegs(parent, TransactionType.BUY, "100", "100", "200", "10200", "-10000");
    }

    /** Metric 2: a long put bought at 2.00, strike 100, exercised. */
    @Test
    void longPutExercised_sells100At100_proceeds9800() {
        Transaction parent = ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_EXERCISE, option(OptionDetailsProto.OptionType.PUT, "100"), "1"),
                underlying(), new BigDecimal("200.00"), 1, 0);
        assertLegs(parent, TransactionType.SELL, "100", "100", "-200", "9800", "10000");
    }

    private static Transaction shortCall265Assigned() {
        return ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_ASSIGNMENT, option(OptionDetailsProto.OptionType.CALL, "265"), "1"),
                underlying(), new BigDecimal("142.00"), 1, 0);
    }

    /** Metric 3 golden: one 265 call written at 1.42, assigned. */
    @Test
    void shortCallAssigned_sells100At265_proceeds26642() {
        assertLegs(shortCall265Assigned(), TransactionType.SELL, "100", "265", "142", "26642", "26500");
    }

    /** Metric 3: the parent survives the wire with both legs, tag 33 and the underlying on the stock leg. */
    @Test
    void shortCallAssigned_roundTripsThroughTheProto() throws Exception {
        byte[] bytes = shortCall265Assigned().getRawProto().toByteArray();
        TransactionProto proto = TransactionProto.parseFrom(bytes);
        assertEquals(2, proto.getChildTransactionsCount());
        assertDecimal("142", ProtoSerializationUtil.deserializeBigDecimal(
                proto.getChildTransactions(0).getPremiumBasisAdjustment()));
        assertFalse(proto.getChildTransactions(1).hasPremiumBasisAdjustment());

        Transaction read = new Transaction(proto);
        assertEquals(2, read.getChildTransactions().size());
        Transaction stock = read.getChildTransactions().get(0);
        assertDecimal("142", stock.getPremiumBasisAdjustment());
        assertEquals(UNDERLYING_ID, stock.getSecurity().getID());
        assertEquals(List.of(), TransactionRules.validate(read.getRawProto()));
    }

    /** Metric 4 golden: one 200 put written at 3.00, assigned. */
    @Test
    void shortPutAssigned_buys100At200_cost19700() {
        Transaction parent = ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_ASSIGNMENT, option(OptionDetailsProto.OptionType.PUT, "200"), "1"),
                underlying(), new BigDecimal("300.00"), 1, 0);
        assertLegs(parent, TransactionType.BUY, "100", "200", "-300", "19700", "-20000");
    }

    /** Metric 5: assigning 2 of 3 calls written at 1.42 (426.00 for the lot). */
    @Test
    void partialAssignment_twoOfThree_sells200_adjustment284() {
        Transaction parent = ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_ASSIGNMENT, option(OptionDetailsProto.OptionType.CALL, "265"), "2"),
                underlying(), new BigDecimal("426.00"), 3, 0);
        assertLegs(parent, TransactionType.SELL, "200", "265", "284", "53284", "53000");
    }

    /** Metric 5: the event that closes the last contract gets the remainder cent. */
    @Test
    void partialAssignments_remainderOnTheLastEvent() {
        Transaction first = ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_ASSIGNMENT, option(OptionDetailsProto.OptionType.CALL, "265"), "2"),
                underlying(), new BigDecimal("425.00"), 3, 0);
        Transaction last = ExerciseChildren.buildExerciseChildren(
                event(TransactionTypeProto.OPTION_ASSIGNMENT, option(OptionDetailsProto.OptionType.CALL, "265"), "1"),
                underlying(), new BigDecimal("425.00"), 3, 2);
        assertDecimal("283.32", first.getChildTransactions().get(0).getPremiumBasisAdjustment());
        assertDecimal("141.68", last.getChildTransactions().get(0).getPremiumBasisAdjustment());
    }

    // ---- Typed refusals, before the parent changes ---------------------------

    @Test
    void refusals_nameTheField_andLeaveTheParentUnchanged() {
        SecurityProto call = option(OptionDetailsProto.OptionType.CALL, "265");
        Transaction buy = event(TransactionTypeProto.BUY, call, "1");
        assertRefused("transaction_type", buy, new BigDecimal("142"), 1, 0);

        Transaction built = shortCall265Assigned();
        assertEquals("child_transactions", assertThrows(ModelValidationException.class,
                () -> ExerciseChildren.buildExerciseChildren(built, underlying(), new BigDecimal("142"), 1, 0))
                .getField());
        assertEquals(2, built.getChildTransactions().size());

        assertRefused("closing", event(TransactionTypeProto.OPTION_ASSIGNMENT, call, "2"), new BigDecimal("142"), 1, 0);
        assertRefused("quantity", event(TransactionTypeProto.OPTION_ASSIGNMENT, call, "1.5"), new BigDecimal("142"), 3, 0);
        assertRefused("option_details.strike",
                event(TransactionTypeProto.OPTION_ASSIGNMENT, Options.option(Options.amazonCallDetails().clearStrike()), "1"),
                new BigDecimal("142"), 1, 0);
    }

    private static void assertRefused(String field, Transaction parent, BigDecimal premium, int lot, int closedBefore) {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> ExerciseChildren.buildExerciseChildren(parent, underlying(), premium, lot, closedBefore));
        assertEquals(field, e.getField(), e.getMessage());
        assertTrue(parent.getChildTransactions().isEmpty());
    }

    // ---- The tag 33 rule in TransactionRules.validate (guardrail 3) ----------

    @Test
    void validate_missingOnTheStockLeg_violates() {
        TransactionProto built = shortCall265Assigned().getRawProto();
        TransactionProto noAdjustment = built.toBuilder()
                .setChildTransactions(0, built.getChildTransactions(0).toBuilder().clearPremiumBasisAdjustment())
                .build();
        List<FieldViolationProto> out = TransactionRules.validate(noAdjustment);
        assertEquals(1, out.size(), out.toString());
        assertEquals("child_transactions[0].premium_basis_adjustment", out.get(0).getField());
        assertTrue(out.get(0).getMessage().startsWith(TransactionRules.PREMIUM_ADJUSTMENT_MISSING + ": "));
    }

    @Test
    void validate_onAPlainBuy_violates() {
        TransactionProto buy = DummyEquityObjects.getDummyTransaction().getRawProto().toBuilder()
                .setPremiumBasisAdjustment(Decimals.decimal("0"))
                .build();
        List<FieldViolationProto> out = TransactionRules.validate(buy).stream()
                .filter(v -> v.getField().contains("premium_basis_adjustment")).toList();
        assertEquals(1, out.size(), out.toString());
        assertEquals("premium_basis_adjustment", out.get(0).getField());
        assertTrue(out.get(0).getMessage().startsWith(TransactionRules.PREMIUM_ADJUSTMENT_NOT_ALLOWED + ": "));
    }

    @Test
    void validate_zeroOnTheStockLeg_isClean_andOnTheCashLegViolates() {
        TransactionProto built = shortCall265Assigned().getRawProto();
        TransactionProto zero = built.toBuilder()
                .setChildTransactions(0, built.getChildTransactions(0).toBuilder()
                        .setPremiumBasisAdjustment(Decimals.decimal("0")))
                .build();
        assertEquals(List.of(), TransactionRules.validate(zero));

        TransactionProto onCash = built.toBuilder()
                .setChildTransactions(1, built.getChildTransactions(1).toBuilder()
                        .setPremiumBasisAdjustment(Decimals.decimal("0")))
                .build();
        List<FieldViolationProto> out = TransactionRules.validate(onCash);
        assertEquals(1, out.size(), out.toString());
        assertEquals("child_transactions[1].premium_basis_adjustment", out.get(0).getField());
    }
}
