package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.errors.ModelValidationException;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.bond.CallScheduleEntryProto;
import fintekkers.models.security.bond.CallTypeProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-552: the call-term rules in {@link SecurityRules#validate}. Parity with
 * Python test_call_schedule_rules.py, JS security.callSchedule.test.ts and
 * Rust call_schedule_rules_test.rs.
 *
 * <p>The shared cases live in
 * ledger-models-protos/fixtures/call_schedule_rules_cases.json; expected paths
 * come from that file only.
 */
class CallScheduleRulesTest {

    private static final Path FIXTURE =
            Path.of("..", "ledger-models-protos", "fixtures", "call_schedule_rules_cases.json");
    private static final Set<String> CASE_KEYS = Set.of("name", "rule", "product_type", "is_link", "bond", "expected");
    private static final Set<String> BOND_KEYS =
            Set.of("face_value", "issue_date", "maturity_date", "callable", "call_date", "call_schedule");
    private static final Set<String> ENTRY_KEYS = Set.of("type", "start_date", "price", "make_whole_spread_bps");
    private static final List<String> RULES = List.of("R1", "R2", "R3", "R4", "R5");

    private static JsonObject fixture() throws IOException {
        try (Reader r = Files.newBufferedReader(FIXTURE, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    private static List<JsonObject> cases() throws IOException {
        List<JsonObject> out = new ArrayList<>();
        for (JsonElement e : fixture().getAsJsonArray("cases")) out.add(e.getAsJsonObject());
        return out;
    }

    private static JsonObject caseNamed(String name) throws IOException {
        return cases().stream()
                .filter(c -> c.get("name").getAsString().equals(name))
                .findFirst()
                .orElseThrow(() -> new AssertionError("no fixture case " + name));
    }

    private static void requireKnownKeys(JsonObject o, Set<String> allowed, String where) {
        for (String key : o.keySet()) {
            if (!allowed.contains(key)) throw new AssertionError("unknown key '" + key + "' in " + where);
        }
    }

    private static <E extends Enum<E>> E enumNamed(Class<E> type, String name) {
        E value = Enum.valueOf(type, name); // IllegalArgumentException on an unknown name
        if (value.name().equals("UNRECOGNIZED")) throw new IllegalArgumentException("unknown " + type + " " + name);
        return value;
    }

    private static LocalDate date(JsonElement e) {
        return LocalDate.parse(e.getAsString());
    }

    private static CallScheduleEntryProto entry(JsonObject e, String where) {
        requireKnownKeys(e, ENTRY_KEYS, where);
        CallScheduleEntryProto.Builder b = CallScheduleEntryProto.newBuilder()
                .setType(enumNamed(CallTypeProto.class, e.get("type").getAsString()));
        if (e.has("start_date")) b.setStartDate(ProtoSerializationUtil.serializeLocalDate(date(e.get("start_date"))));
        if (e.has("price")) {
            b.setPrice(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal(e.get("price").getAsString())));
        }
        if (e.has("make_whole_spread_bps")) {
            b.setMakeWholeSpreadBps(ProtoSerializationUtil.serializeBigDecimal(
                    new BigDecimal(e.get("make_whole_spread_bps").getAsString())));
        }
        return b.build();
    }

    /** The case's SecurityProto: base_bond plus the case's bond keys. */
    @SuppressWarnings("deprecation") // setCallDate: the fixture sets the deprecated call_date
    static SecurityProto securityOf(JsonObject base, JsonObject c) {
        String name = c.get("name").getAsString();
        requireKnownKeys(c, CASE_KEYS, name);
        JsonObject bondJson = base.deepCopy();
        requireKnownKeys(bondJson, BOND_KEYS, "base_bond");
        requireKnownKeys(c.getAsJsonObject("bond"), BOND_KEYS, name + ".bond");
        for (Map.Entry<String, JsonElement> e : c.getAsJsonObject("bond").entrySet()) bondJson.add(e.getKey(), e.getValue());

        BondDetailsProto.Builder bond = BondDetailsProto.newBuilder();
        if (bondJson.has("face_value")) {
            bond.setFaceValue(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal(bondJson.get("face_value").getAsString())));
        }
        if (bondJson.has("issue_date")) bond.setIssueDate(ProtoSerializationUtil.serializeLocalDate(date(bondJson.get("issue_date"))));
        if (bondJson.has("maturity_date")) {
            bond.setMaturityDate(ProtoSerializationUtil.serializeLocalDate(date(bondJson.get("maturity_date"))));
        }
        if (bondJson.has("callable")) bond.setCallable(bondJson.get("callable").getAsBoolean());
        if (bondJson.has("call_date")) bond.setCallDate(ProtoSerializationUtil.serializeLocalDate(date(bondJson.get("call_date"))));
        if (bondJson.has("call_schedule")) {
            JsonArray schedule = bondJson.getAsJsonArray("call_schedule");
            for (int i = 0; i < schedule.size(); i++) {
                bond.addCallSchedule(entry(schedule.get(i).getAsJsonObject(), name + ".call_schedule[" + i + "]"));
            }
        }

        String productType = c.has("product_type") ? c.get("product_type").getAsString() : "CORP_BOND";
        return SecurityProto.newBuilder()
                .setProductType(enumNamed(ProductTypeProto.class, productType))
                .setIsLink(c.has("is_link") && c.get("is_link").getAsBoolean())
                .setBondDetails(bond)
                .build();
    }

    private static SecurityProto securityNamed(String name) throws IOException {
        return securityOf(fixture().getAsJsonObject("base_bond"), caseNamed(name));
    }

    private static List<String> sortedPaths(List<FieldViolationProto> violations) {
        return violations.stream().map(FieldViolationProto::getField).sorted().collect(Collectors.toList());
    }

    private static List<String> expectedOf(JsonObject c) {
        List<String> out = StreamSupport.stream(c.getAsJsonArray("expected").spliterator(), false)
                .map(JsonElement::getAsString)
                .collect(Collectors.toCollection(ArrayList::new));
        Collections.sort(out);
        return out;
    }

    // ---------- metric 1: the fixture is complete ----------

    @Test
    void fixtureHasAFailingAndAPassingCasePerRule() throws IOException {
        List<JsonObject> cases = cases();
        assertFalse(cases.isEmpty(), "fixture has no cases");
        assertEquals(cases.size(), cases.stream().map(c -> c.get("name").getAsString()).distinct().count(),
                "case names are unique");
        for (String rule : RULES) {
            List<JsonObject> ofRule = cases.stream()
                    .filter(c -> !c.get("rule").isJsonNull() && c.get("rule").getAsString().equals(rule))
                    .collect(Collectors.toList());
            assertTrue(ofRule.stream().anyMatch(c -> c.getAsJsonArray("expected").size() > 0), rule + " has no failing case");
            assertTrue(ofRule.stream().anyMatch(c -> c.getAsJsonArray("expected").size() == 0), rule + " has no passing case");
        }
    }

    @Test
    void loaderRejectsAnUnknownKeyOrEnumName() throws IOException {
        JsonObject base = fixture().getAsJsonObject("base_bond");
        JsonObject typo = caseNamed("r4_make_whole_with_spread_passes").deepCopy();
        JsonObject entry = typo.getAsJsonObject("bond").getAsJsonArray("call_schedule").get(0).getAsJsonObject();
        entry.add("spred", entry.remove("make_whole_spread_bps"));
        assertThrows(AssertionError.class, () -> securityOf(base, typo));

        JsonObject badType = caseNamed("r1_schedule_with_callable_passes").deepCopy();
        badType.getAsJsonObject("bond").getAsJsonArray("call_schedule").get(0).getAsJsonObject().addProperty("type", "PAR");
        assertThrows(IllegalArgumentException.class, () -> securityOf(base, badType));

        JsonObject badCaseKey = caseNamed("callable_no_schedule").deepCopy();
        badCaseKey.addProperty("is_lnk", true);
        assertThrows(AssertionError.class, () -> securityOf(base, badCaseKey));
    }

    // ---------- metrics 1-4: every case returns exactly its expected paths ----------

    @TestFactory
    List<DynamicTest> everyCaseReturnsItsExpectedPaths() throws IOException {
        JsonObject base = fixture().getAsJsonObject("base_bond");
        return cases().stream()
                .map(c -> DynamicTest.dynamicTest(c.get("name").getAsString(), () ->
                        assertEquals(expectedOf(c), sortedPaths(SecurityRules.validate(securityOf(base, c))))))
                .collect(Collectors.toList());
    }

    // ---------- guardrails 1 and 2: the typed input error ----------

    @Test
    void requireValidThrowsTheTypedInputErrorOnAMakeWholeWithNoSpread() throws IOException {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> SecurityRules.requireValid(securityNamed("r4_make_whole_without_spread_fails")));
        assertEquals("bond_details.call_schedule[0].make_whole_spread_bps", e.getViolations().get(0).getField());
    }

    @Test
    void requireValidAcceptsACallableBondWithOnlyCallDate() throws IOException {
        SecurityProto proto = securityNamed("callable_only_call_date");
        assertDoesNotThrow(() -> SecurityRules.requireValid(proto));
    }
}
