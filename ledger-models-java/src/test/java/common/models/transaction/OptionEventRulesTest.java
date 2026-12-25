package common.models.transaction;

import common.models.errors.ModelValidationException;
import common.models.errors.transaction.TransactionProcessingException;
import common.models.price.Price;
import common.models.security.Security;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.PositionEffectProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.DummyEquityObjects;
import testutil.Options;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-688: the option event child shapes and the position_effect rule in {@link TransactionRules#validate}, the
 * Java form of the cases in Python, Rust and JS. See docs/adr/option_events_and_position_effect.md.
 */
class OptionEventRulesTest {

    private static final UUID EVENT_ID = UUID.fromString("68800000-0000-4000-8000-000000000001");
    private static final UUID STOCK_ID = UUID.fromString("68800000-0000-4000-8000-000000000002");
    private static final UUID CASH_ID = UUID.fromString("68800000-0000-4000-8000-000000000003");
    private static final UUID EXTRA_ID = UUID.fromString("68800000-0000-4000-8000-000000000004");

    private static SecurityProto equity() {
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString("68800000-0000-4000-8000-0000000000e1")))
                .setProductType(ProductTypeProto.COMMON_STOCK)
                .build();
    }

    private static SecurityProto usd() {
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString("68800000-0000-4000-8000-0000000000c1")))
                .setProductType(ProductTypeProto.CURRENCY)
                .build();
    }

    private static TransactionProto leg(UUID id, SecurityProto security, TransactionTypeProto type) {
        return TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(id))
                .setSecurity(security)
                .setTransactionType(type)
                .build();
    }

    /** An underlier leg carries premium_basis_adjustment (LM-690); zero is allowed. */
    private static TransactionProto stockLeg(UUID id) {
        return leg(id, equity(), TransactionTypeProto.BUY).toBuilder()
                .setPremiumBasisAdjustment(ProtoSerializationUtil.serializeBigDecimal(BigDecimal.ZERO))
                .build();
    }

    private static TransactionProto cashLeg(UUID id) {
        return leg(id, usd(), TransactionTypeProto.WITHDRAWAL);
    }

    private static TransactionProto event(TransactionTypeProto type, TransactionProto... children) {
        TransactionProto.Builder b = TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(EVENT_ID))
                .setSecurity(Options.amazonCall())
                .setTransactionType(type);
        for (TransactionProto child : children) b.addChildTransactions(child);
        return b.build();
    }

    private static void assertViolation(FieldViolationProto v, String field, String messagePrefix) {
        assertEquals(field, v.getField());
        assertTrue(v.getMessage().startsWith(messagePrefix + ": "), v.getMessage());
        assertEquals(EVENT_ID, ProtoSerializationUtil.deserializeUUID(v.getObjectId()));
    }

    // ---- Metric 1: exercise and assignment ---------------------------------

    @ParameterizedTest
    @EnumSource(value = TransactionTypeProto.class, names = {"OPTION_EXERCISE", "OPTION_ASSIGNMENT"})
    void stockAndCashLegs_inEitherOrder_pass(TransactionTypeProto type) {
        assertEquals(List.of(), TransactionRules.validate(event(type, stockLeg(STOCK_ID), cashLeg(CASH_ID))));
        assertEquals(List.of(), TransactionRules.validate(event(type, cashLeg(CASH_ID), stockLeg(STOCK_ID))));
    }

    @ParameterizedTest
    @EnumSource(value = TransactionTypeProto.class, names = {"OPTION_EXERCISE", "OPTION_ASSIGNMENT"})
    void noChildren_violatesBothMissingLegs(TransactionTypeProto type) {
        List<FieldViolationProto> out = TransactionRules.validate(event(type));
        assertEquals(2, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions", TransactionRules.OPTION_EVENT_LEG_MISSING);
        assertTrue(out.get(0).getMessage().endsWith("no underlier leg"), out.get(0).getMessage());
        assertViolation(out.get(1), "child_transactions", TransactionRules.OPTION_EVENT_LEG_MISSING);
        assertTrue(out.get(1).getMessage().endsWith("no cash leg"), out.get(1).getMessage());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionTypeProto.class, names = {"OPTION_EXERCISE", "OPTION_ASSIGNMENT"})
    void loneCashLeg_violatesMissingUnderlier(TransactionTypeProto type) {
        List<FieldViolationProto> out = TransactionRules.validate(event(type, cashLeg(CASH_ID)));
        assertEquals(1, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions", TransactionRules.OPTION_EVENT_LEG_MISSING);
        assertTrue(out.get(0).getMessage().endsWith("no underlier leg"), out.get(0).getMessage());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionTypeProto.class, names = {"OPTION_EXERCISE", "OPTION_ASSIGNMENT"})
    void loneStockLeg_violatesMissingCash(TransactionTypeProto type) {
        List<FieldViolationProto> out = TransactionRules.validate(event(type, stockLeg(STOCK_ID)));
        assertEquals(1, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions", TransactionRules.OPTION_EVENT_LEG_MISSING);
        assertTrue(out.get(0).getMessage().endsWith("no cash leg"), out.get(0).getMessage());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionTypeProto.class, names = {"OPTION_EXERCISE", "OPTION_ASSIGNMENT"})
    void twoStockLegs_violatesTheSecondAndMissingCash(TransactionTypeProto type) {
        List<FieldViolationProto> out = TransactionRules.validate(event(type, stockLeg(STOCK_ID), stockLeg(EXTRA_ID)));
        assertEquals(2, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions[1]", TransactionRules.OPTION_EVENT_EXTRA_LEG);
        assertViolation(out.get(1), "child_transactions", TransactionRules.OPTION_EVENT_LEG_MISSING);
    }

    @ParameterizedTest
    @EnumSource(value = TransactionTypeProto.class, names = {"OPTION_EXERCISE", "OPTION_ASSIGNMENT"})
    void thirdChild_violatesTheThird(TransactionTypeProto type) {
        List<FieldViolationProto> out = TransactionRules.validate(
                event(type, stockLeg(STOCK_ID), cashLeg(CASH_ID), stockLeg(EXTRA_ID)));
        assertEquals(1, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions[2]", TransactionRules.OPTION_EVENT_EXTRA_LEG);
    }

    // ---- Metric 2: expiry ---------------------------------------------------

    @Test
    void expiry_noChildrenPasses_anyChildViolates() {
        assertEquals(List.of(), TransactionRules.validate(event(TransactionTypeProto.OPTION_EXPIRY)));

        List<FieldViolationProto> out = TransactionRules.validate(
                event(TransactionTypeProto.OPTION_EXPIRY, cashLeg(CASH_ID)));
        assertEquals(1, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions[0]", TransactionRules.OPTION_EXPIRY_HAS_CHILD);
    }

    // ---- Metric 3: position_effect -----------------------------------------

    private static TransactionProto trade(SecurityProto security, PositionEffectProto effect) {
        TransactionProto.Builder b = TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(EVENT_ID))
                .setSecurity(security)
                .setTransactionType(TransactionTypeProto.SELL);
        if (effect != null) b.setPositionEffect(effect);
        return b.build();
    }

    @Test
    void openOnEquity_violatesPositionEffect() {
        List<FieldViolationProto> out = TransactionRules.validate(trade(equity(), PositionEffectProto.OPEN));
        assertEquals(1, out.size(), out.toString());
        assertViolation(out.get(0), "position_effect", TransactionRules.POSITION_EFFECT_OPEN_NOT_OPTION);
    }

    @Test
    void openOnOption_closeOnEquity_andUnset_pass() {
        assertEquals(List.of(), TransactionRules.validate(trade(Options.amazonCall(), PositionEffectProto.OPEN)));
        assertEquals(List.of(), TransactionRules.validate(trade(equity(), PositionEffectProto.CLOSE)));
        assertEquals(List.of(), TransactionRules.validate(trade(equity(), null)));
    }

    /** Owner ruling: OPEN is checked on every level, so a non-option child leg is refused too. */
    @Test
    void openOnChildEquityLeg_violatesTheChildsPositionEffect() {
        TransactionProto stock = stockLeg(STOCK_ID).toBuilder().setPositionEffect(PositionEffectProto.OPEN).build();
        List<FieldViolationProto> out = TransactionRules.validate(
                event(TransactionTypeProto.OPTION_EXERCISE, stock, cashLeg(CASH_ID)));
        assertEquals(1, out.size(), out.toString());
        assertViolation(out.get(0), "child_transactions[0].position_effect",
                TransactionRules.POSITION_EFFECT_OPEN_NOT_OPTION);
    }

    /** Guardrail 2: the refusal is the typed input error, not the state error. */
    @Test
    void requireValid_openOnEquity_throwsTypedInputError() {
        RuntimeException e = assertThrows(RuntimeException.class,
                () -> TransactionRules.requireValid(trade(equity(), PositionEffectProto.OPEN)));
        assertInstanceOf(ModelValidationException.class, e);
        assertFalse(e instanceof TransactionProcessingException);
        assertEquals("position_effect", ((ModelValidationException) e).getField());
    }

    @Test
    void positionEffect_roundTripsThroughTheSerializer_unsetStaysUnset() {
        for (PositionEffectProto effect : new PositionEffectProto[]{null, PositionEffectProto.OPEN, PositionEffectProto.CLOSE}) {
            Transaction t = optionTrade(TransactionType.SELL, effect);
            TransactionProto written = t.getRawProto();
            assertEquals(effect != null, written.getPositionEffectValue() != 0, String.valueOf(effect));
            Transaction read = new Transaction(written);
            assertEquals(effect, read.getPositionEffect(), String.valueOf(effect));
            assertEquals(written.getPositionEffectValue(), read.getRawProto().getPositionEffectValue());
        }
        Transaction cleared = optionTrade(TransactionType.SELL, PositionEffectProto.OPEN);
        cleared.setPositionEffect(PositionEffectProto.POSITION_EFFECT_UNSPECIFIED);
        assertNull(cleared.getPositionEffect());
        assertEquals(0, cleared.getRawProto().getPositionEffectValue());
    }

    // ---- Metric 4: option cash with LM-686's contractMultiplier -------------

    /** One Amazon 265 call at 1.42, multiplier 100, traded before its 2026-10-16 expiry, through the short-form constructor that adds the cash child. */
    private static Transaction optionTrade(TransactionType type, PositionEffectProto effect) {
        Security security = Security.fromProto(Options.amazonCall());
        Price price = new Price(UUID.randomUUID(), new BigDecimal("1.42"), security, ZonedDateTime.now(),
                PriceTypeProto.ABSOLUTE);
        Transaction t = new Transaction(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 2), BigDecimal.ONE, security, type, null,
                ZonedDateTime.now());
        t.setPositionEffect(effect);
        return t;
    }

    private static void assertCash(String expected, Transaction t) {
        BigDecimal cash = t.getCashTransaction().getDirectedQuantity();
        assertEquals(0, new BigDecimal(expected).compareTo(cash), cash.toPlainString());
    }

    @Test
    void writeAndBuyBack_cashIsPlusAndMinus142_whateverThePositionEffect() {
        assertCash("142", optionTrade(TransactionType.SELL, PositionEffectProto.OPEN));
        assertCash("-142", optionTrade(TransactionType.BUY, PositionEffectProto.CLOSE));
        // position_effect does not change cash.
        assertCash("142", optionTrade(TransactionType.SELL, null));
        assertCash("-142", optionTrade(TransactionType.BUY, null));
    }

    /** QA Required 9: build, validate, serialize and read back a write and its buy-back. */
    @Test
    void journey_writeThenBuyBack_validatesAndRoundTrips() throws Exception {
        Object[][] cases = {
                {TransactionType.SELL, PositionEffectProto.OPEN, "142"},
                {TransactionType.BUY, PositionEffectProto.CLOSE, "-142"},
        };
        for (Object[] c : cases) {
            Transaction t = optionTrade((TransactionType) c[0], (PositionEffectProto) c[1]);
            TransactionRules.requireValid(t.getRawProto());
            byte[] bytes = TransactionSerializer.getInstance().serializeRaw(t).toByteArray();
            Transaction read = TransactionSerializer.getInstance().deserialize(TransactionProto.parseFrom(bytes));
            assertEquals(c[1], read.getPositionEffect());
            assertCash((String) c[2], read);
        }
        Transaction unset = optionTrade(TransactionType.SELL, null);
        Transaction read = TransactionSerializer.getInstance().deserialize(
                TransactionProto.parseFrom(unset.getRawProto().toByteArray()));
        assertNull(read.getPositionEffect());
    }

    // ---- Directions ---------------------------------------------------------

    @Test
    void directions_exerciseMinus_assignmentPlus_expiryMinusForALongLot() {
        assertEquals(0, BigDecimal.ONE.negate().compareTo(TransactionType.OPTION_EXERCISE.getDirectionMultiplier()));
        assertEquals(0, BigDecimal.ONE.compareTo(TransactionType.OPTION_ASSIGNMENT.getDirectionMultiplier()));
        // Pinned: -1 even for a short lot; the ledger takes the short side from the lots it closes (LS-331).
        assertEquals(0, BigDecimal.ONE.negate().compareTo(TransactionType.OPTION_EXPIRY.getDirectionMultiplier()));
    }
}
