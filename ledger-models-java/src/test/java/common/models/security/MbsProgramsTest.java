package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import common.models.errors.ModelValidationException;
import common.models.security.bonds.MortgageBackedSecurity;
import fintekkers.models.security.DayCountConventionProto;
import fintekkers.models.security.MbsExtensionProto;
import fintekkers.models.security.MbsProgramProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityMetricTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.bond.AgencyProto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * LM-588: MBS pool-month metrics and program conventions. MbsProgramProto,
 * MbsExtensionProto.program, hierarchy.json {@code mbs_program_conventions}
 * and the {@link MbsPrograms} loader. Parity with Python test_mbs_program.py,
 * JS mbs_program.test.ts and Rust mbs_program_test.rs.
 *
 * <p>Expected values are the LM-588 metric's literals and
 * ledger-models-protos/fixtures/mbs_program_cases.json, never the code under
 * test.
 */
class MbsProgramsTest {
    private static final Path PROTOS = Path.of("..").resolve("ledger-models-protos");

    private static JsonObject readJson(Path path) throws IOException {
        try (Reader r = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    private static JsonObject hierarchy() throws IOException {
        return readJson(PROTOS.resolve("hierarchy.json"));
    }

    private static SecurityProto mbs(MbsExtensionProto.Builder ext) {
        return SecurityProto.newBuilder().setProductType(ProductTypeProto.MORTGAGE_BACKED).setMbsExtension(ext).build();
    }

    private static void assertInputError(Runnable lookup, String field) {
        ModelValidationException e = assertThrows(ModelValidationException.class, lookup::run);
        assertEquals(field, e.getField());
    }

    // ---------- metric 2: delays, record rule and 30/360 for all five ----------

    @Test
    void shippedTableHasTheMetricLiterals() {
        Map<MbsProgramProto, Integer> delays = Map.of(
                MbsProgramProto.UMBS, 55, MbsProgramProto.FNMA, 55, MbsProgramProto.FHLMC_GOLD, 45,
                MbsProgramProto.GNMA_I, 45, MbsProgramProto.GNMA_II, 50);
        delays.forEach((program, delay) -> {
            MbsPrograms.Convention c = MbsPrograms.conventionFor(program);
            assertEquals(delay, c.paymentDelayDays(), program.name());
            assertEquals("LAST_BUSINESS_DAY_PRIOR_MONTH", c.recordDateRule(), program.name());
            assertEquals(DayCountConventionProto.THIRTY_360_US, c.dayCount(), program.name());
        });
    }

    @Test
    void shippedTableMatchesTheGoldenCases() throws IOException {
        var cases = readJson(PROTOS.resolve("fixtures").resolve("mbs_program_cases.json")).getAsJsonArray("cases");
        assertEquals(5, cases.size());
        for (var e : cases) {
            JsonObject row = e.getAsJsonObject();
            MbsPrograms.Convention c = MbsPrograms.conventionFor(MbsProgramProto.valueOf(row.get("program").getAsString()));
            assertEquals(row.get("payment_delay_days").getAsInt(), c.paymentDelayDays());
            assertEquals(row.get("record_date_rule").getAsString(), c.recordDateRule());
            assertEquals(DayCountConventionProto.valueOf(row.get("day_count").getAsString()), c.dayCount());
        }
    }

    @Test
    void everyProgramHasARowAndThereAreExactlyFive() {
        Map<MbsProgramProto, MbsPrograms.Convention> table = MbsPrograms.shipped();
        Stream.of(MbsProgramProto.values())
                .filter(p -> p != MbsProgramProto.UNKNOWN_MBS_PROGRAM && p != MbsProgramProto.UNRECOGNIZED)
                .forEach(p -> assertEquals(true, table.containsKey(p), p.name()));
        assertEquals(5, table.size());
    }

    // ---------- metric 3: MORTGAGE_BACKED default day count ----------

    @Test
    void mortgageBackedDefaultIsThirty360AndAgreesWithEveryRow() throws IOException {
        JsonObject root = hierarchy();
        assertEquals("THIRTY_360_US", root.getAsJsonObject(DayCounts.SECTION).get("MORTGAGE_BACKED").getAsString());
        DayCountConventionProto generic = DayCounts.defaultFor(
                SecurityProto.newBuilder().setProductType(ProductTypeProto.MORTGAGE_BACKED).build());
        assertEquals(DayCountConventionProto.THIRTY_360_US, generic);
        MbsPrograms.fromHierarchy(root).forEach((p, c) -> assertEquals(generic, c.dayCount(), p.name()));
    }

    // ---------- metric 4: no program is the typed input error ----------

    @Test
    void unsetUnknownAndUnrecognisedProgramRaiseTheInputError() {
        assertInputError(() -> MbsPrograms.forSecurity(mbs(MbsExtensionProto.newBuilder())), "mbs_extension.program");
        assertInputError(() -> MbsPrograms.forSecurity(mbs(MbsExtensionProto.newBuilder()
                .setProgram(MbsProgramProto.UNKNOWN_MBS_PROGRAM))), "mbs_extension.program");
        assertInputError(() -> MbsPrograms.forSecurity(mbs(MbsExtensionProto.newBuilder().setProgramValue(99))),
                "mbs_extension.program");
        assertInputError(() -> MbsPrograms.conventionFor(null), "mbs_extension.program");
    }

    @Test
    void agencyIsNeverAFallback() {
        for (AgencyProto agency : new AgencyProto[] {AgencyProto.GNMA, AgencyProto.FNMA}) {
            SecurityProto security = mbs(MbsExtensionProto.newBuilder().setAgency(agency));
            assertInputError(() -> MbsPrograms.forSecurity(security), "mbs_extension.program");
            assertInputError(() -> new MortgageBackedSecurity(security).getProgramConvention(),
                    "mbs_extension.program");
        }
    }

    @Test
    void notAnMbsRaisesTheInputErrorOnMbsExtension() {
        assertInputError(() -> MbsPrograms.forSecurity(null), "mbs_extension");
        assertInputError(() -> MbsPrograms.forSecurity(SecurityProto.newBuilder()
                .setProductType(ProductTypeProto.CORP_BOND)
                .setMbsExtension(MbsExtensionProto.newBuilder().setProgram(MbsProgramProto.UMBS)).build()),
                "mbs_extension");
        assertInputError(() -> MbsPrograms.forSecurity(SecurityProto.newBuilder()
                .setProductType(ProductTypeProto.MORTGAGE_BACKED).build()), "mbs_extension");
    }

    // ---------- metric 5: names resolve, and the consumer round trip ----------

    @Test
    void poolMetricsAndProgramsResolveByName() {
        Map<String, Integer> metrics = Map.of("POOL_FACTOR", 5, "POOL_WAC", 6, "POOL_WAM", 7, "POOL_WALA", 8,
                "POOL_CPR_1M", 9);
        metrics.forEach((name, number) -> assertEquals(number, SecurityMetricTypeProto.valueOf(name).getNumber()));
        Map<String, Integer> programs = Map.of("UNKNOWN_MBS_PROGRAM", 0, "UMBS", 1, "FNMA", 2, "FHLMC_GOLD", 3,
                "GNMA_I", 4, "GNMA_II", 5);
        programs.forEach((name, number) -> assertEquals(number, MbsProgramProto.valueOf(name).getNumber()));
        assertEquals(10, MbsExtensionProto.PROGRAM_FIELD_NUMBER);
    }

    @Test
    void gnmaIiRoundTripsThroughTheWire() throws Exception {
        SecurityProto sent = mbs(MbsExtensionProto.newBuilder()
                .setAgency(AgencyProto.GNMA).setProgram(MbsProgramProto.GNMA_II));
        SecurityProto received = SecurityProto.parseFrom(sent.toByteArray());
        MbsPrograms.Convention c = MbsPrograms.forSecurity(received);
        assertEquals(50, c.paymentDelayDays());
        assertEquals(DayCountConventionProto.THIRTY_360_US, c.dayCount());
        MortgageBackedSecurity wrapper = new MortgageBackedSecurity(received);
        assertEquals(MbsProgramProto.GNMA_II, wrapper.getProgram());
        assertSame(c, wrapper.getProgramConvention());
    }

    // ---------- guardrails: data, not constants; a missing row ----------

    private static JsonObject rows(String json) {
        JsonObject root = new JsonObject();
        root.add(MbsPrograms.SECTION, new Gson().fromJson(json, JsonObject.class));
        return root;
    }

    private static String row(int delay, String dayCount) {
        return "{\"payment_delay_days\": " + delay
                + ", \"record_date_rule\": \"LAST_BUSINESS_DAY_PRIOR_MONTH\", \"day_count\": \"" + dayCount + "\"}";
    }

    @Test
    void loaderReadsTheTableNotConstants() {
        Map<MbsProgramProto, MbsPrograms.Convention> table =
                MbsPrograms.fromHierarchy(rows("{\"UMBS\": " + row(99, "ACT_360") + "}"));
        SecurityProto security = mbs(MbsExtensionProto.newBuilder().setProgram(MbsProgramProto.UMBS));
        MbsPrograms.Convention c = MbsPrograms.forSecurity(table, security);
        assertEquals(99, c.paymentDelayDays());
        assertEquals(DayCountConventionProto.ACT_360, c.dayCount());
    }

    @Test
    void aMissingRowParsesThenFailsOnLookupAsAnInputError() {
        String fourRows = Stream.of("UMBS", "FNMA", "FHLMC_GOLD", "GNMA_I")
                .map(p -> "\"" + p + "\": " + row(45, "THIRTY_360_US"))
                .collect(Collectors.joining(", ", "{", "}"));
        Map<MbsProgramProto, MbsPrograms.Convention> table = MbsPrograms.fromHierarchy(rows(fourRows));
        assertEquals(4, table.size());
        SecurityProto security = mbs(MbsExtensionProto.newBuilder().setProgram(MbsProgramProto.GNMA_II));
        assertInputError(() -> MbsPrograms.forSecurity(table, security), "mbs_extension.program");
    }

    @Test
    void aBrokenTableIsAStateError() {
        String[] broken = {
                "{\"UNKNOWN_MBS_PROGRAM\": " + row(55, "THIRTY_360_US") + "}",
                "{\"TBA\": " + row(55, "THIRTY_360_US") + "}",
                "{\"UMBS\": " + row(0, "THIRTY_360_US") + "}",
                "{\"UMBS\": " + row(55, "UNKNOWN_DAY_COUNT") + "}",
                "{\"UMBS\": {\"payment_delay_days\": 55, \"record_date_rule\": \"LAST_DAY\", \"day_count\": \"THIRTY_360_US\"}}",
                "{\"UMBS\": {\"payment_delay_days\": 55.5, \"record_date_rule\": \"LAST_BUSINESS_DAY_PRIOR_MONTH\", \"day_count\": \"THIRTY_360_US\"}}",
                "{\"UMBS\": {\"payment_delay_days\": 55, \"record_date_rule\": \"LAST_BUSINESS_DAY_PRIOR_MONTH\", \"day_count\": \"THIRTY_360_US\", \"extra\": 1}}",
        };
        for (String json : broken) {
            assertThrows(IllegalStateException.class, () -> MbsPrograms.fromHierarchy(rows(json)), json);
        }
        assertThrows(IllegalStateException.class, () -> MbsPrograms.fromHierarchy(new JsonObject()));
    }
}
