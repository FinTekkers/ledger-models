package common.models.transaction;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.errors.InvalidFieldException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;
import java.util.stream.StreamSupport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * LM-589 metrics 3 and 4: {@link PrincipalPaydown#amount} against the shared
 * golden cases. Parity with Python test_principal_paydown.py, JS
 * principal_paydown.test.ts and Rust principal_paydown_test.rs.
 *
 * <p>Cases live in ledger-models-protos/fixtures/principal_paydown_golden_cases.json;
 * expected values come from that file only, never from the code under test.
 */
class PrincipalPaydownTest {

    private static final Path FIXTURE = Path.of("..", "ledger-models-protos", "fixtures",
            "principal_paydown_golden_cases.json");

    private static JsonObject fixture() throws IOException {
        try (Reader r = Files.newBufferedReader(FIXTURE, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    private static Stream<Arguments> casesIn(String key) throws IOException {
        return StreamSupport.stream(fixture().getAsJsonArray(key).spliterator(), false)
                .map(JsonElement::getAsJsonObject)
                .map(c -> Arguments.of(c.get("id").getAsString(), c));
    }

    static Stream<Arguments> cases() throws IOException {
        return casesIn("cases");
    }

    static Stream<Arguments> errorCases() throws IOException {
        return casesIn("error_cases");
    }

    private static BigDecimal decimal(JsonObject c, String key) {
        JsonElement v = c.get(key);
        return v == null || v.isJsonNull() ? null : new BigDecimal(v.getAsString());
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void amount_matchesTheGoldenCase(String id, JsonObject c) {
        BigDecimal amount = PrincipalPaydown.amount(
                decimal(c, "current_face"), decimal(c, "old_factor"), decimal(c, "new_factor"));

        BigDecimal expected = decimal(c, "amount");
        assertEquals(0, expected.compareTo(amount), id + ": expected " + expected + ", got " + amount.toPlainString());
        assertEquals(expected.stripTrailingZeros(), amount, id + ": trailing zeros stripped");
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("errorCases")
    void amount_badInput_throwsTypedErrorNamingTheField(String id, JsonObject c) {
        InvalidFieldException e = assertThrows(InvalidFieldException.class, () -> PrincipalPaydown.amount(
                decimal(c, "current_face"), decimal(c, "old_factor"), decimal(c, "new_factor")));

        assertEquals(c.get("field").getAsString(), e.getFieldName(), id);
        assertInstanceOf(IllegalArgumentException.class, e);
        assertEquals(1, e.getViolations().size());
    }
}
