package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.postion.Field;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-634: the catalog's product class map (catalog/fields.json PRODUCT_CLASS
 * product_class_by_product_type) agrees with what Java returns. Java does not
 * read the map; this test locks the map to Java. Parity with JS
 * product_class.test.ts, Python test_product_class.py and Rust
 * product_class_test.rs.
 *
 * <p>The shared cases live in
 * ledger-models-protos/fixtures/product_class_golden_cases.json; expected
 * values come from that file only, never from the map.
 */
class ProductClassTest {

    private static final Path PROTOS = Path.of("..", "ledger-models-protos");

    /** The classpath copy of the map, the one Java ships. */
    private static Map<String, String> catalogMap() throws IOException {
        try (InputStream in = ProductClassTest.class.getResourceAsStream("/catalog/fields.json")) {
            assertNotNull(in, "catalog/fields.json not on the classpath");
            JsonObject root;
            try (Reader r = new InputStreamReader(in, StandardCharsets.UTF_8)) {
                root = new Gson().fromJson(r, JsonObject.class);
            }
            for (JsonElement e : root.getAsJsonArray("fields")) {
                JsonObject f = e.getAsJsonObject();
                if ("PRODUCT_CLASS".equals(f.get("name").getAsString())) {
                    Map<String, String> map = new LinkedHashMap<>();
                    f.getAsJsonObject("product_class_by_product_type").entrySet()
                            .forEach(row -> map.put(row.getKey(), row.getValue().getAsString()));
                    return map;
                }
            }
            throw new AssertionError("catalog/fields.json has no PRODUCT_CLASS entry");
        }
    }

    private static List<ProductTypeProto> leaves() {
        return Stream.of(ProductTypeProto.values())
                .filter(t -> t != ProductTypeProto.UNRECOGNIZED && t != ProductTypeProto.PRODUCT_TYPE_UNKNOWN)
                .collect(Collectors.toList());
    }

    private static Object productClassOf(ProductTypeProto type, LocalDate issue, LocalDate maturity) {
        SecurityProto.Builder b = SecurityProto.newBuilder().setProductType(type);
        if (issue != null && maturity != null) {
            b.setBondDetails(BondDetailsProto.newBuilder()
                    .setIssueDate(ProtoSerializationUtil.serializeLocalDate(issue))
                    .setMaturityDate(ProtoSerializationUtil.serializeLocalDate(maturity)));
        }
        return Security.fromProto(b.build()).getField(Field.PRODUCT_CLASS);
    }

    private static Object productClassOf(ProductTypeProto type) {
        boolean bond = ProductHierarchy.isDescendantOf(type, "BOND");
        return productClassOf(type, bond ? LocalDate.of(2024, 1, 15) : null, bond ? LocalDate.of(2034, 1, 15) : null);
    }

    // ---------- guardrail: the map cannot drift from Java ----------

    @Test
    void mapHasARowForEveryLeafAndNothingElse() throws IOException {
        Map<String, String> map = catalogMap();
        assertEquals(31, map.size()); // LM-685 adds EQUITY_VANILLA
        Set<String> want = leaves().stream().map(Enum::name).collect(Collectors.toCollection(TreeSet::new));
        assertEquals(want, new TreeSet<>(map.keySet()));
    }

    @Test
    void everyRowEqualsJavaOutput() throws IOException {
        Map<String, String> map = catalogMap();
        List<String> diffs = new ArrayList<>();
        for (ProductTypeProto t : leaves()) {
            Object actual = productClassOf(t);
            if (!map.get(t.name()).equals(actual)) diffs.add(t + ": map=" + map.get(t.name()) + " java=" + actual);
        }
        assertEquals(List.of(), diffs);
    }

    // ---------- metric 4: every mapped type, no throw ----------

    @Test
    void everyLeafResolvesWithoutThrowing() throws IOException {
        assertEquals(31, catalogMap().size()); // LM-685 adds EQUITY_VANILLA
        for (ProductTypeProto t : leaves()) {
            Object value = assertDoesNotThrow(() -> productClassOf(t), t.name());
            assertNotNull(value, t.name());
        }
    }

    // ---------- metric 2: shared golden cases ----------

    @Test
    void goldenCasesMatch() throws IOException {
        JsonArray cases;
        try (Reader r = Files.newBufferedReader(
                PROTOS.resolve("fixtures").resolve("product_class_golden_cases.json"), StandardCharsets.UTF_8)) {
            cases = new Gson().fromJson(r, JsonObject.class).getAsJsonArray("cases");
        }
        assertEquals(8, cases.size());
        Set<String> names = new TreeSet<>();
        for (JsonElement e : cases) {
            JsonObject c = e.getAsJsonObject();
            String name = c.get("name").getAsString();
            names.add(name);
            LocalDate issue = c.has("issue_date") ? LocalDate.parse(c.get("issue_date").getAsString()) : null;
            LocalDate maturity = c.has("maturity_date") ? LocalDate.parse(c.get("maturity_date").getAsString()) : null;
            Object actual = productClassOf(ProductTypeProto.valueOf(c.get("product_type").getAsString()), issue, maturity);
            assertEquals(c.get("expected_product_class").getAsString(), actual, name);
        }
        assertTrue(names.containsAll(Set.of("bond", "tips", "frn", "mbs", "equity", "cash", "index")), names.toString());
    }
}
