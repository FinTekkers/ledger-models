package common.models.transaction;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.SettlementStatusProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-646: the settlement lifecycle fixture (test-fixtures/transaction-settlement/cases.json) against the LM-645
 * reference rules. Python, JS and Rust run the same cases, so each wrapper returns what Java returns.
 */
class TransactionSettlementRulesTest {
    private static final Path FIXTURE = Path.of("..", "test-fixtures", "transaction-settlement", "cases.json");

    /** One case per assertion in the LM-645 TransactionRulesTest settlement tests, plus the multi-violation cases. */
    static final Set<String> VALIDATE_CASES = Set.of(
            "pending_without_settlement_date", "settled_without_settlement_date",
            "pending_with_settlement_date", "settled_with_settlement_date",
            "unset_status_without_settlement_date", "unspecified_without_settlement_date",
            "unrecognised_status_without_settlement_date", "fee_on_non_cash", "fee_on_cash", "fee_on_link_security",
            "unknown_price_and_pending_without_settlement_date", "fee_on_non_cash_settled_without_settlement_date",
            "pending_dividend_deposit_without_settlement_date", "settled_dividend_deposit_without_settlement_date",
            "pending_deposit_without_dividend_id_without_settlement_date");
    static final Set<String> TRANSITION_CASES = Set.of(
            "pending_date_change", "pending_to_settled", "settled_to_pending", "cancelled_settled_to_pending",
            "cancelled_pending_uncancel", "cancelled_pending_to_settled", "cancelled_unspecified_uncancel",
            "cancelled_uncancel_and_status_change", "pending_to_unspecified", "settled_to_unspecified",
            "pending_to_unrecognised", "unrecognised_to_settled", "unspecified_to_pending", "unspecified_to_settled",
            "settled_to_cancelled", "next_without_uuid_uses_prior_uuid", "no_uuid_settled_to_pending");

    private static JsonObject fixture() throws IOException {
        try (Reader r = Files.newBufferedReader(FIXTURE, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    private static List<JsonObject> section(String name) throws IOException {
        List<JsonObject> out = new ArrayList<>();
        for (JsonElement e : fixture().getAsJsonArray(name)) out.add(e.getAsJsonObject());
        return out;
    }

    /** A name the enum does not have throws (valueOf), never reads as UNSPECIFIED. */
    static void setStatus(TransactionProto.Builder b, JsonElement status) {
        if (status.getAsJsonPrimitive().isNumber()) b.setSettlementStatusValue(status.getAsInt());
        else b.setSettlementStatus(SettlementStatusProto.valueOf(status.getAsString()));
    }

    private static void setCommon(TransactionProto.Builder b, JsonObject t) {
        if (t.has("uuid")) b.setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(t.get("uuid").getAsString())));
        if (t.has("settlement_status")) setStatus(b, t.get("settlement_status"));
        if (t.has("settlement_date")) {
            b.setSettlementDate(ProtoSerializationUtil.serializeLocalDate(
                    LocalDate.parse(t.get("settlement_date").getAsString())));
        }
    }

    private static TransactionProto transaction(JsonObject t) {
        TransactionProto.Builder b = TransactionProto.newBuilder();
        setCommon(b, t);
        if (t.has("transaction_type")) b.setTransactionType(TransactionTypeProto.valueOf(t.get("transaction_type").getAsString()));
        if (t.has("security")) {
            JsonObject s = t.getAsJsonObject("security");
            SecurityProto.Builder sb = SecurityProto.newBuilder()
                    .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(s.get("uuid").getAsString())));
            if (s.has("link")) sb.setIsLink(s.get("link").getAsBoolean());
            if (s.has("product_type")) sb.setProductType(ProductTypeProto.valueOf(s.get("product_type").getAsString()));
            b.setSecurity(sb);
        }
        if (t.has("price")) {
            JsonObject p = t.getAsJsonObject("price");
            b.setPrice(PriceProto.newBuilder()
                    .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(p.get("uuid").getAsString())))
                    .setPriceType(PriceTypeProto.valueOf(p.get("price_type").getAsString())));
        }
        if (t.has("dividend_id")) {
            b.setDividendId(ProtoSerializationUtil.serializeUUID(UUID.fromString(t.get("dividend_id").getAsString())));
        }
        return b.build();
    }

    private static TransactionProto state(JsonObject t) {
        TransactionProto.Builder b = TransactionProto.newBuilder().setTransactionType(TransactionTypeProto.BUY);
        setCommon(b, t);
        if (t.has("is_cancelled")) b.setIsCancelled(t.get("is_cancelled").getAsBoolean());
        return b.build();
    }

    private static void assertViolations(String name, JsonArray want, List<FieldViolationProto> actual) {
        assertEquals(want.size(), actual.size(), name + ": " + actual);
        for (int i = 0; i < want.size(); i++) {
            JsonObject w = want.get(i).getAsJsonObject();
            FieldViolationProto got = actual.get(i);
            assertEquals(w.get("field").getAsString(), got.getField(), name);
            assertEquals(w.get("message").getAsString(), got.getMessage(), name);
            if (w.get("object_id").isJsonNull()) {
                assertFalse(got.hasObjectId(), name);
            } else {
                assertEquals(UUID.fromString(w.get("object_id").getAsString()),
                        ProtoSerializationUtil.deserializeUUID(got.getObjectId()), name);
            }
        }
    }

    private static Set<String> names(List<JsonObject> cases) {
        Set<String> out = new LinkedHashSet<>();
        for (JsonObject c : cases) assertTrue(out.add(c.get("name").getAsString()), "duplicate " + c.get("name"));
        return out;
    }

    @Test
    void fixtureHasEveryCase() throws IOException {
        assertEquals(VALIDATE_CASES, names(section("validate")));
        assertEquals(TRANSITION_CASES, names(section("transitions")));
    }

    @Test
    void validate_everyFixtureCaseMatchesTheReference() throws IOException {
        for (JsonObject c : section("validate")) {
            String name = c.get("name").getAsString();
            assertViolations(name, c.getAsJsonArray("violations"),
                    TransactionRules.validate(transaction(c.getAsJsonObject("transaction"))));
        }
    }

    @Test
    void validateTransition_everyFixtureCaseMatchesTheReference() throws IOException {
        for (JsonObject c : section("transitions")) {
            String name = c.get("name").getAsString();
            assertViolations(name, c.getAsJsonArray("violations"), TransactionRules.validateTransition(
                    state(c.getAsJsonObject("prior")), state(c.getAsJsonObject("next"))));
        }
    }

    @Test
    void unknownStatusName_failsLoudly() {
        Function<String, TransactionProto> build = name -> {
            TransactionProto.Builder b = TransactionProto.newBuilder();
            setStatus(b, new Gson().toJsonTree(name));
            return b.build();
        };
        assertEquals(SettlementStatusProto.SETTLED, build.apply("SETTLED").getSettlementStatus());
        assertThrows(IllegalArgumentException.class, () -> build.apply("SETLED"));
    }

    @Test
    void fee_directionIsMinusOne() {
        assertEquals(0, BigDecimal.valueOf(-1).compareTo(TransactionType.FEE.getDirectionMultiplier()));
    }
}
