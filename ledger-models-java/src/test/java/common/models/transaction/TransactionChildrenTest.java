package common.models.transaction;

import common.models.errors.ModelValidationException;
import common.models.errors.transaction.InvalidChildTransactionException;
import common.models.price.Price;
import common.models.security.BondSecurity;
import common.models.security.CashSecurity;
import common.models.security.Security;
import fintekkers.models.position.PositionStatusProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.SettlementStatusProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.DummyEquityObjects;
import testutil.Options;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** LM-438: a transaction has at most one cash child, refused when it is added. */
class TransactionChildrenTest {

    /** Long-form ctor: no cash or derived children. */
    private static Transaction trade(Security security, TransactionType type, BigDecimal quantity, Transaction parent) {
        Price price = new Price(UUID.randomUUID(), BigDecimal.valueOf(99), security, ZonedDateTime.now());
        return new Transaction(
                UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                LocalDate.now(), LocalDate.now().plusDays(2), quantity,
                security, type, null, ZonedDateTime.now(), parent,
                "No trade name", PositionStatusProto.HYPOTHETICAL);
    }

    private static Transaction equityBuy() {
        return trade(DummyEquityObjects.getDummySecurity(), TransactionType.BUY, BigDecimal.TEN, null);
    }

    private static Transaction cashChild(Transaction parent) {
        return trade(CashSecurity.USD, TransactionType.WITHDRAWAL, BigDecimal.valueOf(990), parent);
    }

    private static BondSecurity bond() {
        BondSecurity security = new BondSecurity(UUID.randomUUID(), "Issuer", ZonedDateTime.now(), CashSecurity.USD);
        security.setFaceValue(BigDecimal.valueOf(1000));
        security.setIssueDate(LocalDate.now().minusYears(1));
        security.setMaturityDate(LocalDate.now().plusYears(5));
        return security;
    }

    /** Short-form ctor: adds the cash child, and for a bond the maturation and its cash child. */
    private static Transaction bondBuy() {
        BondSecurity security = bond();
        Price price = new Price(UUID.randomUUID(), BigDecimal.valueOf(99), security, ZonedDateTime.now());
        return new Transaction(
                UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                LocalDate.now(), LocalDate.now().plusDays(2), BigDecimal.valueOf(100_000),
                security, TransactionType.BUY, null, ZonedDateTime.now());
    }

    private static void assertNames(InvalidChildTransactionException e, UUID... ids) {
        for (UUID id : ids) assertTrue(e.getMessage().contains(id.toString()), id + " not in: " + e.getMessage());
        assertEquals(InvalidChildTransactionException.CHILD_TRANSACTIONS, e.getField());
        assertEquals(e.getParentId(), e.getObjectId());
        assertEquals(1, e.getViolations().size());
    }

    @Test
    void addChildTransaction_secondCash_throwsTypedErrorNamingParentAndBothChildren() {
        Transaction parent = equityBuy();
        Transaction first = cashChild(parent);
        parent.addChildTransaction(first);
        Transaction second = cashChild(parent);

        InvalidChildTransactionException e = assertThrows(InvalidChildTransactionException.class,
                () -> parent.addChildTransaction(second));
        assertInstanceOf(ModelValidationException.class, e);
        assertInstanceOf(IllegalArgumentException.class, e);
        assertEquals(parent.getID(), e.getParentId());
        assertEquals(second.getID(), e.getChildId());
        assertEquals(first.getID(), e.getOtherId());
        assertNames(e, parent.getID(), first.getID(), second.getID());
        assertTrue(e.getMessage().contains("already has a cash impact"));
        assertEquals(List.of(first), parent.getChildTransactions());
    }

    @Test
    void addCashImpactTwice_throwsTypedErrorNamingParentAndBothChildren() {
        Transaction parent = equityBuy();
        Transaction.addCashImpact(parent);
        Transaction first = parent.getCashTransaction();
        assertNotNull(first);

        InvalidChildTransactionException e = assertThrows(InvalidChildTransactionException.class,
                () -> Transaction.addCashImpact(parent));
        assertEquals(first.getID(), e.getOtherId());
        assertNotEquals(first.getID(), e.getChildId());
        assertNames(e, parent.getID(), first.getID(), e.getChildId());
        assertEquals(1, parent.getChildTransactions().size());
    }

