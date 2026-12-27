package common.models.transaction;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.Timestamp;
import common.models.errors.ModelValidationException;
import common.models.portfolio.Portfolio;
import common.models.security.Security;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import protos.serializers.util.proto.LocalTimestamps;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-713: ProtoSerializationUtil always reads and writes the true moment,
 * whether {@code setTrueMomentTimestamps} was called with true, with false or
 * not at all; the switch and the legacy decoder stay public and deprecated;
 * the stamp cases in test-fixtures/golden/lm-713.json. The UNSET cases make
 * no setter call, here or in any set-up method.
 */
@SuppressWarnings("deprecation")
class TrueMomentTimestampsTest {

    private static final Path FIXTURE = Path.of("..", "test-fixtures", "golden", "lm-713.json");
    private static final ZoneId NEW_YORK = ZoneId.of("America/New_York");
    /** 2026-12-24T00:00:00Z. */
    private static final long CHRISTMAS_EVE_SECONDS = 1798070400L;

    enum Switch { TRUE, FALSE, UNSET }

    private final Security.Fetcher securityFetcher = Security.getFetcher();
    private final Portfolio.Fetcher portfolioFetcher = Portfolio.getFetcher();

    @BeforeEach
    void noFetchers() {
        Security.setFetcher(null);
        Portfolio.setFetcher(null);
    }

    @AfterEach
    void restore() {
        Security.setFetcher(securityFetcher);
        Portfolio.setFetcher(portfolioFetcher);
    }

    private static void apply(Switch s) {
        if (s == Switch.TRUE) ProtoSerializationUtil.setTrueMomentTimestamps(true);
        if (s == Switch.FALSE) ProtoSerializationUtil.setTrueMomentTimestamps(false);
    }

    private static LocalTimestampProto christmasEve() {
        return LocalTimestampProto.newBuilder()
                .setTimestamp(Timestamp.newBuilder().setSeconds(CHRISTMAS_EVE_SECONDS))
                .setTimeZone("America/New_York")
                .build();
    }

    @ParameterizedTest
    @EnumSource(Switch.class)
    void readsMidnightUtcAsSevenPmNewYorkOnThe23rd(Switch s) {
        apply(s);

        ZonedDateTime read = ProtoSerializationUtil.deserializeTimestamp(christmasEve());

        assertEquals(LocalDate.of(2026, 12, 23), read.toLocalDate());
        assertEquals(LocalTime.of(19, 0), read.toLocalTime());
        assertEquals(ZoneOffset.ofHours(-5), read.getOffset());
        assertEquals(NEW_YORK, read.getZone());
        assertTrue(ProtoSerializationUtil.isTrueMomentTimestamps());
    }

    @ParameterizedTest
    @EnumSource(Switch.class)
    void writesSevenPmNewYorkOnThe23rdAsMidnightUtc(Switch s) {
        apply(s);

        LocalTimestampProto written = ProtoSerializationUtil.serializeTimestamp(
                ZonedDateTime.of(2026, 12, 23, 19, 0, 0, 0, NEW_YORK));

        assertEquals(CHRISTMAS_EVE_SECONDS, written.getTimestamp().getSeconds());
        assertEquals(0, written.getTimestamp().getNanos());
        assertEquals("America/New_York", written.getTimeZone());
        assertTrue(ProtoSerializationUtil.isTrueMomentTimestamps());
    }

    @Test
    void throughTransaction_withTheSwitchOff_readsAndWritesTheTrueMoment() {
        ProtoSerializationUtil.setTrueMomentTimestamps(false);
        LocalTimestampProto in = christmasEve();
        TransactionProto bytes = TransactionSerializer.getInstance().serialize(TransactionGoldenFixtures.buy())
                .toBuilder().setAsOf(in).build();

        Transaction t = TransactionSerializer.getInstance().deserialize(bytes);

        assertEquals(ZonedDateTime.of(2026, 12, 23, 19, 0, 0, 0, NEW_YORK), t.getAsOf());
        assertEquals(Instant.ofEpochSecond(CHRISTMAS_EVE_SECONDS), t.getAsOf().toInstant());
        assertEquals(in, TransactionSerializer.getInstance().serialize(t).getAsOf());
    }

    @Test
    void blankZoneStillRaisesNamingTheCallersField() {
        LocalTimestampProto blank = christmasEve().toBuilder().setTimeZone(" ").build();
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> ProtoSerializationUtil.deserializeTimestamp(blank, "price.as_of"));
        assertEquals("price.as_of.time_zone", e.getViolations().get(0).getField());
    }

    @Test
    void switchAndLegacyDecoderStayPublicAndDeprecated() throws NoSuchMethodException {
        List<Method> methods = List.of(
                ProtoSerializationUtil.class.getMethod("setTrueMomentTimestamps", boolean.class),
                ProtoSerializationUtil.class.getMethod("isTrueMomentTimestamps"),
                LocalTimestamps.class.getMethod("decodeLegacyUtcMidnight", LocalTimestampProto.class));
        for (Method m : methods) {
            assertTrue(Modifier.isPublic(m.getModifiers()), m.getName());
            assertTrue(Modifier.isStatic(m.getModifiers()), m.getName());
            assertTrue(m.isAnnotationPresent(Deprecated.class), m.getName());
        }
    }

    private static List<JsonObject> stampCases() throws IOException {
        assertTrue(Files.isRegularFile(FIXTURE), "LM-713 golden fixture missing: " + FIXTURE);
        JsonObject f = JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject();
        List<JsonObject> out = new ArrayList<>();
        for (JsonElement e : f.getAsJsonArray("stamps")) out.add(e.getAsJsonObject());
        assertEquals(f.get("stamp_case_count").getAsInt(), out.size());
        return out;
    }

    @Test
    void goldenStampsReadAsTheirLocalWallClockAndWriteBackUnchanged() throws IOException {
        for (JsonObject c : stampCases()) {
            String id = c.get("id").getAsString();
            ZoneId zone = ZoneId.of(c.get("time_zone").getAsString());
            LocalTimestampProto proto = LocalTimestampProto.newBuilder()
                    .setTimestamp(Timestamp.newBuilder()
                            .setSeconds(c.get("seconds").getAsLong())
                            .setNanos(c.get("nanos").getAsInt()))
                    .setTimeZone(c.get("time_zone").getAsString())
                    .build();
            assertEquals(Instant.parse(c.get("timestamp").getAsString()).getEpochSecond(),
                    proto.getTimestamp().getSeconds(), id);

            ZonedDateTime read = ProtoSerializationUtil.deserializeTimestamp(proto);
            assertEquals(LocalDateTime.parse(c.get("local").getAsString()), read.toLocalDateTime(), id);
            assertEquals(ZoneOffset.of(c.get("offset").getAsString()), read.getOffset(), id);
            assertEquals(LocalDate.parse(c.get("expected_date").getAsString()), read.toLocalDate(), id);

            LocalTimestampProto written = ProtoSerializationUtil.serializeTimestamp(
                    ZonedDateTime.of(LocalDateTime.parse(c.get("local").getAsString()), zone));
            assertEquals(proto, written, id);
        }
    }
}
