package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.errors.ModelValidationException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.security.ProductTypeProto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-521: MeasureSupport.of follows catalog/measures.json applies_to and
 * implemented for every measure, the same rule as Rust. The expected status is
 * derived here from ledger-models-protos' catalog and hierarchy.json, never
 * from a list in code.
 */
class MeasureSupportTest {

    private static final Path PROTOS = Path.of("..", "ledger-models-protos");

    private static JsonObject readJson(Path path) throws IOException {
        try (Reader r = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    /** {@code leaf} and its ancestors, walked from hierarchy.json parent links. */
    private static Set<String> lineage(String leaf) throws IOException {
        JsonObject types = readJson(PROTOS.resolve("hierarchy.json")).getAsJsonObject("product_types");
        Set<String> out = new HashSet<>();
        for (String node = leaf; node != null; ) {
            out.add(node);
            JsonElement parent = types.getAsJsonObject(node).get("parent");
            node = parent == null || parent.isJsonNull() ? null : parent.getAsString();
        }
        return out;
    }

    @Test
    void corpBondStatusFollowsTheCatalog() throws IOException {
        Set<String> covering = lineage("CORP_BOND");
        Set<MeasureSupport> seen = EnumSet.noneOf(MeasureSupport.class);
        boolean precedence = false;
        for (JsonElement e : readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures")) {
            JsonObject m = e.getAsJsonObject();
            String name = m.get("name").getAsString();
            assertTrue(Stream.of(MeasureProto.values()).anyMatch(v -> v.name().equals(name)),
                    name + " is not a MeasureProto name");
            boolean covered = false;
            for (JsonElement n : m.getAsJsonArray("applies_to")) covered |= covering.contains(n.getAsString());
            boolean implemented = m.get("implemented").getAsBoolean();
            MeasureSupport expected = !covered ? MeasureSupport.NOT_APPLICABLE
                    : !implemented ? MeasureSupport.NOT_IMPLEMENTED
                    : MeasureSupport.SUPPORTED;
            assertEquals(expected, MeasureSupport.of(MeasureProto.valueOf(name), ProductTypeProto.CORP_BOND), name);
            precedence |= !covered && !implemented;
            seen.add(expected);
        }
        assertTrue(precedence, "no entry is both implemented: false and not applicable to CORP_BOND");
        assertEquals(EnumSet.allOf(MeasureSupport.class), seen);
    }

    @Test
    void reasonConstantsAndToString() {
        assertEquals("not implemented", MeasureSupport.REASON_NOT_IMPLEMENTED);
        assertEquals("not applicable", MeasureSupport.REASON_NOT_APPLICABLE);
        assertEquals(MeasureSupport.REASON_NOT_IMPLEMENTED, MeasureSupport.NOT_IMPLEMENTED.toString());
        assertEquals(MeasureSupport.REASON_NOT_APPLICABLE, MeasureSupport.NOT_APPLICABLE.toString());
        assertEquals(MeasureSupport.REASON_NOT_IMPLEMENTED, MeasureSupport.NOT_IMPLEMENTED.reason());
        assertEquals(MeasureSupport.REASON_NOT_APPLICABLE, MeasureSupport.NOT_APPLICABLE.reason());
        assertNull(MeasureSupport.SUPPORTED.reason());
        assertEquals("supported", MeasureSupport.SUPPORTED.toString());
    }

    @Test
    void productTypeOutsideTheHierarchyIsAnError() {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> MeasureSupport.of(MeasureProto.DV01, ProductTypeProto.PRODUCT_TYPE_UNKNOWN));
        assertEquals(1, e.getViolations().size());
        assertEquals("product_type", e.getViolations().get(0).getField());
    }

    // ---------- LM-529: AGENCY answers exactly as CORP_BOND ----------

    /** Every MeasureProto value from the generated enum, never from catalog keys. */
    private static Stream<MeasureProto> allMeasures() {
        return Stream.of(MeasureProto.values()).filter(m -> m != MeasureProto.UNRECOGNIZED);
    }

    @Test
    void agencyMatchesCorpBondForEveryMeasure() {
        allMeasures().forEach(m -> assertEquals(
                MeasureSupport.of(m, ProductTypeProto.CORP_BOND), MeasureSupport.of(m, ProductTypeProto.AGENCY), m.name()));
    }

    @Test
    void agencyParityIsNotVacuous() {
        assertTrue(allMeasures().anyMatch(m -> MeasureSupport.of(m, ProductTypeProto.CORP_BOND) == MeasureSupport.SUPPORTED),
                "no measure is SUPPORTED for CORP_BOND");
        // The one catalog row that lists leaves, edited by hand in LM-529.
        assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.AGENCY));
        assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.CORP_BOND));
    }

    /** LM-536 adds these leaves to ADJUSTED_COST_BASIS applies_to. */
    private static final Set<String> LM536_ACB_LEAVES =
            Set.of("TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF");

    @Test
    void lm536LeavesNowSupportAdjustedCostBasis() {
        for (String product : LM536_ACB_LEAVES) {
            assertEquals(MeasureSupport.SUPPORTED,
                    MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.valueOf(product)), product);
        }
    }

    /**
     * Guardrail 2: every pre-LM-529 product type x measure answer is unchanged,
     * except ADJUSTED_COST_BASIS for the LM-536 leaves.
     */
    @Test
    void preLm529AnswersAreUnchanged() throws IOException {
        JsonObject before = readJson(Path.of("..", "test-fixtures", "catalog", "lm-529-before.json"))
                .getAsJsonObject("measure_support");
        assertEquals(28, before.size());
        assertTrue(!before.has("AGENCY"));
        for (Map.Entry<String, JsonElement> product : before.entrySet()) {
            JsonObject row = product.getValue().getAsJsonObject();
            // LM-540 adds TAX_PROFIT_LOSS after the snapshot; see taxProfitLossIsNeverSupported.
            assertEquals(allMeasures().filter(m -> m != MeasureProto.TAX_PROFIT_LOSS).count(), row.size(),
                    product.getKey());
            for (Map.Entry<String, JsonElement> m : row.entrySet()) {
                if (m.getKey().equals("ADJUSTED_COST_BASIS") && LM536_ACB_LEAVES.contains(product.getKey())) continue;
                assertEquals(MeasureSupport.valueOf(m.getValue().getAsString()),
                        MeasureSupport.of(MeasureProto.valueOf(m.getKey()), ProductTypeProto.valueOf(product.getKey())),
                        product.getKey() + " " + m.getKey());
            }
        }
    }

    // ---------- LM-540: TAX_PROFIT_LOSS is never SUPPORTED ----------

    @Test
    void taxProfitLossIsMeasureProto32() {
        assertEquals(32, MeasureProto.TAX_PROFIT_LOSS.getNumber());
    }

    /**
     * NOT_IMPLEMENTED on every leaf ADJUSTED_COST_BASIS applies to,
     * NOT_APPLICABLE on every other leaf, SUPPORTED on none (applies_to is
     * checked before implemented).
     */
    @Test
    void taxProfitLossIsNeverSupported() throws IOException {
        JsonObject types = readJson(PROTOS.resolve("hierarchy.json")).getAsJsonObject("product_types");
        Set<String> parents = new HashSet<>();
        for (Map.Entry<String, JsonElement> t : types.entrySet()) {
            JsonElement parent = t.getValue().getAsJsonObject().get("parent");
            if (parent != null && !parent.isJsonNull()) parents.add(parent.getAsString());
        }
        Set<String> leaves = new HashSet<>();
        for (ProductTypeProto p : ProductTypeProto.values()) {
            if (p != ProductTypeProto.UNRECOGNIZED && types.has(p.name()) && !parents.contains(p.name())) leaves.add(p.name());
        }
        int looped = 0;
        Set<String> notImplemented = new HashSet<>();
        for (String name : leaves) {
            ProductTypeProto product = ProductTypeProto.valueOf(name);
            MeasureSupport acb = MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, product);
            MeasureSupport actual = MeasureSupport.of(MeasureProto.TAX_PROFIT_LOSS, product);
            assertTrue(actual != MeasureSupport.SUPPORTED, name);
            if (acb == MeasureSupport.NOT_APPLICABLE) {
                assertEquals(MeasureSupport.NOT_APPLICABLE, actual, name);
            } else {
                assertEquals(MeasureSupport.NOT_IMPLEMENTED, actual, name);
                notImplemented.add(name);
            }
            looped++;
        }
        assertTrue(looped > 0);
        assertEquals(leaves.size(), looped);
        assertEquals(Set.of("TREASURY_NOTE", "TREASURY_BOND", "SOVEREIGN_BOND", "CORP_BOND", "AGENCY", "MUNI_BOND",
                "TIPS", "TREASURY_FRN", "TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF"), notImplemented);
    }
}