    @Test
    void bondBuy_secondCashOnMaturation_throwsTypedErrorNamingMaturationAndBothChildren() {
        Transaction buy = bondBuy();
        Transaction maturation = buy.getChildTransactions().stream()
                .filter(t -> t.getTransactionType() == TransactionType.MATURATION)
                .findFirst().orElseThrow();
        Transaction first = maturation.getCashTransaction();
        assertNotNull(first);

        InvalidChildTransactionException e = assertThrows(InvalidChildTransactionException.class,
                () -> Transaction.addCashImpact(maturation));
        assertEquals(maturation.getID(), e.getParentId());
        assertEquals(first.getID(), e.getOtherId());
        assertNames(e, maturation.getID(), first.getID(), e.getChildId());
        assertEquals(1, maturation.getChildTransactions().size());
    }

    @Test
    void addChildTransaction_childOfAnotherTransaction_throwsWrongParent() {
        Transaction parent = equityBuy();
        Transaction other = equityBuy();
        Transaction child = cashChild(other);

        InvalidChildTransactionException e = assertThrows(InvalidChildTransactionException.class,
                () -> parent.addChildTransaction(child));
        assertEquals(child.getID(), e.getChildId());
        assertEquals(other.getID(), e.getOtherId());
        assertNames(e, parent.getID(), child.getID(), other.getID());
        assertSame(other, child.getParentTransaction());
        assertTrue(parent.getChildTransactions().isEmpty());
    }

    @Test
    void addChildTransaction_nullParent_getsThisTransactionAsParent() {
        Transaction parent = equityBuy();
        Transaction child = cashChild(null);
        assertNull(child.getParentTransaction());

        parent.addChildTransaction(child);
        assertSame(parent, child.getParentTransaction());
        assertSame(child, parent.getCashTransaction());
    }

    @Test
    void addChildTransaction_sameInstanceTwice_throwsDuplicateId() {
        Transaction parent = bondBuy();
        Transaction maturation = parent.getChildTransactions().get(1);

        InvalidChildTransactionException e = assertThrows(InvalidChildTransactionException.class,
                () -> parent.addChildTransaction(maturation));
        assertEquals(maturation.getID(), e.getChildId());
        assertNames(e, parent.getID(), maturation.getID());
        assertEquals(2, parent.getChildTransactions().size());
    }

    @Test
    void addChildTransaction_repeatedId_throwsDuplicateId() {
        Transaction parent = equityBuy();
        Transaction first = trade(bond(), TransactionType.MATURATION, BigDecimal.valueOf(1000), parent);
        parent.addChildTransaction(first);
        TransactionProto copy = first.getProto().toBuilder().clearChildTransactions().build();
        Transaction sameId = new Transaction(copy);
        assertEquals(first.getID(), sameId.getID());

        InvalidChildTransactionException e = assertThrows(InvalidChildTransactionException.class,
                () -> parent.addChildTransaction(sameId));
        assertNames(e, parent.getID(), first.getID());
    }

    @Test
    void oneOrNoCashChild_buildsAsToday() {
        Transaction none = equityBuy();
        assertNull(none.getCashTransaction());
        assertTrue(none.getChildTransactions().isEmpty());

        Transaction one = DummyEquityObjects.getDummyTransaction();
        assertEquals(1, one.getChildTransactions().size());
        Transaction cash = one.getCashTransaction();
        assertNotNull(cash);
        assertSame(one, cash.getParentTransaction());
    }

    @Test
    void bondBuy_noLinkResolver_buildsOneMaturationWithOneCashChild() {
        Security.Fetcher previous = Security.getFetcher();
        Security.setFetcher((uuid, asOf) -> fail("building a bond BUY must not fetch a security"));
        try {
            Transaction buy = bondBuy();
            assertEquals(2, buy.getChildTransactions().size());
            assertNotNull(buy.getCashTransaction());
            List<Transaction> maturations = buy.getChildTransactions().stream()
                    .filter(t -> t.getTransactionType() == TransactionType.MATURATION).toList();
            assertEquals(1, maturations.size());
            Transaction maturation = maturations.get(0);
            assertEquals(1, maturation.getChildTransactions().size());
            assertNotNull(maturation.getCashTransaction());
        } finally {
            Security.setFetcher(previous);
        }
    }

    @Test
    void storedTwoCashChildren_loadsAndGetCashTransactionNamesParentAndBothChildren() throws Exception {
        TransactionProto stored = TransactionChildrenFixture.proto("two_cash_children");
        Transaction loaded = assertDoesNotThrow(() -> new Transaction(stored));
        assertEquals(2, loaded.getChildTransactions().size());

        RuntimeException e = assertThrows(RuntimeException.class, loaded::getCashTransaction);
        assertFalse(e instanceof ModelValidationException, "read-time guard stays a plain RuntimeException");
        assertEquals(RuntimeException.class, e.getClass());
        for (TransactionProto p : List.of(stored, stored.getChildTransactions(0), stored.getChildTransactions(1))) {
            String id = ProtoSerializationUtil.deserializeUUID(p.getUuid()).toString();
            assertTrue(e.getMessage().contains(id), id + " not in: " + e.getMessage());
        }
    }

