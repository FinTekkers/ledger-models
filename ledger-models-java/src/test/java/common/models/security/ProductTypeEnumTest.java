package common.models.security;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.Descriptors.EnumValueDescriptor;
import fintekkers.models.security.ProductTypeProto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * LM-529: ProductTypeProto gains AGENCY = 11 and nothing else. Every value in
 * ledger-models-protos/fixtures/product_type_enum_frozen.json (the enum before
 * LM-529) keeps its name and number, both ways. The Python, Rust and JS enum
 * tests read the same fixture.
 */
class ProductTypeEnumTest {

    private static final Path FROZEN = Path.of("..", "ledger-models-protos", "fixtures", "product_type_enum_frozen.json");

    private static Map<String, Integer> frozen() throws IOException {
        JsonObject values = JsonParser.parseString(Files.readString(FROZEN)).getAsJsonObject().getAsJsonObject("values");
        Map<String, Integer> out = new TreeMap<>();
        for (Map.Entry<String, JsonElement> e : values.entrySet()) out.put(e.getKey(), e.getValue().getAsInt());
        return out;
    }

    /** Metric line 1: AGENCY resolves by name to 11. */
    @Test
    void agencyResolvesByNameTo11() {
        assertEquals(11, ProductTypeProto.valueOf("AGENCY").getNumber());
        assertEquals(ProductTypeProto.AGENCY, ProductTypeProto.forNumber(11));
        assertEquals(11, ProductTypeProto.AGENCY_VALUE);
    }

    /** Metric line 5: every pre-LM-529 value keeps its name and number. */
    @Test
    void frozenValuesKeepTheirNameAndNumber() throws IOException {
        Map<String, Integer> frozen = frozen();
        assertEquals(29, frozen.size());
        for (Map.Entry<String, Integer> e : frozen.entrySet()) {
            assertEquals(e.getValue().intValue(), ProductTypeProto.valueOf(e.getKey()).getNumber(), e.getKey());
            ProductTypeProto back = ProductTypeProto.forNumber(e.getValue());
            assertNotNull(back, e.getKey());
            assertEquals(e.getKey(), back.name());
        }
    }

    /** Guardrail 1: AGENCY is the only value added. */
    @Test
    void enumIsExactlyTheFrozenValuesPlusAgency() throws IOException {
        Map<String, Integer> expected = new TreeMap<>(frozen());
        assertFalse(expected.containsKey("AGENCY"));
        assertFalse(expected.containsValue(11), "11 was used before LM-529");
        expected.put("AGENCY", 11);
        Map<String, Integer> actual = new TreeMap<>();
        for (EnumValueDescriptor v : ProductTypeProto.getDescriptor().getValues()) actual.put(v.getName(), v.getNumber());
        assertEquals(expected, actual);
        // No alias: each number has exactly one name.
        assertEquals(actual.size(), new HashSet<>(actual.values()).size());
    }
}
