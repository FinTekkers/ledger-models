package common.models.transaction;

import com.google.protobuf.Timestamp;
import common.models.portfolio.Portfolio;
import common.models.security.Security;
import fintekkers.models.transaction.TransactionProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-707 metric 5: ProtoSerializationUtil's process-wide true-moment switch
 * (off by default), directly and through the Transaction wrapper, and the
 * {@code Z} label. Every test turns the switch off afterwards.
 */
class TrueMomentTimestampsTest {

    private static final ZoneId NEW_YORK = ZoneId.of("America/New_York");
    private static final Instant MOMENT = Instant.parse("2026-12-24T15:00:00Z");

    private final Security.Fetcher securityFetcher = Security.getFetcher();
    private final Portfolio.Fetcher portfolioFetcher = Portfolio.getFetcher();

    @BeforeEach
    void noFetchers() {
        ProtoSerializationUtil.setTrueMomentTimestamps(false);
        Security.setFetcher(null);
        Portfolio.setFetcher(null);
    }

    @AfterEach
    void restore() {
        ProtoSerializationUtil.setTrueMomentTimestamps(false);
        Security.setFetcher(securityFetcher);
        Portfolio.setFetcher(portfolioFetcher);
    }

    private static LocalTimestampProto stamp(String zone) {
        return LocalTimestampProto.newBuilder()
                .setTimestamp(Timestamp.newBuilder().setSeconds(MOMENT.getEpochSecond()))
                .setTimeZone(zone)
                .build();
    }

    private static TransactionProto buyWithAsOf(LocalTimestampProto asOf) {
        boolean on = ProtoSerializationUtil.isTrueMomentTimestamps();
        ProtoSerializationUtil.setTrueMomentTimestamps(false);
        try {
            return TransactionSerializer.getInstance().serialize(TransactionGoldenFixtures.buy())
                    .toBuilder().setAsOf(asOf).build();
        } finally {
            ProtoSerializationUtil.setTrueMomentTimestamps(on);
        }
    }

    @Test
    void switchIsOffByDefault() {
        assertFalse(ProtoSerializationUtil.isTrueMomentTimestamps());
    }

    @Test
    void on_readsTheTrueMomentAndWritesItBackUnchanged() {
        ProtoSerializationUtil.setTrueMomentTimestamps(true);
        LocalTimestampProto in = stamp("America/New_York");

        ZonedDateTime read = ProtoSerializationUtil.deserializeTimestamp(in);

        assertEquals(ZonedDateTime.of(2026, 12, 24, 10, 0, 0, 0, NEW_YORK), read);
        assertEquals(in, ProtoSerializationUtil.serializeTimestamp(read));
    }

    @Test
    void off_keepsTheLegacyWallClockRule() {
        LocalTimestampProto in = stamp("America/New_York");

        ZonedDateTime read = ProtoSerializationUtil.deserializeTimestamp(in);

        assertEquals(ZonedDateTime.of(2026, 12, 24, 15, 0, 0, 0, NEW_YORK), read);
        assertEquals(in, ProtoSerializationUtil.serializeTimestamp(read));
        // The legacy writer stores 10:00 in New York as 10:00 UTC.
        assertEquals(Instant.parse("2026-12-24T10:00:00Z").getEpochSecond(),
                ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.of(2026, 12, 24, 10, 0, 0, 0, NEW_YORK))
                        .getTimestamp().getSeconds());
    }

    @Test
    void on_throughTransaction_readsTenNewYorkAndWritesBackUnchanged() {
        LocalTimestampProto in = stamp("America/New_York");
        TransactionProto bytes = buyWithAsOf(in);
        ProtoSerializationUtil.setTrueMomentTimestamps(true);

        Transaction t = TransactionSerializer.getInstance().deserialize(bytes);

        assertEquals(ZonedDateTime.of(2026, 12, 24, 10, 0, 0, 0, NEW_YORK), t.getAsOf());
        assertEquals(MOMENT, t.getAsOf().toInstant());
        assertEquals(in, TransactionSerializer.getInstance().serialize(t).getAsOf());
    }

    @Test
    void off_throughTransaction_isTheSameAsBefore() {
        LocalTimestampProto in = stamp("America/New_York");
        TransactionProto bytes = buyWithAsOf(in);

        Transaction t = TransactionSerializer.getInstance().deserialize(bytes);

        assertEquals(ZonedDateTime.of(2026, 12, 24, 15, 0, 0, 0, NEW_YORK), t.getAsOf());
        assertEquals(in, TransactionSerializer.getInstance().serialize(t).getAsOf());
    }

    @Test
    void zLabelReadsAsUtc_onAndOff() {
        LocalTimestampProto in = stamp("Z");
        for (boolean on : new boolean[]{false, true}) {
            ProtoSerializationUtil.setTrueMomentTimestamps(on);
            ZonedDateTime read = ProtoSerializationUtil.deserializeTimestamp(in);
            assertEquals(MOMENT, read.toInstant(), "switch " + on);
            assertEquals(ZoneOffset.UTC, read.getOffset(), "switch " + on);
            assertEquals(in, ProtoSerializationUtil.serializeTimestamp(read), "switch " + on);
        }
    }
}
