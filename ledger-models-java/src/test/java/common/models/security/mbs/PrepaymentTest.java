package common.models.security.mbs;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.errors.ModelValidationException;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.valuation.PoolMonthProto;
import fintekkers.requests.valuation.PrepaymentAssumptionProto;
import fintekkers.requests.valuation.PrepaymentConventionProto;
import fintekkers.requests.valuation.PrepaymentSourceProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-590: Prepayment.cprToPsa and derivedPsa, driven by the shared golden
 * fixture test-fixtures/prepayment/cpr-to-psa.json. Parity with Python
 * test_prepayment.py, JS prepayment.test.ts and Rust prepayment_test.rs:
 * every language runs every case. Expected values are the fixture's.
 */
class PrepaymentTest {

    private static final Path FIXTURE = Path.of("..", "test-fixtures", "prepayment", "cpr-to-psa.json");

    private static List<JsonObject> cases() throws IOException {
        try (Reader r = Files.newBufferedReader(FIXTURE, StandardCharsets.UTF_8)) {
            List<JsonObject> out = new ArrayList<>();
            for (JsonElement c : new Gson().fromJson(r, JsonObject.class).getAsJsonArray("cases")) out.add(c.getAsJsonObject());
            return out;
        }
    }

    private static List<PoolMonthProto> history(JsonObject c) {
        List<PoolMonthProto> out = new ArrayList<>();
        for (JsonElement e : c.getAsJsonArray("history")) {
            JsonObject m = e.getAsJsonObject();
            String[] ymd = m.get("month").getAsString().split("-");
            PoolMonthProto.Builder b = PoolMonthProto.newBuilder()
                    .setMonth(LocalDateProto.newBuilder().setYear(Integer.parseInt(ymd[0]))
                            .setMonth(Integer.parseInt(ymd[1])).setDay(Integer.parseInt(ymd[2])))
                    .setFactor(dec(m.get("factor").getAsString()))
                    .setWala(m.get("wala").getAsInt());
            if (m.has("cpr")) b.setCpr(dec(m.get("cpr").getAsString()));
            out.add(b.build());
        }
        return out;
    }

    private static DecimalValueProto dec(String s) {
        return ProtoSerializationUtil.serializeBigDecimal(new BigDecimal(s));
    }

    private static BigDecimal value(DecimalValueProto d) {
        return ProtoSerializationUtil.deserializeBigDecimal(d);
    }

    /** Every case runs, in one loop: none can be skipped. */
    @Test
    void everyGoldenCase() throws IOException {
        List<JsonObject> cases = cases();
        int ran = 0;
        for (JsonObject c : cases) {
            String name = c.get("name").getAsString();
            boolean psa = c.has("psa");
            assertTrue(psa != c.has("error"), name + ": want exactly one of psa or error");
            if (psa) {
                BigDecimal actual = value(Prepayment.cprToPsa(history(c)));
                assertEquals(0, new BigDecimal(c.get("psa").getAsString()).compareTo(actual), name + ": " + actual);
            } else {
                ModelValidationException e = assertThrows(ModelValidationException.class,
                        () -> Prepayment.cprToPsa(history(c)), name);
                assertEquals(1, e.getViolations().size(), name);
                assertEquals(c.get("error").getAsString(), e.getField(), name);
            }
            ran++;
        }
        assertEquals(cases.size(), ran);
        assertTrue(ran >= 10, "the fixture has the contract's cases");
    }

    @Test
    void resultDropsTrailingZeros() throws IOException {
        DecimalValueProto out = Prepayment.cprToPsa(history(cases().get(0)));
        assertEquals(dec("100"), out);
        assertEquals(0, out.getScale());
    }

    @Test
    void derivedPsaIsPsaSpeedDerived() throws IOException {
        PrepaymentAssumptionProto out = Prepayment.derivedPsa(history(cases().get(0)));
        assertEquals(PrepaymentConventionProto.PSA, out.getConvention());
        assertEquals(PrepaymentSourceProto.DERIVED, out.getSource());
        assertEquals(0, new BigDecimal("100").compareTo(value(out.getSpeed())));
    }

    @Test
    void derivedPsaThrowsAsCprToPsa() throws IOException {
        JsonObject c = cases().stream().filter(x -> x.has("error")).findFirst().orElseThrow();
        ModelValidationException e = assertThrows(ModelValidationException.class, () -> Prepayment.derivedPsa(history(c)));
        assertEquals("history", e.getField());
    }

    @Test
    void nullHistoryIsTheTypedError() {
        ModelValidationException e = assertThrows(ModelValidationException.class, () -> Prepayment.cprToPsa(null));
        assertEquals("history", e.getField());
    }
}
