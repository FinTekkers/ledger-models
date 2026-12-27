package protos.serializers.util;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.Timestamp;
import common.models.errors.ModelValidationException;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import protos.serializers.util.proto.LocalTimestamps;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-707: the LocalTimestampProto helpers, driven by the shared cases in
 * test-fixtures/golden/lm-707.json (also read by Python
 * test_local_timestamp.py, JS localTimestamp.test.ts and Rust
 * tests/local_timestamp_test.rs). Runs with the host zone set to Asia/Tokyo so
 * a helper that read the host zone would fail. A missing fixture fails; it is
 * never skipped.
 */
@SuppressWarnings("deprecation")
class LocalTimestampsGoldenTest {

    private static final Path FIXTURE = Path.of("..", "test-fixtures", "golden", "lm-707.json");
    private static final Path HELPER = Path.of("src", "main", "java", "protos", "serializers", "util",
            "proto", "LocalTimestamps.java");

    private static TimeZone hostZone;

    @BeforeAll
    static void tokyoHost() {
        hostZone = TimeZone.getDefault();
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Tokyo"));
    }

    @AfterAll
    static void restoreHost() {
        TimeZone.setDefault(hostZone);
    }

    private static JsonObject fixture() throws IOException {
        return JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject();
    }

    private static List<JsonObject> cases(String key) throws IOException {
        List<JsonObject> out = new ArrayList<>();
        for (JsonElement e : fixture().getAsJsonArray(key)) out.add(e.getAsJsonObject());
        return out;
    }

    private static LocalTimestampProto proto(JsonObject c) {
        LocalTimestampProto.Builder b = LocalTimestampProto.newBuilder().setTimeZone(c.get("time_zone").getAsString());
        JsonElement ts = c.get("timestamp");
        if (ts != null && !ts.isJsonNull()) {
            Instant i = Instant.parse(ts.getAsString());
            b.setTimestamp(Timestamp.newBuilder().setSeconds(i.getEpochSecond()).setNanos(i.getNano()));
        }
        return b.build();
    }

    @Test
    void hostZoneIsTokyo() {
        assertEquals(9 * 3600 * 1000, TimeZone.getDefault().getOffset(0L));
    }

    @Test
    void fixtureHasEveryCaseAndRequiredId() throws IOException {
        JsonObject f = fixture();
        assertEquals(f.get("moment_case_count").getAsInt(), f.getAsJsonArray("moments").size());
        assertEquals(f.get("legacy_case_count").getAsInt(), f.getAsJsonArray("legacy").size());
        assertEquals(f.get("end_of_day_case_count").getAsInt(), f.getAsJsonArray("end_of_day").size());
        assertEquals(f.get("error_case_count").getAsInt(), f.getAsJsonArray("errors").size());
        Set<String> ids = new HashSet<>();
        for (JsonObject c : cases("moments")) ids.add(c.get("id").getAsString());
        for (JsonElement id : f.getAsJsonArray("required_moment_ids")) {
            assertTrue(ids.contains(id.getAsString()), "missing moment case " + id);
        }
    }

    @Test
    void momentsGiveTheInstantDateAndRoundTrip() throws IOException {
        int ran = 0;
        for (JsonObject c : cases("moments")) {
            String id = c.get("id").getAsString();
            LocalTimestampProto p = proto(c);
            Instant moment = LocalTimestamps.toInstant(p);
            assertEquals(Instant.parse(c.get("expected_instant").getAsString()), moment, id);
            assertEquals(LocalDate.parse(c.get("expected_date").getAsString()), LocalTimestamps.dateIn(p), id);
            LocalTimestampProto back = LocalTimestamps.fromInstant(moment, p.getTimeZone());
            assertEquals(p.getTimestamp().getSeconds(), back.getTimestamp().getSeconds(), id);
            assertEquals(p.getTimestamp().getNanos(), back.getTimestamp().getNanos(), id);
            assertEquals(p.getTimeZone(), back.getTimeZone(), id);
            assertEquals(p, back, id);
            ran++;
        }
        assertEquals(fixture().get("moment_case_count").getAsInt(), ran);
    }

    @Test
    void legacyDecoderReadsTheUtcWallClockInTheZone() throws IOException {
        int ran = 0;
        for (JsonObject c : cases("legacy")) {
            assertEquals(Instant.parse(c.get("expected_instant").getAsString()),
                    LocalTimestamps.decodeLegacyUtcMidnight(proto(c)), c.get("id").getAsString());
            ran++;
        }
        assertEquals(fixture().get("legacy_case_count").getAsInt(), ran);
    }

    @Test
    void endOfDayIsTheNextLocalMidnightMinusOneMillisecond() throws IOException {
        int ran = 0;
        for (JsonObject c : cases("end_of_day")) {
            Instant got = LocalTimestamps.endOfDay(LocalDate.parse(c.get("date").getAsString()),
                    c.get("time_zone").getAsString());
            assertTrue(Instant.parse(c.get("expected").getAsString()).equals(got), c.get("id") + ": " + got);
            assertEquals(999_000_000, got.getNano(), c.get("id").getAsString());
            ran++;
        }
        assertEquals(fixture().get("end_of_day_case_count").getAsInt(), ran);
    }

    @Test
    void errorCasesRaiseTheTypedErrorNamingTheField() throws IOException {
        int ran = 0;
        for (JsonObject c : cases("errors")) {
            String id = c.get("id").getAsString();
            String field = c.get("field").getAsString();
            LocalTimestampProto p = proto(c);
            String zone = c.get("time_zone").getAsString();
            JsonArray calls = c.getAsJsonArray("calls");
            assertFalse(calls.isEmpty(), id);
            for (JsonElement call : calls) {
                String name = call.getAsString();
                Executable run = switch (name) {
                    case "toInstant" -> () -> LocalTimestamps.toInstant(p);
                    case "fromInstant" -> () -> LocalTimestamps.fromInstant(Instant.parse("2026-12-24T15:00:00Z"), zone);
                    case "dateIn" -> () -> LocalTimestamps.dateIn(p);
                    case "endOfDay" -> () -> LocalTimestamps.endOfDay(LocalDate.of(2026, 12, 24), zone);
                    case "decodeLegacyUtcMidnight" -> () -> LocalTimestamps.decodeLegacyUtcMidnight(p);
                    default -> throw new AssertionError("unknown call " + name);
                };
                ModelValidationException e = assertThrows(ModelValidationException.class, run, id + " " + name);
                assertEquals(field, e.getField(), id + " " + name);
            }
            ran++;
        }
        assertEquals(fixture().get("error_case_count").getAsInt(), ran);
    }

    @Test
    void helperNeverReadsTheHostZone() throws IOException {
        String code = stripComments(Files.readString(HELPER));
        for (String banned : List.of("systemDefault", "TimeZone.getDefault", "systemDefaultZone", "Clock.",
                "ZonedDateTime.now", "LocalDateTime.now", "LocalDate.now")) {
            assertFalse(code.contains(banned), "LocalTimestamps.java uses " + banned);
        }
    }

    static String stripComments(String source) {
        Matcher m = Pattern.compile("/\\*.*?\\*/|//[^\\n]*", Pattern.DOTALL).matcher(source);
        return m.replaceAll("");
    }
}
