package protos.serializers.util.proto;

import com.google.protobuf.Timestamp;
import common.models.errors.ModelValidationException;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Set;

/**
 * Helpers for the meaning of {@link LocalTimestampProto} (LM-707,
 * docs/adr/local_timestamp_meaning.md): {@code timestamp} is the true moment
 * in UTC and {@code time_zone} is the IANA zone to show it in and take its
 * date from. {@code "Z"} is read as {@code "UTC"}; any other fixed offset is
 * rejected.
 *
 * <p>{@link ProtoSerializationUtil#serializeTimestamp} and
 * {@link ProtoSerializationUtil#deserializeTimestamp} follow the same meaning
 * (LM-713).
 *
 * <p>Errors are {@link ModelValidationException}s naming
 * {@code local_timestamp.timestamp} or {@code local_timestamp.time_zone}.
 * Precision is nanoseconds.
 */
public final class LocalTimestamps {

    static final String TIMESTAMP_FIELD = "local_timestamp.timestamp";
    static final String TIME_ZONE_FIELD = "local_timestamp.time_zone";

    private static final Set<String> IANA_ZONE_IDS = ZoneId.getAvailableZoneIds();

    private LocalTimestamps() {
    }

    /** The true moment {@code ts.timestamp} stands for. */
    public static Instant toInstant(LocalTimestampProto ts) {
        zoneOf(ts);
        return timestampOf(ts);
    }

    /** A stamp for {@code moment}, labelled {@code timeZone} as given. */
    public static LocalTimestampProto fromInstant(Instant moment, String timeZone) {
        if (moment == null) {
            throw error(TIMESTAMP_FIELD, TIMESTAMP_FIELD + " is required but the moment was null");
        }
        zone(timeZone);
        return LocalTimestampProto.newBuilder()
                .setTimestamp(Timestamp.newBuilder()
                        .setSeconds(moment.getEpochSecond())
                        .setNanos(moment.getNano())
                        .build())
                .setTimeZone(timeZone)
                .build();
    }

    /** The local date of the moment in {@code ts.time_zone}. */
    public static LocalDate dateIn(LocalTimestampProto ts) {
        ZoneId zone = zoneOf(ts);
        return timestampOf(ts).atZone(zone).toLocalDate();
    }

    /**
     * The last millisecond of {@code date} in {@code timeZone}: the start of
     * the next local day minus 1 ms. If local midnight falls in a gap, the
     * day starts at the first valid instant after it.
     */
    public static Instant endOfDay(LocalDate date, String timeZone) {
        ZoneId zone = zone(timeZone);
        if (date == null) {
            throw error("date", "date is required but was null");
        }
        return date.plusDays(1).atStartOfDay(zone).toInstant().minus(Duration.ofMillis(1));
    }

    /**
     * Reads a legacy row, where the UTC wall clock of {@code timestamp} stood
     * for the same wall clock in {@code time_zone}: {@code 2026-12-24T00:00:00Z}
     * labelled {@code America/New_York} is {@code 2026-12-24T05:00:00Z}. In an
     * overlap the earlier offset is used; in a gap the wall clock moves
     * forward by the gap ({@link ZonedDateTime#of}).
     *
     * @deprecated since LM-713: kept only to read rows written before the
     *             true-moment rule. Use {@link #toInstant} for every other stamp.
     */
    @Deprecated
    public static Instant decodeLegacyUtcMidnight(LocalTimestampProto ts) {
        ZoneId zone = zoneOf(ts);
        LocalDateTime wallClock = LocalDateTime.ofInstant(timestampOf(ts), ZoneOffset.UTC);
        return ZonedDateTime.of(wallClock, zone).toInstant();
    }

    /**
     * The zone a {@code time_zone} label names: an IANA name, or {@code "Z"}
     * for UTC.
     *
     * @throws ModelValidationException naming {@code local_timestamp.time_zone}
     *         if the label is null, blank, a fixed offset or not an IANA name
     */
    static ZoneId zone(String timeZone) {
        if (timeZone == null || timeZone.isBlank()) {
            throw error(TIME_ZONE_FIELD, TIME_ZONE_FIELD + " is required but was empty. "
                    + "Use an IANA zone name, e.g. \"UTC\" or \"America/New_York\".");
        }
        if (timeZone.equals("Z")) {
            return ZoneId.of("UTC");
        }
        if (!IANA_ZONE_IDS.contains(timeZone)) {
            throw error(TIME_ZONE_FIELD, TIME_ZONE_FIELD + " \"" + timeZone
                    + "\" is not an IANA zone name (fixed offsets other than Z are not accepted)");
        }
        return ZoneId.of(timeZone);
    }

    private static ZoneId zoneOf(LocalTimestampProto ts) {
        if (ts == null) {
            throw error(TIMESTAMP_FIELD, TIMESTAMP_FIELD + " is required but the stamp was null");
        }
        return zone(ts.getTimeZone());
    }

    private static Instant timestampOf(LocalTimestampProto ts) {
        if (!ts.hasTimestamp()) {
            throw error(TIMESTAMP_FIELD, TIMESTAMP_FIELD + " is required but unset");
        }
        return Instant.ofEpochSecond(ts.getTimestamp().getSeconds(), ts.getTimestamp().getNanos());
    }

    private static ModelValidationException error(String field, String message) {
        return new ModelValidationException(List.of(ModelValidationException.violation(field, null, message)));
    }
}
