package common.models.transaction;

import common.models.price.Price;
import common.models.security.BondSecurity;
import common.models.security.CashSecurity;
import common.models.security.Security;
import common.models.strategy.Strategy;
import common.models.strategy.StrategyAllocation;
import fintekkers.models.position.PositionStatusProto;
import fintekkers.models.strategy.MapFieldEntry;
import fintekkers.models.strategy.StrategyAllocationProto;
import fintekkers.models.transaction.TransactionProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.DummyEquityObjects;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-653: the auto USD cash child of a BUY or SELL keeps its parent's
 * strategy allocation (same strategies, same weights, same id), as a copy.
 * A parent with no allocation gives a child with none. In-memory fixtures only.
 */
class CashChildStrategyTest {

    private static final LocalDate TRADE_DATE = LocalDate.of(2026, 12, 22);
    private static final LocalDate SETTLEMENT_DATE = LocalDate.of(2026, 12, 24);
    private static final ZonedDateTime AS_OF = ZonedDateTime.parse("2026-12-22T10:00:00-05:00[America/New_York]");
    private static final UUID ALLOCATION_ID = UUID.fromString("65300000-0000-4000-8000-000000000001");
    private static final UUID CUSTOMER_ID = UUID.fromString("65300000-0000-4000-8000-000000000002");
    private static final UUID BUSINESS_ID = UUID.fromString("65300000-0000-4000-8000-000000000003");

    /** Two strategies at 0.6 / 0.4, built in full before any parent uses it. */
    private static StrategyAllocation allocation() {
        StrategyAllocation allocation = new StrategyAllocation(ALLOCATION_ID, AS_OF);
        allocation.addAllocation(new Strategy(CUSTOMER_ID, "Customer", null, AS_OF), new BigDecimal("0.6"));
        allocation.addAllocation(new Strategy(BUSINESS_ID, "Business", null, AS_OF), new BigDecimal("0.4"));
        return allocation;
    }

    /** Long-form ctor: no children until addCashImpact. 10 units at 99. */
    @SuppressWarnings("deprecation")
    private static Transaction parent(TransactionType type, StrategyAllocation strategy) {
        Security security = DummyEquityObjects.getDummySecurity();
        Price price = new Price(UUID.randomUUID(), BigDecimal.valueOf(99), security, AS_OF);
        return new Transaction(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                TRADE_DATE, SETTLEMENT_DATE, BigDecimal.TEN, security, type, strategy, AS_OF, null,
                "LM-653", PositionStatusProto.EXECUTED);
    }

    /** The parent as read back from bytes, with no children and the given allocation (or none). */
    private static Transaction parsed(Transaction source, StrategyAllocationProto allocation) {
        TransactionProto.Builder b = source.getRawProto().toBuilder().clearChildTransactions().clearStrategyAllocation();
        if (allocation != null) b.setStrategyAllocation(allocation);
        return new Transaction(b.build());
    }

    private static Transaction cashChildOf(Transaction parent) {
        Transaction.addCashImpact(parent);
        Transaction cash = parent.getCashTransaction();
        assertNotNull(cash);
        return cash;
    }

    private static Map<UUID, BigDecimal> weights(StrategyAllocationProto proto) {
        Map<UUID, BigDecimal> weights = new HashMap<>();
        for (MapFieldEntry e : proto.getAllocationsList()) {
            weights.put(ProtoSerializationUtil.deserializeUUID(e.getKey().getUuid()),
                    ProtoSerializationUtil.deserializeBigDecimal(e.getValue()));
        }
        return weights;
    }

    /** Same id, same strategy-to-weight map as {@code expected}. */
    private static void assertSameAllocation(StrategyAllocationProto expected, StrategyAllocationProto actual) {
        assertEquals(ProtoSerializationUtil.deserializeUUID(expected.getUuid()),
                ProtoSerializationUtil.deserializeUUID(actual.getUuid()));
        Map<UUID, BigDecimal> want = weights(expected);
        Map<UUID, BigDecimal> got = weights(actual);
        assertEquals(Map.of(CUSTOMER_ID, new BigDecimal("0.6"), BUSINESS_ID, new BigDecimal("0.4")), want);
        assertEquals(want.keySet(), got.keySet());
        for (UUID id : want.keySet()) assertEquals(0, want.get(id).compareTo(got.get(id)), id.toString());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionType.class, names = {"BUY", "SELL"})
    void cashChild_keepsTheParentsAllocation(TransactionType type) {
        Transaction parent = parent(type, allocation());
        Transaction cash = cashChildOf(parent);

        StrategyAllocationProto expected = parent.getProto().getStrategyAllocation();
        assertTrue(cash.getProto().hasStrategyAllocation());
        assertSameAllocation(expected, cash.getProto().getStrategyAllocation());
        assertSameAllocation(expected, cash.getStrategyAllocation().getProto());
        assertNotSame(parent.getStrategyAllocation(), cash.getStrategyAllocation());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionType.class, names = {"BUY", "SELL"})
    void cashChild_onlyTheStrategyChanges(TransactionType type) {
        Transaction cash = cashChildOf(parent(type, allocation()));

        assertEquals(type == TransactionType.BUY ? TransactionType.WITHDRAWAL : TransactionType.DEPOSIT,
                cash.getTransactionType());
        assertEquals(0, new BigDecimal("990").compareTo(cash.getQuantity()));
        BigDecimal signed = cash.getQuantity().multiply(cash.getTransactionType().getDirectionMultiplier());
        assertEquals(0, new BigDecimal(type == TransactionType.BUY ? "-990" : "990").compareTo(signed));
        assertSame(CashSecurity.USD, cash.getSecurity());
        assertEquals(TRADE_DATE, cash.getTradeDate());
        assertEquals(SETTLEMENT_DATE, cash.getSettlementDate());
    }

