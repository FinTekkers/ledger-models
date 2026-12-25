package common.models.security;

import com.google.gson.Gson;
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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * LM-634 metric 3: getField(PRODUCT_CLASS) for every ProductTypeProto value
 * matches the baseline recorded from release v1.1.123
 * (src/test/resources/fixtures/product_class_baseline.json). Zero differences.
 */
class ProductClassBaselineTest {

    private static JsonObject baseline() throws IOException {
        try (InputStream in = ProductClassBaselineTest.class.getResourceAsStream("/fixtures/product_class_baseline.json")) {
            assertNotNull(in, "fixtures/product_class_baseline.json not on the test classpath");
            try (Reader r = new InputStreamReader(in, StandardCharsets.UTF_8)) {
                return new Gson().fromJson(r, JsonObject.class).getAsJsonObject("product_class");
            }
        }
    }

    @Test
    void baselineCoversEveryProductType() throws IOException {
        JsonObject baseline = baseline();
        assertEquals(32, baseline.size()); // LM-685 adds EQUITY_VANILLA
        Set<String> want = Stream.of(ProductTypeProto.values())
                .filter(t -> t != ProductTypeProto.UNRECOGNIZED)
                .map(Enum::name)
                .collect(Collectors.toCollection(TreeSet::new));
        assertEquals(want, new TreeSet<>(baseline.keySet()));
    }

    @Test
    void javaOutputMatchesBaseline() throws IOException {
        JsonObject baseline = baseline();
        List<String> diffs = new ArrayList<>();
        for (ProductTypeProto t : ProductTypeProto.values()) {
            if (t == ProductTypeProto.UNRECOGNIZED) continue;
            SecurityProto.Builder b = SecurityProto.newBuilder().setProductType(t);
            if (ProductHierarchy.isDescendantOf(t, "BOND")) {
                b.setBondDetails(BondDetailsProto.newBuilder()
                        .setIssueDate(ProtoSerializationUtil.serializeLocalDate(LocalDate.of(2024, 1, 15)))
                        .setMaturityDate(ProtoSerializationUtil.serializeLocalDate(LocalDate.of(2034, 1, 15))));
            }
            String actual;
            try {
                actual = (String) Security.fromProto(b.build()).getField(Field.PRODUCT_CLASS);
            } catch (RuntimeException e) {
                actual = "!" + e.getClass().getSimpleName();
            }
            String expected = baseline.get(t.name()).getAsString();
            if (!expected.equals(actual)) diffs.add(t + ": baseline=" + expected + " now=" + actual);
        }
        assertEquals(List.of(), diffs);
    }
}
