package common.models.transaction;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.errors.ModelValidationException;
import common.models.price.Price;
import common.models.security.BondSecurity;
import common.models.security.Security;
import common.models.security.SecurityRules;
import fintekkers.models.position.PositionStatusProto;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.SettlementStatusProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.DummyEquityObjects;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** LM-255: transaction validation reuses the shared security rules. */
class TransactionRulesTest {

    private static final LocalDate ISSUE = LocalDate.of(2024, 1, 15);
    private static final LocalDate MATURITY = LocalDate.of(2034, 1, 15);

    /** A bond identified only by its bond_details (no explicit product_type). */
    private static SecurityProto bond(UUID id, BigDecimal faceValue, LocalDate issue, LocalDate maturity) {
        BondDetailsProto.Builder bd = BondDetailsProto.newBuilder();
        if (faceValue != null) bd.setFaceValue(ProtoSerializationUtil.serializeBigDecimal(faceValue));
        if (issue != null) bd.setIssueDate(ProtoSerializationUtil.serializeLocalDate(issue));
        if (maturity != null) bd.setMaturityDate(ProtoSerializationUtil.serializeLocalDate(maturity));
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(id))
                .setBondDetails(bd)
                .build();
    }

    private static TransactionProto txn(SecurityProto security) {
        return TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setSecurity(security)
                .build();
    }

    private static Set<String> fields(List<FieldViolationProto> violations) {
        return violations.stream().map(FieldViolationProto::getField).collect(Collectors.toSet());
    }

    private static void assertComplete(List<FieldViolationProto> violations, UUID id) {
        for (FieldViolationProto v : violations) {
            assertFalse(v.getField().isEmpty(), "field must be set");
            assertTrue(v.hasObjectId(), "object_id must be set");
            assertEquals(id, ProtoSerializationUtil.deserializeUUID(v.getObjectId()));
            assertFalse(v.getMessage().isEmpty(), "message must be set");
        }
    }

    @Test
    void addCashImpact_missingFaceValue_throwsTypedError() {
        UUID id = UUID.randomUUID();
        BondSecurity security = (BondSecurity) Security.fromProto(bond(id, null, ISSUE, MATURITY));
        Price price = new Price(UUID.randomUUID(), BigDecimal.valueOf(99), security, ZonedDateTime.now());
        Transaction transaction = new Transaction(
                UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(), price,
                LocalDate.now(), LocalDate.now().plusDays(2), BigDecimal.valueOf(100_000),
                security, TransactionType.BUY, null, ZonedDateTime.now(), null,
                "No trade name", PositionStatusProto.HYPOTHETICAL);

        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> Transaction.addCashImpact(transaction));
        assertInstanceOf(IllegalArgumentException.class, e);
        assertEquals(SecurityRules.FACE_VALUE, e.getField());
        assertEquals(id, e.getObjectId());
        assertEquals(security.getID(), e.getObjectId());

        // TransactionRules reports the same field, prefixed, for the same security.
        List<FieldViolationProto> violations = TransactionRules.validate(txn(security.getProto()));
        assertEquals(Set.of("security." + SecurityRules.FACE_VALUE), fields(violations));
        assertComplete(violations, id);
    }

    @Test
    void sameRequiredFieldsOnBothPaths() {
        UUID id = UUID.randomUUID();
        SecurityProto security = bond(id, null, null, MATURITY);

        List<FieldViolationProto> violations = TransactionRules.validate(txn(security));
        Set<String> expected = SecurityRules.requiredFields(security).stream()
                .map(f -> TransactionRules.SECURITY_PREFIX + f)
                .collect(Collectors.toSet());
        assertEquals(expected, fields(violations));
        assertEquals(2, violations.size());
        assertComplete(violations, id);
    }

    @Test
    void twoBadFields_returnsBoth() {
        UUID id = UUID.randomUUID();
        TransactionProto p = txn(bond(id, null, ISSUE, ISSUE));

        List<FieldViolationProto> violations = TransactionRules.validate(p);
        assertEquals(Set.of("security." + SecurityRules.FACE_VALUE, "security." + SecurityRules.MATURITY_DATE),
                fields(violations));
        assertEquals(2, violations.size());
        assertComplete(violations, id);

        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> TransactionRules.requireValid(p));
        assertEquals(violations, e.getViolations());
    }

    @Test
    void validTransaction_returnsEmpty() {
        TransactionProto p = txn(bond(UUID.randomUUID(), BigDecimal.valueOf(1000), ISSUE, MATURITY));
        assertEquals(List.of(), TransactionRules.validate(p));
        assertDoesNotThrow(() -> TransactionRules.requireValid(p));
    }

    /** LM-438: the shared child-structure cases, the same in Python, Rust and JS. */
    @Test
    void childStructure_sharedFixtureCases() throws Exception {
        Map<String, JsonObject> cases = TransactionChildrenFixture.cases();
        assertEquals(Set.of("valid_buy", "valid_sell", "two_cash_children", "duplicate_child_ids",
                "maturation_with_two_cash", "children_without_uuid", "valid_paydown", "paydown_offset_link",
                "paydown_missing_offset", "paydown_two_offsets", "paydown_offset_not_cash",
                "paydown_quantity_mismatch", "paydown_quantity_tiny_mismatch"), cases.keySet());
        for (Map.Entry<String, JsonObject> c : cases.entrySet()) {
            String name = c.getKey();
            List<FieldViolationProto> actual = TransactionRules.validate(TransactionChildrenFixture.proto(name));
            JsonArray expected = c.getValue().getAsJsonArray("violations");
            assertEquals(expected.size(), actual.size(), name + ": " + actual);
            for (int i = 0; i < expected.size(); i++) {
                JsonObject want = expected.get(i).getAsJsonObject();
                FieldViolationProto got = actual.get(i);
                assertEquals(want.get("field").getAsString(), got.getField(), name);
                assertEquals(UUID.fromString(want.get("object_id").getAsString()),
                        ProtoSerializationUtil.deserializeUUID(got.getObjectId()), name);
                if (want.has("message_prefix")) {
                    assertTrue(got.getMessage().startsWith(want.get("message_prefix").getAsString()),
                            name + ": " + got.getMessage());
                }
                for (JsonElement id : want.getAsJsonArray("message_ids")) {
                    assertTrue(got.getMessage().contains(id.getAsString()), name + ": " + got.getMessage());
                }
            }
        }
    }

    @Test
    void twoCashChildren_requireValidThrows() throws Exception {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> TransactionRules.requireValid(TransactionChildrenFixture.proto("two_cash_children")));
        assertEquals("child_transactions[1]", e.getField());
        assertTrue(e.getViolations().get(0).getMessage().startsWith(TransactionRules.SECOND_CASH_CHILD));
    }

    @Test
    void linkSecurity_returnsEmptyWithoutFetching() {
        Security.Fetcher previous = Security.getFetcher();
        Security.setFetcher((uuid, asOf) -> fail("validator must not fetch a link security"));
        try {
            TransactionProto p = txn(Security.linkOfLatest(UUID.randomUUID()));
            assertEquals(List.of(), TransactionRules.validate(p));
        } finally {
            Security.setFetcher(previous);
        }
    }

    // ---- LM-645: settlement lifecycle ----

    private static final UUID TXN_ID = UUID.randomUUID();
    private static final LocalDate SETTLE = LocalDate.of(2026, 12, 24);

    private static TransactionProto.Builder settlement(SettlementStatusProto status, LocalDate settlementDate,
                                                       boolean cancelled) {
        TransactionProto.Builder b = TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(TXN_ID))
                .setTransactionType(TransactionTypeProto.BUY)
                .setSettlementStatus(status)
                .setIsCancelled(cancelled);
        if (settlementDate != null) b.setSettlementDate(ProtoSerializationUtil.serializeLocalDate(settlementDate));
        return b;
    }

    private static TransactionProto state(SettlementStatusProto status, boolean cancelled) {
        return settlement(status, SETTLE, cancelled).build();
    }

    /** Exactly one violation, on this field, for TXN_ID, with this message. */
    private static void assertOneViolation(List<FieldViolationProto> violations, String field, String message) {
        assertEquals(1, violations.size(), violations.toString());
        FieldViolationProto v = violations.get(0);
        assertEquals(field, v.getField());
        assertEquals(TXN_ID, ProtoSerializationUtil.deserializeUUID(v.getObjectId()));
        assertEquals(message, v.getMessage());
    }

    /** LM-645 metric 1. */
    @ParameterizedTest
    @EnumSource(value = SettlementStatusProto.class, names = {"PENDING", "SETTLED"})
    void validate_pendingOrSettledWithoutSettlementDate_violatesSettlementDate(SettlementStatusProto status) {
        List<FieldViolationProto> violations = TransactionRules.validate(settlement(status, null, false).build());

        assertOneViolation(violations, TransactionRules.SETTLEMENT_DATE, TransactionRules.SETTLEMENT_DATE_REQUIRED);
    }

    /** LM-645 guardrail 2: UNSPECIFIED, unset and an unrecognised number pass without a settlement_date. */
    @Test
    void validate_unspecifiedOrUnsetStatus_passesAsToday() {
        TransactionProto unset = TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(TXN_ID))
                .setTransactionType(TransactionTypeProto.BUY).build();
        TransactionProto unspecified = settlement(SettlementStatusProto.UNSPECIFIED, null, false).build();
        TransactionProto unrecognised = unset.toBuilder().setSettlementStatusValue(99).build();

        assertEquals(List.of(), TransactionRules.validate(unset));
        assertEquals(List.of(), TransactionRules.validate(unspecified));
        assertEquals(List.of(), TransactionRules.validate(unrecognised));
    }

    /** LM-645 metric 4: a FEE on an inline non-cash security is one violation on security. */
    @Test
    void validate_feeOnNonCash_violatesSecurity() {
        TransactionProto fee = TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(TXN_ID))
                .setTransactionType(TransactionTypeProto.FEE)
                .setSecurity(bond(UUID.randomUUID(), BigDecimal.valueOf(1000), ISSUE, MATURITY))
                .build();

        assertOneViolation(TransactionRules.validate(fee), TransactionRules.SECURITY, TransactionRules.FEE_NOT_CASH);

        TransactionProto onCash = fee.toBuilder().setSecurity(SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setProductType(ProductTypeProto.CURRENCY)).build();
        assertEquals(List.of(), TransactionRules.validate(onCash));
    }

    /** LM-645 metric 2. */
    @Test
    void validateTransition_pendingDateChangeAndPendingToSettled_noViolations() {
        TransactionProto pending = state(SettlementStatusProto.PENDING, false);
        TransactionProto pendingMoved = settlement(SettlementStatusProto.PENDING, SETTLE.plusDays(3), false).build();
        TransactionProto settled = settlement(SettlementStatusProto.SETTLED, SETTLE.plusDays(1), false).build();

        assertEquals(List.of(), TransactionRules.validateTransition(pending, pendingMoved));
        assertEquals(List.of(), TransactionRules.validateTransition(pending, settled));
    }

    /** LM-645 metric 3: SETTLED -> PENDING, and any change to a cancelled transaction, each violate. */
    @Test
    void validateTransition_settledToPendingAndCancelledChanges_violate() {
        assertOneViolation(TransactionRules.validateTransition(
                        state(SettlementStatusProto.SETTLED, false), state(SettlementStatusProto.PENDING, false)),
                TransactionRules.SETTLEMENT_STATUS, TransactionRules.SETTLED_TO_PENDING);

        // Cancelled, status changes (SETTLED -> PENDING would also be refused on its own).
        assertOneViolation(TransactionRules.validateTransition(
                        state(SettlementStatusProto.SETTLED, true), state(SettlementStatusProto.PENDING, true)),
                TransactionRules.SETTLEMENT_STATUS, TransactionRules.CANCELLED_FROZEN);

        // Cancelled -> not cancelled.
        assertOneViolation(TransactionRules.validateTransition(
                        state(SettlementStatusProto.PENDING, true), state(SettlementStatusProto.PENDING, false)),
                TransactionRules.IS_CANCELLED, TransactionRules.CANCELLED_FROZEN);

        // Cancelled PENDING -> cancelled SETTLED: PENDING -> SETTLED is allowed, but not once cancelled.
        assertOneViolation(TransactionRules.validateTransition(
                        state(SettlementStatusProto.PENDING, true), state(SettlementStatusProto.SETTLED, true)),
                TransactionRules.SETTLEMENT_STATUS, TransactionRules.CANCELLED_FROZEN);
    }

    /** LM-645 metric 3: the cancelled-is-frozen rules run before the UNSPECIFIED-may-move rule. */
    @Test
    void validateTransition_cancelledUnspecified_cannotUncancel() {
        assertOneViolation(TransactionRules.validateTransition(
                        state(SettlementStatusProto.UNSPECIFIED, true), state(SettlementStatusProto.UNSPECIFIED, false)),
                TransactionRules.IS_CANCELLED, TransactionRules.CANCELLED_FROZEN);
    }

    /** LM-645 owner ruling: moves the proto comments do not name are refused with a typed violation. */
    @Test
    void validateTransition_toUnspecifiedOrUnrecognised_violates() {
        for (SettlementStatusProto from : List.of(SettlementStatusProto.PENDING, SettlementStatusProto.SETTLED)) {
            List<FieldViolationProto> v = TransactionRules.validateTransition(
                    state(from, false), state(SettlementStatusProto.UNSPECIFIED, false));
            assertEquals(1, v.size());
            assertEquals(TransactionRules.SETTLEMENT_STATUS, v.get(0).getField());
            assertEquals(TransactionRules.SETTLEMENT_STATUS_MOVE_NOT_ALLOWED + ": " + from + " -> UNSPECIFIED",
                    v.get(0).getMessage());
        }
        TransactionProto unknown = state(SettlementStatusProto.PENDING, false).toBuilder()
                .setSettlementStatusValue(99).build();
        List<FieldViolationProto> v = TransactionRules.validateTransition(
                state(SettlementStatusProto.PENDING, false), unknown);
        assertEquals(1, v.size());
        assertEquals(TransactionRules.SETTLEMENT_STATUS_MOVE_NOT_ALLOWED + ": PENDING -> 99", v.get(0).getMessage());

        // UNSPECIFIED rows may enter the lifecycle, and a transaction may be cancelled.
        assertEquals(List.of(), TransactionRules.validateTransition(
                state(SettlementStatusProto.UNSPECIFIED, false), state(SettlementStatusProto.PENDING, false)));
        assertEquals(List.of(), TransactionRules.validateTransition(
                state(SettlementStatusProto.SETTLED, false), state(SettlementStatusProto.SETTLED, true)));
    }

    /** LM-645 guardrail 1: the throwing entry point is the typed input-error path. */
    @Test
    void requireValidTransition_settledToPending_throwsModelValidationException() {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> TransactionRules.requireValidTransition(
                        state(SettlementStatusProto.SETTLED, false), state(SettlementStatusProto.PENDING, false)));

        assertOneViolation(e.getViolations(), TransactionRules.SETTLEMENT_STATUS, TransactionRules.SETTLED_TO_PENDING);
        assertDoesNotThrow(() -> TransactionRules.requireValidTransition(
                state(SettlementStatusProto.PENDING, false), state(SettlementStatusProto.SETTLED, false)));
    }
}
