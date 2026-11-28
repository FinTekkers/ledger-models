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
}
