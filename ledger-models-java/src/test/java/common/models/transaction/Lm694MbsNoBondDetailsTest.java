package common.models.transaction;

import common.models.errors.ModelValidationException;
import common.models.postion.Field;
import common.models.postion.Position;
import common.models.price.Price;
import common.models.security.BondSecurity;
import common.models.security.CashSecurity;
import common.models.security.Security;
import common.models.security.SecurityRules;
import common.models.security.Tenor;
import common.models.security.bonds.MortgageBackedSecurity;
import fintekkers.models.position.PositionProto;
import fintekkers.models.position.PositionStatusProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.IdentifierProto;
import fintekkers.models.security.IdentifierTypeProto;
import fintekkers.models.security.MbsExtensionProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.position.PositionSerializer;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.DummyEquityObjects;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-694: a BUY or SELL of an agency pool with no bond_details (the NY Fed's
 * SOMA feed gives no face value or dates, LS-333) books cash of
 * quantity x price / 100, adds no maturity leg, passes validation and prints.
 * Every other bond keeps today's behaviour.
 */
class Lm694MbsNoBondDetailsTest {

    private static final ZonedDateTime AS_OF =
            ZonedDateTime.of(2026, 12, 24, 17, 0, 0, 0, ZoneId.of("America/New_York"));
    private static final LocalDate TRADE_DATE = LocalDate.of(2026, 12, 24);
    private static final LocalDate SETTLEMENT_DATE = LocalDate.of(2026, 12, 28);
    private static final LocalDate ISSUE = LocalDate.of(2024, 1, 15);
    private static final LocalDate MATURITY = LocalDate.of(2034, 1, 15);
    private static final String POOL_CUSIP = "3140XKZB4";
    private static final BigDecimal QUANTITY = new BigDecimal("1000000");

    private static IdentifierProto cusip(String value) {
        return IdentifierProto.newBuilder()
                .setIdentifierType(IdentifierTypeProto.CUSIP)
                .setIdentifierValue(value)
                .build();
    }

