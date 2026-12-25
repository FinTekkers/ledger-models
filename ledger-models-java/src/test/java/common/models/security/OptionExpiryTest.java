package common.models.security;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.InvalidProtocolBufferException;
import common.models.errors.ModelValidationException;
import common.models.transaction.TransactionRules;
import fintekkers.models.security.EquityDetailsProto;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.transaction.TransactionTypeProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-687: the option expiry rule and the trade-after-expiry transaction rule,
 * driven by the shared cases in test-fixtures/golden/lm-687.json (also read by
 * Python test_option_expiry.py, JS option_expiry.test.ts and Rust
 * tests/option_expiry_test.rs, so every language returns the same states).
 * A missing fixture fails; it is never skipped. No store or client is built:
 * the rule is pure.
 */
class OptionExpiryTest {

    private static final Path FIXTURE = Path.of("..", "test-fixtures", "golden", "lm-687.json");

    private static JsonObject fixture() {
        try {
            return JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject();
        } catch (IOException e) {
            throw new IllegalStateException("cannot read " + FIXTURE, e);
        }
    }

    private static LocalDateProto date(String text) {
        String[] parts = text.split("-");
        return LocalDateProto.newBuilder().setYear(Integer.parseInt(parts[0]))
                .setMonth(Integer.parseInt(parts[1])).setDay(Integer.parseInt(parts[2])).build();
    }

    /** A decimal from the fixture: a JSON string, never a JSON number (which a reader may parse as a float). */
    private static String decimalText(String id, JsonElement e) {
        assertTrue(e.isJsonPrimitive() && e.getAsJsonPrimitive().isString(), id + ": decimal must be a JSON string: " + e);
        return e.getAsString();
    }

    private static OptionDetailsProto option(JsonObject fixture, JsonObject c) {
        String id = c.get("id").getAsString();
        JsonObject spec = fixture.getAsJsonObject("base_option").deepCopy();
        if (c.has("option")) {
            for (Map.Entry<String, JsonElement> e : c.getAsJsonObject("option").entrySet()) spec.add(e.getKey(), e.getValue());
        }
        OptionDetailsProto.Builder b = OptionDetailsProto.newBuilder()
                .setOptionType(OptionDetailsProto.OptionType.valueOf(spec.get("option_type").getAsString()))
                .setExerciseStyle(OptionDetailsProto.ExerciseStyle.valueOf(spec.get("exercise_style").getAsString()))
                .setSettlementType(OptionDetailsProto.SettlementType.valueOf(spec.get("settlement_type").getAsString()))
                .setUnderlierProductType(ProductTypeProto.valueOf(spec.get("underlier_product_type").getAsString()))
                .setRootSymbol(spec.get("root_symbol").getAsString())
                .setUnderlier(SecurityProto.newBuilder().setIsLink(true).setUuid(
                        ProtoSerializationUtil.serializeUUID(UUID.fromString(spec.get("underlier").getAsString()))));
        if (!spec.get("strike").isJsonNull()) b.setStrike(Decimals.decimal(decimalText(id, spec.get("strike"))));
        if (!spec.get("multiplier").isJsonNull()) {
            b.setMultiplier(Decimals.decimal(decimalText(id, spec.get("multiplier"))));
        }
        if (!spec.get("expiry_date").isJsonNull()) b.setExpiryDate(date(spec.get("expiry_date").getAsString()));
        return b.build();
    }

    private static BigDecimal close(JsonObject c) {
        JsonElement e = c.get("close");
        return e.isJsonNull() ? null : new BigDecimal(decimalText(c.get("id").getAsString(), e));
    }

    private static OptionExpiry.Result classify(JsonObject fixture, JsonObject c) {
        return OptionExpiry.classify(option(fixture, c),
                OptionExpiry.LotDirection.valueOf(c.get("direction").getAsString()),
                close(c), c.get("event_recorded").getAsBoolean());
    }

    @Test
    void classifyMatchesEverySharedCase() {
        JsonObject fixture = fixture();
        int ran = 0;
        for (JsonElement e : fixture.getAsJsonArray("classify")) {
            JsonObject c = e.getAsJsonObject();
            String id = c.get("id").getAsString();
            JsonObject expected = c.getAsJsonObject("expected");
            // valueOf throws on a state name this language does not define.
            OptionExpiry.State state = OptionExpiry.State.valueOf(expected.get("state").getAsString());
            LocalDateProto expiry = date(expected.get("expiry_date").getAsString());

            OptionExpiry.Result result = classify(fixture, c);
            assertEquals(state, result.state(), id);
            assertEquals(expiry.getYear(), result.expiryDate().getYear(), id + " year");
            assertEquals(expiry.getMonth(), result.expiryDate().getMonthValue(), id + " month");
            assertEquals(expiry.getDay(), result.expiryDate().getDayOfMonth(), id + " day");
            ran++;
        }
        assertTrue(ran > 0);
        assertEquals(fixture.get("classify_case_count").getAsInt(), ran);
    }

