package common.models.security;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.EquityDetailsProto;
import fintekkers.models.security.IdentifierProto;
import fintekkers.models.security.IdentifierTypeProto;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;

import java.io.IOException;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-685: option contract rules and the OSI builder, driven by the shared
 * golden cases in test-fixtures/golden/lm-685.json (also read by Python
 * test_option_rules.py, JS security.optionRules.test.ts and Rust
 * tests/option_rules.rs, so codes and fields agree in all four languages).
 * Every case goes through bytes and the public {@link SecurityRules#validate}.
 * A missing fixture fails; it is never skipped.
 */
class OptionRulesFixtureTest {

    private static final Path FIXTURE = Path.of("..", "test-fixtures", "golden", "lm-685.json");

    private static JsonObject fixture() {
        try {
            return JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject();
        } catch (IOException e) {
            throw new IllegalStateException("cannot read " + FIXTURE, e);
        }
    }

    private static UUID securityUuid() {
        return UUID.fromString(fixture().get("security_uuid").getAsString());
    }

    private static LocalDateProto date(String text) {
        String[] parts = text.split("-");
        return LocalDateProto.newBuilder().setYear(Integer.parseInt(parts[0]))
                .setMonth(Integer.parseInt(parts[1])).setDay(Integer.parseInt(parts[2])).build();
    }

    private static boolean isNull(JsonObject o, String key) {
        return o.get(key).isJsonNull();
    }

    private static OptionDetailsProto option(JsonObject spec) {
        OptionDetailsProto.Builder b = OptionDetailsProto.newBuilder()
                .setOptionType(OptionDetailsProto.OptionType.valueOf(spec.get("option_type").getAsString()))
                .setExerciseStyle(OptionDetailsProto.ExerciseStyle.valueOf(spec.get("exercise_style").getAsString()))
                .setSettlementType(OptionDetailsProto.SettlementType.valueOf(spec.get("settlement_type").getAsString()))
                .setUnderlierProductType(ProductTypeProto.valueOf(spec.get("underlier_product_type").getAsString()))
                .setRootSymbol(spec.get("root_symbol").getAsString());
        if (!isNull(spec, "strike")) b.setStrike(Decimals.decimal(spec.get("strike").getAsString()));
        if (!isNull(spec, "multiplier")) b.setMultiplier(Decimals.decimal(spec.get("multiplier").getAsString()));
        if (!isNull(spec, "expiry_date")) b.setExpiryDate(date(spec.get("expiry_date").getAsString()));
        if (!isNull(spec, "underlier")) {
            SecurityProto.Builder link = SecurityProto.newBuilder().setIsLink(true);
            String uuid = spec.get("underlier").getAsString();
            if (!uuid.isEmpty()) link.setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(uuid)));
            b.setUnderlier(link);
        }
        return b.build();
    }

    private static SecurityProto optionSecurity(JsonObject fixture, JsonObject c) {
        JsonObject base = fixture.getAsJsonObject("base");
        String productType = (c.has("product_type") ? c : base).get("product_type").getAsString();
        SecurityProto.Builder b = SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(securityUuid()))
                .setProductType(ProductTypeProto.valueOf(productType));
        for (JsonElement e : (c.has("identifiers") ? c : base).getAsJsonArray("identifiers")) {
            JsonObject identifier = e.getAsJsonObject();
            b.addIdentifiers(IdentifierProto.newBuilder()
                    .setIdentifierType(IdentifierTypeProto.valueOf(identifier.get("type").getAsString()))
                    .setIdentifierValue(identifier.get("value").getAsString()));
        }
        if (c.has("option") && c.get("option").isJsonNull()) return b.build();
        JsonObject spec = base.getAsJsonObject("option").deepCopy();
        if (c.has("option")) {
            for (Map.Entry<String, JsonElement> e : c.getAsJsonObject("option").entrySet()) spec.add(e.getKey(), e.getValue());
        }
        return b.setOptionDetails(option(spec)).build();
    }

    private static SecurityProto nonOptionSecurity(JsonObject c) {
        SecurityProto.Builder b = SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(securityUuid()))
                .setProductType(ProductTypeProto.valueOf(c.get("product_type").getAsString()));
        if (c.has("equity") && c.get("equity").getAsBoolean()) b.setEquityDetails(EquityDetailsProto.getDefaultInstance());
        if (c.has("bond")) {
            JsonObject bond = c.getAsJsonObject("bond");
            b.setBondDetails(BondDetailsProto.newBuilder()
                    .setFaceValue(Decimals.decimal(bond.get("face_value").getAsString()))
                    .setCouponRate(Decimals.decimal(bond.get("coupon_rate").getAsString()))
                    .setIssueDate(date(bond.get("issue_date").getAsString()))
                    .setMaturityDate(date(bond.get("maturity_date").getAsString())));
        }
        return b.build();
    }

    private static SecurityProto roundTrip(SecurityProto proto) {
        try {
            return SecurityProto.parseFrom(proto.toByteArray());
        } catch (InvalidProtocolBufferException e) {
            throw new IllegalStateException(e);
        }
    }

    private static List<String> expected(JsonObject c) {
        List<String> out = new ArrayList<>();
        for (JsonElement e : c.getAsJsonArray("expected")) {
            JsonObject v = e.getAsJsonObject();
            out.add(v.get("code").getAsString() + " @ " + v.get("field").getAsString());
        }
        return out;
    }

    private static void assertExactly(List<String> expected, List<FieldViolationProto> actual, String id) {
        assertEquals(expected, actual.stream().map(v -> v.getCode() + " @ " + v.getField()).toList(), id);
        for (FieldViolationProto v : actual) {
            assertFalse(v.getMessage().isEmpty(), id + " " + v.getField());
            assertEquals(securityUuid(), ProtoSerializationUtil.deserializeUUID(v.getObjectId()), id);
        }
    }

    // ---------- guardrail 2: the fixture runs whole, never skipped ----------

    @Test
    void fixtureCountsMatchAndEveryCodeHasACase() throws IllegalAccessException {
        assertTrue(Files.isRegularFile(FIXTURE), FIXTURE + " is missing");
        JsonObject fixture = fixture();
        JsonArray cases = fixture.getAsJsonArray("cases");
        assertEquals(fixture.get("case_count").getAsInt(), cases.size());
        assertEquals(fixture.get("non_option_case_count").getAsInt(), fixture.getAsJsonArray("non_option_cases").size());
        TreeSet<String> covered = new TreeSet<>();
        cases.forEach(c -> c.getAsJsonObject().getAsJsonArray("expected")
                .forEach(v -> covered.add(v.getAsJsonObject().get("code").getAsString())));
        TreeSet<String> codes = new TreeSet<>();
        for (Field f : OptionRules.class.getFields()) {
            if (Modifier.isStatic(f.getModifiers()) && f.getType() == String.class) {
                String value = (String) f.get(null);
                if (value.startsWith("OPTION_")) codes.add(value);
            }
        }
        assertEquals(codes, covered);
    }

    // ---------- metric 1: the AMZN 265 call ----------

    @Test
    void amzn265CallRoundTripsValidatesAndBuildsItsOsi() {
        JsonObject fixture = fixture();
        JsonObject amzn = fixture.getAsJsonArray("cases").get(0).getAsJsonObject();
        assertEquals("amzn_265c", amzn.get("id").getAsString());
        SecurityProto parsed = roundTrip(optionSecurity(fixture, amzn));
        assertEquals(SecurityProto.NonBondDetailsCase.OPTION_DETAILS, parsed.getNonBondDetailsCase());
        assertEquals(ProductTypeProto.EQUITY_VANILLA, parsed.getProductType());
        assertEquals(0, new BigDecimal("265").compareTo(
                ProtoSerializationUtil.deserializeBigDecimal(parsed.getOptionDetails().getStrike())));
        assertEquals(0, new BigDecimal("100").compareTo(
                ProtoSerializationUtil.deserializeBigDecimal(parsed.getOptionDetails().getMultiplier())));
        assertEquals(List.of(), SecurityRules.validate(parsed));
        assertEquals(Optional.of("AMZN  261016C00265000"), OptionRules.buildOsiSymbol(parsed.getOptionDetails()));
    }

    @Test
    void equityVanillaIsActiveUnderOptionInTheLoadedHierarchy() {
        assertTrue(ProductHierarchy.activeProductTypes().contains("EQUITY_VANILLA"));
        assertTrue(ProductHierarchy.isDescendantOf(ProductTypeProto.EQUITY_VANILLA, "OPTION"));
    }

    // ---------- metrics 2 and 3, guardrails 2-4: every golden case ----------

    @Test
    void everyGoldenCaseGivesItsExactViolationsAndOsi() {
        JsonObject fixture = fixture();
        JsonArray cases = fixture.getAsJsonArray("cases");
        int ran = 0;
        for (JsonElement e : cases) {
            JsonObject c = e.getAsJsonObject();
            String id = c.get("id").getAsString();
            SecurityProto parsed = roundTrip(optionSecurity(fixture, c));
            assertExactly(expected(c), SecurityRules.validate(parsed), id);
            if (parsed.hasOptionDetails()) {
                Optional<String> osi = c.get("expected_osi").isJsonNull()
                        ? Optional.empty() : Optional.of(c.get("expected_osi").getAsString());
                assertEquals(osi, OptionRules.buildOsiSymbol(parsed.getOptionDetails()), id);
            }
            ran++;
        }
        assertEquals(fixture.get("case_count").getAsInt(), ran);
    }

    // ---------- guardrail 1: no new rule fires on a non-option ----------

    @Test
    void nonOptionCasesAreUnchanged() {
        JsonObject fixture = fixture();
        int ran = 0;
        for (JsonElement e : fixture.getAsJsonArray("non_option_cases")) {
            JsonObject c = e.getAsJsonObject();
            String id = c.get("id").getAsString();
            SecurityProto parsed = roundTrip(nonOptionSecurity(c));
            assertEquals(List.of(), OptionRules.violations(parsed, securityUuid()), id);
            assertExactly(expected(c), SecurityRules.validate(parsed), id);
            ran++;
        }
        assertEquals(fixture.get("non_option_case_count").getAsInt(), ran);
    }

    @Test
    void builderReturnsEmptyForAnEmptyOption() {
        assertEquals(Optional.empty(), OptionRules.buildOsiSymbol(OptionDetailsProto.getDefaultInstance()));
    }
}