    /** The SOMA shape: a CUSIP, an empty mbs_extension and no bond_details. */
    private static SecurityProto pool() {
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(AS_OF))
                .setProductType(ProductTypeProto.MORTGAGE_BACKED)
                .addIdentifiers(cusip(POOL_CUSIP))
                .setMbsExtension(MbsExtensionProto.getDefaultInstance())
                .build();
    }

    private static SecurityProto pricedPool() {
        return pool().toBuilder()
                .setBondDetails(BondDetailsProto.newBuilder()
                        .setFaceValue(ProtoSerializationUtil.serializeBigDecimal(BigDecimal.valueOf(1000)))
                        .setMaturityDate(ProtoSerializationUtil.serializeLocalDate(MATURITY)))
                .build();
    }

    private static SecurityProto treasury(BigDecimal faceValue, LocalDate maturity) {
        BondDetailsProto.Builder bd = BondDetailsProto.newBuilder()
                .setIssueDate(ProtoSerializationUtil.serializeLocalDate(ISSUE))
                .setCouponRate(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal("4.25")));
        if (faceValue != null) bd.setFaceValue(ProtoSerializationUtil.serializeBigDecimal(faceValue));
        if (maturity != null) bd.setMaturityDate(ProtoSerializationUtil.serializeLocalDate(maturity));
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(AS_OF))
                .setProductType(ProductTypeProto.TREASURY_NOTE)
                .addIdentifiers(cusip("91282CJL6"))
                .setBondDetails(bd)
                .build();
    }

    @SuppressWarnings("deprecation")
    private static Transaction trade(SecurityProto proto, TransactionType type, String price) {
        Security security = Security.fromProto(proto);
        Price p = new Price(UUID.randomUUID(), new BigDecimal(price), security, AS_OF, PriceTypeProto.PERCENTAGE);
        return new Transaction(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), p,
                TRADE_DATE, SETTLEMENT_DATE, QUANTITY, security, type, null, AS_OF, null,
                "LM-694", PositionStatusProto.EXECUTED);
    }

    private static Transaction booked(SecurityProto proto, TransactionType type, String price) {
        Transaction t = trade(proto, type, price);
        Transaction.addCashImpact(t);
        Transaction.addDerivedTransactions(t);
        return t;
    }

    /** The trade as a writer sends it: the full security inline, not a link. */
    private static TransactionProto tradeProto(SecurityProto security) {
        return trade(security, TransactionType.BUY, "100").getProto().toBuilder().setSecurity(security).build();
    }

    private static BigDecimal signed(Transaction cash) {
        return cash.getQuantity().multiply(cash.getTransactionType().getDirectionMultiplier());
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), "expected " + expected + ", got " + actual);
    }

    // ---- metric 1: a pool with no bond_details ---------------------------

    @Test
    void buy_poolWithNoBondDetails_hasOneCashChild_andNoMaturityLeg() {
        Transaction buy = booked(pool(), TransactionType.BUY, "100");

        assertInstanceOf(MortgageBackedSecurity.class, buy.getSecurity());
        assertEquals(1, buy.getChildTransactions().size());
        Transaction cash = buy.getCashTransaction();
        assertSame(cash, buy.getChildTransactions().get(0));
        assertSame(CashSecurity.USD, cash.getSecurity());
        assertEquals(TransactionType.WITHDRAWAL, cash.getTransactionType());
        assertAmount("-1000000", signed(cash));
        assertTrue(buy.getChildTransactions().stream()
                .noneMatch(c -> c.getTransactionType() == TransactionType.MATURATION));
    }

    @Test
    void sell_poolWithNoBondDetails_at98_5_hasCashOf985000_andNoMaturityLeg() {
        Transaction sell = booked(pool(), TransactionType.SELL, "98.5");

        assertEquals(1, sell.getChildTransactions().size());
        Transaction cash = sell.getCashTransaction();
        assertEquals(TransactionType.DEPOSIT, cash.getTransactionType());
        assertAmount("985000", signed(cash));
        assertTrue(sell.getChildTransactions().stream()
                .noneMatch(c -> c.getTransactionType() == TransactionType.MATURATION_OFFSET));
    }

    // ---- metric 2: a pool with face_value and maturity_date is unchanged ----

    @Test
    void buy_poolWithFaceAndMaturity_sameCashAndMaturityLegAsBefore() {
        Transaction buy = booked(pricedPool(), TransactionType.BUY, "98.5");

        assertEquals(2, buy.getChildTransactions().size());
        Transaction cash = buy.getCashTransaction();
        // 1,000,000 / 1,000 units x (98.5 x 1,000 / 100): today's formula.
        assertAmount("-985000", signed(cash));

        Transaction maturity = buy.getChildTransactions().stream()
                .filter(c -> c.getTransactionType() == TransactionType.MATURATION).findFirst().orElseThrow();
        assertEquals(MATURITY, maturity.getTradeDate());
        assertEquals(MATURITY.plusDays(2), maturity.getSettlementDate());
        assertAmount("1000000", maturity.getQuantity());
        Transaction parCash = maturity.getCashTransaction();
        assertNotNull(parCash);
        assertAmount("1000000", signed(parCash));
    }

    @Test
    void sell_poolWithFaceAndMaturity_sameCashAndOffsetLegAsBefore() {
        Transaction sell = booked(pricedPool(), TransactionType.SELL, "98.5");

        assertEquals(2, sell.getChildTransactions().size());
        assertAmount("985000", signed(sell.getCashTransaction()));
        Transaction offset = sell.getChildTransactions().stream()
                .filter(c -> c.getTransactionType() == TransactionType.MATURATION_OFFSET).findFirst().orElseThrow();
        assertEquals(MATURITY, offset.getTradeDate());
        assertEquals(MATURITY.plusDays(2), offset.getSettlementDate());
        assertAmount("-1000000", signed(offset.getCashTransaction()));
    }

    // ---- metric 3: validation --------------------------------------------

    @Test
    void validate_poolTrade_hasNoViolation() {
        SecurityProto pool = pool();

        assertEquals(List.of(), SecurityRules.requiredFields(pool));
        assertEquals(List.of(), SecurityRules.validate(pool));
        assertEquals(List.of(), TransactionRules.validate(tradeProto(pool)));
        assertDoesNotThrow(() -> TransactionRules.requireValid(tradeProto(pool)));
    }

    @Test
    void treasuryWithNoFaceValue_stillRefused_withTodaysMessages() {
        SecurityProto note = treasury(null, MATURITY);
        assertEquals(List.of(SecurityRules.FACE_VALUE, SecurityRules.ISSUE_DATE), SecurityRules.requiredFields(note));

        List<FieldViolationProto> violations = TransactionRules.validate(tradeProto(note));
        assertEquals(1, violations.size());
        assertEquals(TransactionRules.SECURITY_PREFIX + SecurityRules.FACE_VALUE, violations.get(0).getField());
        assertEquals("bond_details.face_value is required for a bond", violations.get(0).getMessage());

        Transaction buy = trade(note, TransactionType.BUY, "99");
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> Transaction.addCashImpact(buy));
        assertEquals(SecurityRules.FACE_VALUE, e.getField());
        assertEquals("Bond face_value is required for transaction cash impact calculation",
                e.getViolations().get(0).getMessage());
    }

    @Test
    void treasuryWithNoMaturityDate_stillFailsInAddDerivedTransactions() {
        Transaction buy = trade(treasury(BigDecimal.valueOf(1000), null), TransactionType.BUY, "99");

        assertThrows(NullPointerException.class, () -> Transaction.addDerivedTransactions(buy));
    }

    // ---- metric 4: printing and grouping ---------------------------------

    @Test
    void toString_poolWithNoBondDetails() {
        BondSecurity security = (BondSecurity) Security.fromProto(pool());

        assertSame(Tenor.UNKNOWN_TENOR, security.getTenor());
        assertEquals("", Tenor.UNKNOWN_TENOR.getTenorDescription());
        assertEquals("Bond: CUSIP:" + POOL_CUSIP + " null null% ", security.toString());
    }

    @Test
    void toString_bondWithDates_isUnchanged() {
        BondSecurity security = (BondSecurity) Security.fromProto(treasury(BigDecimal.valueOf(1000), MATURITY));

        assertEquals("Bond: CUSIP:91282CJL6 2034-01-15 4.25% 10Y", security.toString());
    }

    @Test
    void transactionAndPositionStrings_forThePool_doNotThrow() {
        Transaction buy = booked(pool(), TransactionType.BUY, "100");

        String txn = assertDoesNotThrow(buy::toString);
        assertTrue(txn.startsWith("TXN["), txn);

        Transaction parsed = Transaction.fromProto(buy.getProto());
        assertInstanceOf(MortgageBackedSecurity.class, parsed.getSecurity());
        assertTrue(assertDoesNotThrow(parsed::toString).startsWith("TXN["));

        Position position = new Position(Position.PositionType.TRANSACTION);
        position.setFieldValue(Field.SECURITY, parsed.getSecurity());
        position.setFieldValue(Field.MATURITY_DATE, parsed.getField(Field.MATURITY_DATE));
        position.setMeasureValue(common.models.postion.Measure.DIRECTED_QUANTITY, QUANTITY);
        PositionProto wire = assertDoesNotThrow(() -> PositionSerializer.getInstance().serialize(position));
        Position received = assertDoesNotThrow(() -> PositionSerializer.getInstance().deserialize(wire));

        assertNull(received.getField(Field.MATURITY_DATE));
        String printed = assertDoesNotThrow(received::toString);
        assertTrue(printed.contains(POOL_CUSIP), printed);
        assertDoesNotThrow(position::toString);
    }
}