    @Test
    void validBuyAndSell_serializeToGoldenBytes() throws Exception {
        for (String name : List.of("valid_buy", "valid_sell")) {
            byte[] golden = Files.readAllBytes(TransactionChildrenFixture.DIR.resolve(name + ".bin"));
            byte[] actual = new Transaction(TransactionChildrenFixture.proto(name)).getProto().toByteArray();
            assertArrayEquals(golden, actual, name);
        }
    }

    /**
     * LM-603: a principal paydown's cash child is its one PRINCIPAL_PAYDOWN_OFFSET,
     * on cash, for the face returned at par (no scaling or rounding), and the
     * built paydown passes {@link TransactionRules#validate}.
     */
    @Test
    void addCashImpact_principalPaydown_hasOneCashOffsetChildAtPar() {
        BigDecimal face = new BigDecimal("58823.529411764706");
        BondSecurity bond = bond();
        Price par = new Price(UUID.randomUUID(), BigDecimal.valueOf(100), bond, ZonedDateTime.now(),
                PriceTypeProto.PERCENTAGE);
        Transaction paydown = new Transaction(
                UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), par,
                LocalDate.now(), LocalDate.now().plusDays(2), face,
                bond, TransactionType.PRINCIPAL_PAYDOWN, null, ZonedDateTime.now(), null,
                "No trade name", PositionStatusProto.HYPOTHETICAL);

        Transaction.addCashImpact(paydown);

