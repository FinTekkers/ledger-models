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
 * tests read the same fixture. LM-536 adds FED_FUNDS_SERIES = 37; the fixture
 * stays the pre-LM-529 enum, so the exact guard allows AGENCY and
 * FED_FUNDS_SERIES only.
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

    /** LM-536 metric line 5: FED_FUNDS_SERIES resolves by name to 37 and back. */
    @Test
    void fedFundsSeriesResolvesByNameTo37() {
        assertEquals(37, ProductTypeProto.valueOf("FED_FUNDS_SERIES").getNumber());
        assertEquals(ProductTypeProto.FED_FUNDS_SERIES, ProductTypeProto.forNumber(37));
        assertEquals("FED_FUNDS_SERIES", ProductTypeProto.forNumber(37).name());
        assertEquals(37, ProductTypeProto.FED_FUNDS_SERIES_VALUE);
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

    /** Guardrail 1: AGENCY (LM-529), FED_FUNDS_SERIES (LM-536) and EQUITY_VANILLA (LM-685) are the only values added. */
    @Test
    void enumIsExactlyTheFrozenValuesPlusAgencyAndFedFundsSeries() throws IOException {
        Map<String, Integer> expected = new TreeMap<>(frozen());
        assertFalse(expected.containsKey("AGENCY"));
        assertFalse(expected.containsKey("FED_FUNDS_SERIES"));
        assertFalse(expected.containsValue(11), "11 was used before LM-529");
        assertFalse(expected.containsValue(37), "37 was used before LM-536");
        assertFalse(expected.containsKey("EQUITY_VANILLA"));
        assertFalse(expected.containsValue(70), "70 was used before LM-685");
        expected.put("AGENCY", 11);
        expected.put("FED_FUNDS_SERIES", 37);
        expected.put("EQUITY_VANILLA", 70);
        Map<String, Integer> actual = new TreeMap<>();
        for (EnumValueDescriptor v : ProductTypeProto.getDescriptor().getValues()) actual.put(v.getName(), v.getNumber());
        assertEquals(expected, actual);
        // No alias: each number has exactly one name.
        assertEquals(actual.size(), new HashSet<>(actual.values()).size());
    }
}