    @Test
    void classifyErrorsAreTypedAndNameTheField() {
        JsonObject fixture = fixture();
        int ran = 0;
        for (JsonElement e : fixture.getAsJsonArray("classify_errors")) {
            JsonObject c = e.getAsJsonObject();
            String id = c.get("id").getAsString();
            ModelValidationException error = assertThrows(ModelValidationException.class, () -> classify(fixture, c), id);
            assertEquals(c.get("field").getAsString(), error.getField(), id);
            ran++;
        }
        assertTrue(ran > 0);
        assertEquals(fixture.get("classify_error_case_count").getAsInt(), ran);
    }

    @Test
    void everyStateHasASharedCase() {
        List<String> seen = new ArrayList<>();
        for (JsonElement e : fixture().getAsJsonArray("classify")) {
            seen.add(e.getAsJsonObject().getAsJsonObject("expected").get("state").getAsString());
        }
        for (OptionExpiry.State state : OptionExpiry.State.values()) assertTrue(seen.contains(state.name()), state.name());
    }

    @Test
    void resultExpiryIsACalendarDate() {
        JsonObject fixture = fixture();
        JsonObject c = fixture.getAsJsonArray("classify").get(0).getAsJsonObject();
        assertEquals(LocalDate.of(2026, 10, 16), classify(fixture, c).expiryDate());
    }

    private static SecurityProto security(JsonObject fixture, JsonObject c) {
        String kind = c.get("security").getAsString();
        SecurityProto.Builder b = SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(fixture.get("security_uuid").getAsString())));
        switch (kind) {
            case "option":
                return b.setProductType(ProductTypeProto.EQUITY_VANILLA).setOptionDetails(option(fixture, c)).build();
            case "link":
                return b.setIsLink(true).build();
            case "equity":
                return b.setProductType(ProductTypeProto.COMMON_STOCK)
                        .setEquityDetails(EquityDetailsProto.getDefaultInstance()).build();
            default:
                throw new IllegalArgumentException("unknown security kind " + kind);
        }
    }

    private static TransactionProto transaction(JsonObject fixture, JsonObject c) {
        TransactionProto.Builder b = TransactionProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(fixture.get("transaction_uuid").getAsString())))
                .setTransactionType(TransactionTypeProto.BUY)
                .setSecurity(security(fixture, c));
        if (!c.get("trade_date").isJsonNull()) b.setTradeDate(date(c.get("trade_date").getAsString()));
        try {
            return TransactionProto.parseFrom(b.build().toByteArray());
        } catch (InvalidProtocolBufferException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String describe(FieldViolationProto v) {
        UUID id = v.hasObjectId() ? ProtoSerializationUtil.deserializeUUID(v.getObjectId()) : null;
        return v.getField() + " | " + id + " | " + v.getMessage() + " | " + v.getCode();
    }

    @Test
    void tradeAfterExpiryMatchesEverySharedCase() {
        JsonObject fixture = fixture();
        int ran = 0;
        for (JsonElement e : fixture.getAsJsonArray("trade_after_expiry")) {
            JsonObject c = e.getAsJsonObject();
            List<String> expected = new ArrayList<>();
            for (JsonElement v : c.getAsJsonArray("violations")) {
                JsonObject o = v.getAsJsonObject();
                expected.add(o.get("field").getAsString() + " | " + o.get("object_id").getAsString() + " | "
                        + o.get("message").getAsString() + " | " + o.get("code").getAsString());
            }
            List<String> actual = new ArrayList<>();
            for (FieldViolationProto v : TransactionRules.validate(transaction(fixture, c))) actual.add(describe(v));
            assertEquals(expected, actual, c.get("id").getAsString());
            ran++;
        }
        assertTrue(ran > 0);
        assertEquals(fixture.get("trade_after_expiry_case_count").getAsInt(), ran);
    }

    @Test
    void sharedConstantsMatchTheFixture() {
        assertEquals("trade_date", TransactionRules.TRADE_DATE);
        assertEquals("trade_date is after the option's expiry_date", TransactionRules.TRADE_AFTER_EXPIRY);
        assertEquals("OPTION_TRADE_AFTER_EXPIRY", TransactionRules.OPTION_TRADE_AFTER_EXPIRY);
    }
}