    @Test
    void parsedParentWithAllocation_noWrapper_childStillGetsIt() {
        StrategyAllocationProto allocation = allocation().getProto();
        Transaction parent = parsed(parent(TransactionType.BUY, null), allocation);
        parent.strategyAllocation = null; // a stored allocation the wrapper could not hold

        Transaction cash = cashChildOf(parent);

        assertSameAllocation(allocation, cash.getProto().getStrategyAllocation());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionType.class, names = {"BUY", "SELL"})
    void parentWithNoAllocation_childHasNone(TransactionType type) {
        Transaction parent = parsed(parent(type, null), null);
        assertFalse(parent.getProto().hasStrategyAllocation());

        Transaction cash = cashChildOf(parent);

        assertNull(cash.getStrategyAllocation());
        assertNull(cash.strategyAllocationProto, "no new allocation id stamped on the child");
        assertFalse(cash.getProto().hasStrategyAllocation());
        assertFalse(parent.getProto().getChildTransactions(0).hasStrategyAllocation());
    }

    @ParameterizedTest
    @EnumSource(value = TransactionType.class, names = {"BUY", "SELL"})
    void cashChild_allocationSurvivesProtoRoundTrip(TransactionType type) throws Exception {
        Transaction parent = parent(type, allocation());
        Transaction cash = cashChildOf(parent);

        TransactionProto bytes = TransactionProto.parseFrom(cash.getProto().toByteArray());
        Transaction copy = TransactionSerializer.getInstance().deserialize(bytes);

        StrategyAllocationProto expected = parent.getProto().getStrategyAllocation();
        assertSameAllocation(expected, copy.getProto().getStrategyAllocation());
        assertSameAllocation(expected, copy.getStrategyAllocation().getProto());
    }

    @Test
    void mutatingTheParentAfterTheBuild_leavesTheChildUnchanged() {
        Transaction parent = parent(TransactionType.BUY, allocation());
        Transaction cash = cashChildOf(parent);
        StrategyAllocationProto before = cash.getProto().getStrategyAllocation();

        parent.getStrategyAllocation().addAllocation(
                new Strategy(UUID.randomUUID(), "Other", null, AS_OF), new BigDecimal("0.1"));

        assertEquals(3, parent.getStrategyAllocation().getAllocations().size());
        assertEquals(before, cash.getProto().getStrategyAllocation());
        assertEquals(2, cash.getStrategyAllocation().getAllocations().size());
    }

    @Test
    void bondBuy_maturationUnchanged_itsCashChildInherits() {
        BondSecurity bond = new BondSecurity(UUID.randomUUID(), "US Treasury", AS_OF, CashSecurity.USD);
        bond.setFaceValue(BigDecimal.valueOf(1000));
        bond.setIssueDate(LocalDate.of(2025, 11, 15));
        bond.setMaturityDate(LocalDate.of(2031, 11, 15));
        Price price = new Price(UUID.randomUUID(), BigDecimal.valueOf(99), bond, AS_OF);
        StrategyAllocation allocation = allocation();
        @SuppressWarnings("deprecation")
        Transaction buy = new Transaction(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                TRADE_DATE, SETTLEMENT_DATE, BigDecimal.valueOf(100_000), bond, TransactionType.BUY,
                allocation, AS_OF);

        Transaction maturation = buy.getChildTransactions().stream()
                .filter(t -> t.getTransactionType() == TransactionType.MATURATION).findFirst().orElseThrow();
        // The maturation child is built as before LM-653: it holds the parent's wrapper.
        assertSame(allocation, maturation.getStrategyAllocation());
        assertEquals(LocalDate.of(2031, 11, 15), maturation.getTradeDate());
        assertEquals(LocalDate.of(2031, 11, 17), maturation.getSettlementDate());
        assertEquals(0, BigDecimal.valueOf(100_000).compareTo(maturation.getQuantity()));

        StrategyAllocationProto expected = buy.getProto().getStrategyAllocation();
        assertSameAllocation(expected, buy.getCashTransaction().getProto().getStrategyAllocation());
        Transaction maturityCash = maturation.getCashTransaction();
        assertEquals(TransactionType.DEPOSIT, maturityCash.getTransactionType());
        assertEquals(0, BigDecimal.valueOf(100_000).compareTo(maturityCash.getQuantity()));
        assertSameAllocation(expected, maturityCash.getProto().getStrategyAllocation());
    }
}
