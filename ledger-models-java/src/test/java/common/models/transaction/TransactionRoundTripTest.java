package common.models.transaction;

import common.models.portfolio.Portfolio;
import common.models.postion.Field;
import common.models.price.Price;
import common.models.security.BondSecurity;
import common.models.security.CashSecurity;
import common.models.security.Security;
import common.models.security.bonds.FloatingRateNote;
import common.models.security.bonds.TIPSBond;
import common.util.ObjectTypes;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.Descriptors.FieldDescriptor;
import fintekkers.models.transaction.PositionEffectProto;
import fintekkers.models.transaction.SettlementStatusProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.models.util.ObjectTypeProto;
import protos.serializers.util.proto.ProtoSerializationUtil;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-444 metric 2: a BUY, a SELL, a TIPS and an FRN, each with children,
 * serialize and deserialize to equal objects, compared field by field
 * ({@link Transaction#equals} only compares ID and as_of). In the bytes the
 * nested Security and Portfolio are links and the trade price is inline.
 */
class TransactionRoundTripTest {

    private final Security.Fetcher securityFetcher = Security.getFetcher();
    private final Portfolio.Fetcher portfolioFetcher = Portfolio.getFetcher();

    @BeforeEach
    void noFetchers() {
        Security.setFetcher(null);
        Portfolio.setFetcher(null);
    }

    @AfterEach
    void restore() {
        Security.setFetcher(securityFetcher);
        Portfolio.setFetcher(portfolioFetcher);
    }

    static Stream<Arguments> transactions() {
        return Stream.of(
                Arguments.of("BUY", (Supplier<Transaction>) TransactionGoldenFixtures::buy, BondSecurity.class),
                Arguments.of("SELL", (Supplier<Transaction>) TransactionGoldenFixtures::sell, BondSecurity.class),
                Arguments.of("TIPS", (Supplier<Transaction>) TransactionGoldenFixtures::tipsBuy, TIPSBond.class),
                Arguments.of("FRN", (Supplier<Transaction>) TransactionGoldenFixtures::frnBuy, FloatingRateNote.class));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("transactions")
    void serializeThenDeserialize_givesAnEqualObject(String name, Supplier<Transaction> build,
                                                    Class<? extends Security> securityClass) throws Exception {
        // Building primes LinkCache with the full security and portfolio, as a
        // ledger-service write does before a same-process read.
        Transaction original = build.get();
        TransactionProto bytes = TransactionProto.parseFrom(
                TransactionSerializer.getInstance().serialize(original).toByteArray());

        Transaction copy = TransactionSerializer.getInstance().deserialize(bytes);

        assertEquals(securityClass, copy.getSecurity().getClass());
        assertFieldsEqual(original, copy);
        assertEquals(2, copy.getChildTransactions().size());
    }

    /** LM-645 metric 5: settlement_status survives a save and reload, on the parent and its cash child. */
    @ParameterizedTest
    @EnumSource(value = SettlementStatusProto.class, names = {"PENDING", "SETTLED"})
    void settlementStatus_survivesSerializeThenDeserialize(SettlementStatusProto status) throws Exception {
        Transaction original = TransactionGoldenFixtures.buy();
        original.setSettlementStatus(status);
        TransactionProto bytes = TransactionProto.parseFrom(
                TransactionSerializer.getInstance().serialize(original).toByteArray());
        assertEquals(status, bytes.getSettlementStatus());

        Transaction copy = TransactionSerializer.getInstance().deserialize(bytes);

        assertEquals(status, copy.getSettlementStatus());
        assertEquals(status, copy.getCashTransaction().getSettlementStatus());
        assertFieldsEqual(original, copy);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("transactions")
    void bytes_linkSecurityAndPortfolio_keepPriceInline(String name, Supplier<Transaction> build,
                                                       Class<? extends Security> securityClass) {
        TransactionProto out = build.get().getProto();

        assertLinksAndInlinePrice(out);
        for (TransactionProto child : out.getChildTransactionsList()) assertLinksAndInlinePrice(child);
    }

    private static void assertLinksAndInlinePrice(TransactionProto p) {
        assertTrue(p.getSecurity().getIsLink(), "security is a link");
        assertFalse(p.getSecurity().hasBondDetails());
        assertTrue(p.getPortfolio().getIsLink(), "portfolio is a link");
        assertFalse(p.getPrice().getIsLink(), "price is inline");
        assertFalse(p.getPrice().getPrice().getUnscaledValue().isEmpty(), "price decimal is present");
        assertTrue(p.getPrice().getSecurity().getIsLink(), "the price's security is a link");
    }

    /** Every field a getter exposes, recursively over the children. */
    private static void assertFieldsEqual(Transaction expected, Transaction actual) {
        assertEquals(expected.getID(), actual.getID());
        assertEquals(expected.getAsOf(), actual.getAsOf());
        assertEquals(expected.validFrom, actual.validFrom);
        assertEquals(expected.getValidTo(), actual.getValidTo());
        assertEquals(expected.isLink(), actual.isLink());

        assertEquals(expected.getPortfolio().getID(), actual.getPortfolio().getID());
        assertEquals(expected.getPortfolio().getAsOf(), actual.getPortfolio().getAsOf());
        assertEquals(expected.getPortfolio().getPortfolioName(), actual.getPortfolio().getPortfolioName());

        Security es = expected.getSecurity();
        Security as = actual.getSecurity();
        assertEquals(es.getClass(), as.getClass());
        assertEquals(es.getID(), as.getID());
        assertEquals(es.getAsOf(), as.getAsOf());
        assertEquals(es.getProductType(), as.getProductType());
        assertEquals(es.getField(Field.MATURITY_DATE), as.getField(Field.MATURITY_DATE));
        if (es instanceof BondSecurity eb) {
            assertEquals(eb.getFaceValue(), ((BondSecurity) as).getFaceValue());
        }
        if (es instanceof CashSecurity) assertTrue(as.isCash());

        Price ep = expected.getPrice();
        Price ap = actual.getPrice();
        assertEquals(ep.getID(), ap.getID());
        assertEquals(ep.getAsOf(), ap.getAsOf());
        assertEquals(ep.getPrice(), ap.getPrice());
        assertEquals(ep.getSecurity().getID(), ap.getSecurity().getID());

        assertEquals(expected.getTransactionType(), actual.getTransactionType());
        assertEquals(expected.getQuantity(), actual.getQuantity());
        assertEquals(expected.getTradeDate(), actual.getTradeDate());
        assertEquals(expected.getSettlementDate(), actual.getSettlementDate());
        assertEquals(expected.getPositionStatus(), actual.getPositionStatus());
        assertEquals(expected.getSettlementStatus(), actual.getSettlementStatus());
        assertEquals(expected.getTradeName(), actual.getTradeName());
        assertEquals(expected.isCancelled(), actual.isCancelled());
        assertEquals(expected.getStrategyAllocation().getID(), actual.getStrategyAllocation().getID());
        assertEquals(expected.getStrategyAllocation().getProto(), actual.getStrategyAllocation().getProto());

        assertEquals(expected.getChildTransactions().size(), actual.getChildTransactions().size());
        for (int i = 0; i < expected.getChildTransactions().size(); i++) {
            Transaction actualChild = actual.getChildTransactions().get(i);
            assertSame(actual, actualChild.getParentTransaction());
            assertFieldsEqual(expected.getChildTransactions().get(i), actualChild);
        }
    }
    // ---------- LM-676: TransactionProto.dividend_id = 31 ----------

    private static final UUID DIVIDEND = UUID.fromString("00000000-0000-4000-8000-000000000676");

    @Test
    void lm676DividendIdRoundTrips() throws Exception {
        TransactionProto proto = TransactionProto.newBuilder()
                .setTransactionType(TransactionTypeProto.DEPOSIT)
                .setSettlementStatus(SettlementStatusProto.PENDING)
                .setDividendId(ProtoSerializationUtil.serializeUUID(DIVIDEND))
                .build();
        TransactionProto parsed = TransactionProto.parseFrom(proto.toByteArray());
        assertEquals(proto, parsed);
        assertTrue(parsed.hasDividendId());
        assertEquals(DIVIDEND, ProtoSerializationUtil.deserializeUUID(parsed.getDividendId()));
        assertEquals(31, TransactionProto.DIVIDEND_ID_FIELD_NUMBER);
    }

    @Test
    void lm676UnsetDividendIdReadsAsAbsent() throws Exception {
        TransactionProto proto = TransactionProto.newBuilder().setTransactionType(TransactionTypeProto.DEPOSIT).build();
        assertFalse(TransactionProto.parseFrom(proto.toByteArray()).hasDividendId());
    }

    @Test
    void lm676PreChangeTransactionDecodesUnchanged() throws Exception {
        JsonObject c = JsonParser.parseString(Files.readString(
                Path.of("..", "ledger-models-protos", "fixtures", "lm676_pre_change_payloads.json")))
                .getAsJsonObject().getAsJsonObject("transaction");
        String hex = c.get("hex").getAsString();
        TransactionProto parsed = TransactionProto.parseFrom(HexFormat.of().parseHex(hex));
        assertFalse(parsed.hasDividendId());
        assertEquals(UUID.fromString(c.get("uuid").getAsString()), ProtoSerializationUtil.deserializeUUID(parsed.getUuid()));
        assertEquals(c.get("transaction_type").getAsString(), parsed.getTransactionType().name());
        assertEquals(c.get("settlement_status").getAsString(), parsed.getSettlementStatus().name());
        assertEquals(hex, HexFormat.of().formatHex(parsed.toByteArray()));
    }

    // ---------- LM-678: Transaction keeps dividend_id ----------

    private static final UUID CREDIT_ID = UUID.fromString("00000000-0000-4000-8000-000000000678");
    private static final UUID CHILD_ID = UUID.fromString("00000000-0000-4000-8000-000000000679");
    private static final UUID CHILD_DIVIDEND = UUID.fromString("00000000-0000-4000-8000-000000000680");

    /** A DEPOSIT row; {@code dividend} null leaves dividend_id unset. */
    private static TransactionProto.Builder deposit(UUID id, UUID dividend) {
        TransactionProto.Builder b = ObjectTypes.stamp(TransactionProto.newBuilder(), ObjectTypeProto.OBJECT_TYPE_TRANSACTION)
                .setUuid(ProtoSerializationUtil.serializeUUID(id))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(TransactionGoldenFixtures.AS_OF))
                .setTransactionType(TransactionTypeProto.DEPOSIT)
                .setSettlementStatus(SettlementStatusProto.PENDING);
        if (dividend != null) b.setDividendId(ProtoSerializationUtil.serializeUUID(dividend));
        return b;
    }

    private static UUID dividendOf(TransactionProto p) {
        assertTrue(p.hasDividendId(), "dividend_id is set");
        return ProtoSerializationUtil.deserializeUUID(p.getDividendId());
    }

    /** LM-678 metric 1: dividend_id survives getProto() and getRawProto(), on the parent and its child. */
    @Test
    void dividendId_survivesGetProtoAndGetRawProto() {
        Transaction t = Transaction.fromProto(deposit(CREDIT_ID, DIVIDEND)
                .addChildTransactions(deposit(CHILD_ID, CHILD_DIVIDEND))
                .build());

        assertEquals(DIVIDEND, t.getDividendId());
        assertEquals(CHILD_DIVIDEND, t.getChildTransactions().get(0).getDividendId());
        for (TransactionProto out : new TransactionProto[] {t.getProto(), t.getRawProto()}) {
            assertEquals(DIVIDEND, dividendOf(out));
            assertEquals(CHILD_DIVIDEND, dividendOf(out.getChildTransactions(0)));
        }
    }

    /** LM-678: the setter LS-313 calls reaches both outputs, and null clears it. */
    @Test
    @SuppressWarnings("deprecation")
    void setDividendId_reachesBothOutputs_andNullClearsIt() {
        Transaction t = new Transaction(CREDIT_ID, TransactionGoldenFixtures.portfolio(),
                TransactionGoldenFixtures.cashPrice(), TransactionGoldenFixtures.TRADE_DATE,
                TransactionGoldenFixtures.SETTLEMENT_DATE, new BigDecimal("1250.00"), CashSecurity.USD,
                TransactionType.DEPOSIT, TransactionGoldenFixtures.strategy(), TransactionGoldenFixtures.AS_OF,
                null, null, null);
        assertNull(t.getDividendId());

        t.setDividendId(DIVIDEND);
        assertEquals(DIVIDEND, t.getDividendId());
        assertEquals(DIVIDEND, dividendOf(t.getProto()));
        assertEquals(DIVIDEND, dividendOf(t.getRawProto()));

        t.setDividendId(null);
        assertNull(t.getDividendId());
        assertFalse(t.getProto().hasDividendId());
        assertFalse(t.getRawProto().hasDividendId());
    }

    /** LM-678: a child without dividend_id does not inherit its parent's. */
    @Test
    void childWithoutDividendId_staysWithout() {
        Transaction t = Transaction.fromProto(deposit(CREDIT_ID, DIVIDEND)
                .addChildTransactions(deposit(CHILD_ID, null))
                .build());

        assertNull(t.getChildTransactions().get(0).getDividendId());
        for (TransactionProto out : new TransactionProto[] {t.getProto(), t.getRawProto()}) {
            assertEquals(DIVIDEND, dividendOf(out));
            assertFalse(out.getChildTransactions(0).hasDividendId());
        }
    }

    /**
     * Fields the every-field input leaves unset, each with its reason. Exactly
     * {@code is_link}: set, it makes the row a link, which writes no business
     * field; links are covered by TransactionLinkFetcherErrorTest.
     */
    private static final Map<String, String> NOT_SET_IN_INPUT = Map.of(
            "is_link", "a link row writes no business field; see TransactionLinkFetcherErrorTest");

    /** Fields Java may lose on read and write, each with its reason. Empty: Java loses none. */
    private static final Map<String, String> ALLOWED_LOSSES = Map.of();

    /** The FRN fixture (every field but these set), plus settlement_status and dividend_id on every row. */
    private static TransactionProto everyField() {
        TransactionProto.Builder b = TransactionGoldenFixtures.frnProto().toBuilder();
        withLm645AndLm676Fields(b, DIVIDEND);
        for (int i = 0; i < b.getChildTransactionsCount(); i++) {
            withLm645AndLm676Fields(b.getChildTransactionsBuilder(i), UUID.nameUUIDFromBytes(("child" + i).getBytes()));
        }
        return b.build();
    }

    private static void withLm645AndLm676Fields(TransactionProto.Builder b, UUID dividend) {
        b.setSettlementStatus(SettlementStatusProto.SETTLED).setDividendId(ProtoSerializationUtil.serializeUUID(dividend));
        // LM-688: position_effect = 32.
        b.setPositionEffect(PositionEffectProto.CLOSE);
        // LM-690: premium_basis_adjustment = 33.
        b.setPremiumBasisAdjustment(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal("142.00")));
    }

    /**
     * LM-678 metric 3: with every TransactionProto field set, read then
     * written by getRawProto(), no field is lost or changed, on any row. A
     * new proto field fails the input guard until it is given a value here.
     */
    @Test
    void everyDescriptorFieldSurvivesReadAndWrite() {
        assertEquals(Set.of("is_link"), NOT_SET_IN_INPUT.keySet());
        TransactionProto input = everyField();

        List<String> unset = new ArrayList<>();
        for (FieldDescriptor f : TransactionProto.getDescriptor().getFields()) {
            if (NOT_SET_IN_INPUT.containsKey(f.getName())) continue;
            boolean set = f.isRepeated() ? input.getRepeatedFieldCount(f) > 0 : input.hasField(f);
            if (!set) unset.add(f.getName());
        }
        assertEquals(List.of(), unset, "TransactionProto fields the test input does not set: give each a value");

        List<String> lost = new ArrayList<>();
        diff("", input, Transaction.fromProto(input).getRawProto(), lost);
        assertEquals(ALLOWED_LOSSES.keySet(), new TreeSet<>(lost), "fields lost on read and write: " + lost);
    }

    /** Adds to {@code lost} each field of {@code in} that {@code out} drops or changes, recursing into children. */
    private static void diff(String path, TransactionProto in, TransactionProto out, List<String> lost) {
        for (FieldDescriptor f : TransactionProto.getDescriptor().getFields()) {
            if (f.getNumber() == TransactionProto.CHILDTRANSACTIONS_FIELD_NUMBER) {
                if (in.getChildTransactionsCount() != out.getChildTransactionsCount()) {
                    lost.add(path + f.getName());
                    continue;
                }
                for (int i = 0; i < in.getChildTransactionsCount(); i++) {
                    diff(path + f.getName() + "[" + i + "].", in.getChildTransactions(i), out.getChildTransactions(i), lost);
                }
            } else if (!Objects.equals(in.getField(f), out.getField(f))) {
                lost.add(path + f.getName());
            }
        }
    }
}