        List<Transaction> offsets = paydown.getChildTransactions().stream()
                .filter(t -> t.getTransactionType() == TransactionType.PRINCIPAL_PAYDOWN_OFFSET).toList();
        assertEquals(1, offsets.size());
        assertEquals(1, paydown.getChildTransactions().size());
        Transaction offset = offsets.get(0);
        assertTrue(offset.getSecurity().isCash());
        assertTrue(offset.getQuantity().signum() > 0);
        assertEquals(0, face.compareTo(offset.getQuantity()));
        assertSame(offset, paydown.getCashTransaction());
        assertEquals(List.of(), TransactionRules.validate(paydown.getProto()));
    }

    /** LM-603 metric 2: no WITHDRAWAL (or DEPOSIT) child for a paydown. */
    @Test
    void createCashTransaction_principalPaydown_hasNoWithdrawalChild() {
        Transaction paydown = trade(bond(), TransactionType.PRINCIPAL_PAYDOWN, BigDecimal.valueOf(1000), null);

        Transaction.addCashImpact(paydown);

        assertTrue(paydown.getChildTransactionsRecursively().stream()
                .noneMatch(t -> t.getTransactionType() == TransactionType.WITHDRAWAL
                        || t.getTransactionType() == TransactionType.DEPOSIT));
    }

    /** LM-603 guardrail 1: an offset on a bond keeps its pre-LM-603 WITHDRAWAL child at par. */
    @Test
    void addCashImpact_offsetOnBond_keepsWithdrawalAtPar() {
        BigDecimal face = new BigDecimal("58823.529411764706");
        Transaction offset = trade(bond(), TransactionType.PRINCIPAL_PAYDOWN_OFFSET, face, null);

        Transaction.addCashImpact(offset);

        assertEquals(1, offset.getChildTransactions().size());
        Transaction cash = offset.getChildTransactions().get(0);
        assertEquals(TransactionType.WITHDRAWAL, cash.getTransactionType());
        assertEquals(0, face.compareTo(cash.getQuantity()));
    }

    @Test
    void addCashImpact_offsetOnCash_addsNoChild() {
        Transaction offset = trade(CashSecurity.USD, TransactionType.PRINCIPAL_PAYDOWN_OFFSET, BigDecimal.TEN, null);

        Transaction.addCashImpact(offset);

        assertTrue(offset.getChildTransactions().isEmpty());
    }

    /** LM-603 guardrail 1: the maturation pair still books a DEPOSIT and a WITHDRAWAL at par. */
    @Test
    void addCashImpact_maturationPair_unchanged() {
        BigDecimal face = new BigDecimal("58823.529411764706");
        Transaction maturation = trade(bond(), TransactionType.MATURATION, face, null);
        Transaction offset = trade(bond(), TransactionType.MATURATION_OFFSET, face, null);

        Transaction.addCashImpact(maturation);
        Transaction.addCashImpact(offset);

        Transaction cashIn = maturation.getCashTransaction();
        assertEquals(TransactionType.DEPOSIT, cashIn.getTransactionType());
        assertEquals(0, face.compareTo(cashIn.getQuantity()));
        Transaction cashOut = offset.getCashTransaction();
        assertEquals(TransactionType.WITHDRAWAL, cashOut.getTransactionType());
        assertEquals(0, face.compareTo(cashOut.getQuantity()));
    }

    // ---- LM-645: FEE and settlement status on cash children ----

    /** Writes and reads back through TransactionSerializer, as a stored row loads. */
    private static Transaction decode(TransactionProto proto) {
        return TransactionSerializer.getInstance().deserialize(proto);
    }

    /** LM-645 metric 4: a FEE decoded from a proto on cash is FEE, direction -1, and gets no cash child. */
    @Test
    void feeOnCash_decoded_noCashChild_directionMinusOne() {
        TransactionProto proto = trade(CashSecurity.USD, TransactionType.FEE, BigDecimal.TEN, null).getProto();
        assertEquals(TransactionTypeProto.FEE, proto.getTransactionType());

        Transaction fee = decode(proto);
        Transaction.addCashImpact(fee);

        assertEquals(TransactionType.FEE, fee.getTransactionType());
        assertEquals(0, BigDecimal.valueOf(-1).compareTo(fee.getTransactionType().getDirectionMultiplier()));
        assertTrue(fee.getChildTransactions().isEmpty());
        assertNull(fee.getCashTransaction());
    }

    /** LM-645 metric 4, guardrail 1: a FEE on a non-cash security is a typed error on security. */
    @Test
    void feeOnNonCash_throwsModelValidationExceptionOnSecurity() {
        Transaction fee = trade(DummyEquityObjects.getDummySecurity(), TransactionType.FEE, BigDecimal.TEN, null);

        ModelValidationException e = assertThrows(ModelValidationException.class, () -> Transaction.addCashImpact(fee));

        assertNotEquals(RuntimeException.class, e.getClass());
        assertFalse(e.getMessage().contains("SHOULDN'T GET HERE"));
        assertEquals(1, e.getViolations().size());
        assertEquals(TransactionRules.SECURITY, e.getField());
        assertEquals(fee.getID(), e.getObjectId());
        assertEquals(TransactionRules.FEE_NOT_CASH, e.getViolations().get(0).getMessage());
        assertTrue(fee.getChildTransactions().isEmpty());
    }

    /** LM-645 metric 5: the cash child of a decoded non-cash trade copies its settlement_status. */
    @ParameterizedTest
    @EnumSource(value = SettlementStatusProto.class, names = {"PENDING", "SETTLED"})
    void cashChild_copiesSettlementStatus_fromDecodedProto(SettlementStatusProto status) {
        TransactionProto proto = equityBuy().getProto().toBuilder().setSettlementStatus(status).build();

        Transaction buy = decode(proto);
        Transaction.addCashImpact(buy);

        assertEquals(status, buy.getSettlementStatus());
        assertEquals(status, buy.getCashTransaction().getSettlementStatus());
        assertEquals(status, buy.getProto().getChildTransactions(0).getSettlementStatus());
    }

    /** LM-645 metric 5: the short constructor adds the cash child first; the setter keeps it in step. */
    @Test
    void cashChild_copiesSettlementStatus_whenSetAfterConstruction() {
        Transaction buy = DummyEquityObjects.getDummyTransaction();
        Transaction cash = buy.getCashTransaction();
        assertEquals(SettlementStatusProto.UNSPECIFIED, cash.getSettlementStatus());

        buy.setSettlementStatus(SettlementStatusProto.PENDING);
        assertEquals(SettlementStatusProto.PENDING, buy.getSettlementStatus());
        assertEquals(SettlementStatusProto.PENDING, cash.getSettlementStatus());

        buy.setSettlementStatus(SettlementStatusProto.SETTLED);
        assertEquals(SettlementStatusProto.SETTLED, buy.getSettlementStatus());
        assertEquals(SettlementStatusProto.SETTLED, cash.getSettlementStatus());
    }

    /** LM-645 guardrail 2: an unset status builds the same cash child as today, and writes status 0. */
    @Test
    void unspecifiedStatus_buildsCashChildAsToday() {
        Transaction buy = decode(equityBuy().getProto());
        Transaction.addCashImpact(buy);

        Transaction cash = buy.getCashTransaction();
        assertEquals(1, buy.getChildTransactions().size());
        assertEquals(TransactionType.WITHDRAWAL, cash.getTransactionType());
        assertEquals(0, BigDecimal.valueOf(990).compareTo(cash.getQuantity()));
        assertEquals(SettlementStatusProto.UNSPECIFIED, buy.getSettlementStatus());
        assertEquals(SettlementStatusProto.UNSPECIFIED, cash.getSettlementStatus());
        assertEquals(0, buy.getProto().getSettlementStatusValue());
        assertEquals(0, buy.getProto().getChildTransactions(0).getSettlementStatusValue());
    }

    /** LM-645 guardrail 3: BUY, SELL, DEPOSIT and WITHDRAWAL keep today's cash children and directions. */
    @Test
    void buySellDepositWithdrawal_childrenAndDirectionsUnchanged() {
        assertEquals(0, BigDecimal.ONE.compareTo(TransactionType.BUY.getDirectionMultiplier()));
        assertEquals(0, BigDecimal.valueOf(-1).compareTo(TransactionType.SELL.getDirectionMultiplier()));
        assertEquals(0, BigDecimal.ONE.compareTo(TransactionType.DEPOSIT.getDirectionMultiplier()));
        assertEquals(0, BigDecimal.valueOf(-1).compareTo(TransactionType.WITHDRAWAL.getDirectionMultiplier()));

        // Equity at 99, quantity 10: the cash child is 990.
        Transaction buy = trade(DummyEquityObjects.getDummySecurity(), TransactionType.BUY, BigDecimal.TEN, null);
        Transaction.addCashImpact(buy);
        assertEquals(1, buy.getChildTransactions().size());
        assertEquals(TransactionType.WITHDRAWAL, buy.getCashTransaction().getTransactionType());
        assertEquals(0, BigDecimal.valueOf(990).compareTo(buy.getCashTransaction().getQuantity()));
        assertTrue(buy.getCashTransaction().getSecurity().isCash());

        Transaction sell = trade(DummyEquityObjects.getDummySecurity(), TransactionType.SELL, BigDecimal.TEN, null);
        Transaction.addCashImpact(sell);
        assertEquals(1, sell.getChildTransactions().size());
        assertEquals(TransactionType.DEPOSIT, sell.getCashTransaction().getTransactionType());
        assertEquals(0, BigDecimal.valueOf(990).compareTo(sell.getCashTransaction().getQuantity()));

        for (TransactionType type : List.of(TransactionType.DEPOSIT, TransactionType.WITHDRAWAL)) {
            Transaction onCash = trade(CashSecurity.USD, type, BigDecimal.TEN, null);
            Transaction.addCashImpact(onCash);
            assertTrue(onCash.getChildTransactions().isEmpty(), type + " on cash has no cash child");
        }
    }

    /** LM-686: an option booked through the short-form constructor, which adds its cash child. */
    private static Transaction optionTrade(SecurityProto option, TransactionType type, String quantity, String price) {
        Security security = Security.fromProto(option);
        Price p = new Price(UUID.randomUUID(), new BigDecimal(price), security, ZonedDateTime.now());
        return new Transaction(
                UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), p,
                LocalDate.now(), LocalDate.now().plusDays(1), new BigDecimal(quantity),
                security, type, null, ZonedDateTime.now());
    }

    /** LM-686 metric 1: quantity x per-share price x contract multiplier for the Amazon 265 call. */
    @Test
    void amazonCall_cashLegIsScaledByTheContractMultiplier() {
        Transaction buy = optionTrade(Options.amazonCall(), TransactionType.BUY, "10", "1.42");
        assertEquals(TransactionType.WITHDRAWAL, buy.getCashTransaction().getTransactionType());
        assertEquals(0, new BigDecimal("1420").compareTo(buy.getCashTransaction().getQuantity()),
                buy.getCashTransaction().getQuantity().toPlainString());

        Transaction sell = optionTrade(Options.amazonCall(), TransactionType.SELL, "4", "2.00");
        assertEquals(TransactionType.DEPOSIT, sell.getCashTransaction().getTransactionType());
        assertEquals(0, new BigDecimal("800").compareTo(sell.getCashTransaction().getQuantity()),
                sell.getCashTransaction().getQuantity().toPlainString());
    }

    /** LM-686 metric 3: an option with no multiplier fails at the cash leg with the typed input error. */
    @Test
    void optionWithNoMultiplier_cashLegRaisesTheTypedInputError() {
        SecurityProto noMultiplier = Options.option(Options.amazonCallDetails().clearMultiplier());
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> optionTrade(noMultiplier, TransactionType.BUY, "10", "1.42"));
        assertEquals(1, e.getViolations().size());
        assertEquals("option_details.multiplier", e.getField());
    }
}
