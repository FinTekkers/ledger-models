package common.models.transaction;

import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.Message;
import com.google.protobuf.Timestamp;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import protos.serializers.util.proto.LocalTimestamps;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * LM-713: the fixture rows under src/test/resources/fixtures were captured
 * before LM-713, when the Java writer used the legacy rule (the UTC wall clock
 * of {@code timestamp} stood for the same wall clock in {@code time_zone}).
 * {@link #migrate} rewrites every {@link LocalTimestampProto} in a row to its
 * true moment, as LS-352 migrated stored rows, so the row matches what the
 * same objects write today.
 */
final class LegacyStampRows {

    private LegacyStampRows() {
    }

    @SuppressWarnings("unchecked")
    static <M extends Message> M migrate(M message) {
        if (message instanceof LocalTimestampProto ts) {
            return (M) trueMoment(ts);
        }
        Message.Builder b = message.toBuilder();
        for (Map.Entry<FieldDescriptor, Object> e : message.getAllFields().entrySet()) {
            FieldDescriptor f = e.getKey();
            if (f.getJavaType() != FieldDescriptor.JavaType.MESSAGE) continue;
            if (f.isRepeated()) {
                List<?> values = (List<?>) e.getValue();
                for (int i = 0; i < values.size(); i++) b.setRepeatedField(f, i, migrate((Message) values.get(i)));
            } else {
                b.setField(f, migrate((Message) e.getValue()));
            }
        }
        return (M) b.build();
    }

    @SuppressWarnings("deprecation")
    private static LocalTimestampProto trueMoment(LocalTimestampProto ts) {
        if (!ts.hasTimestamp() || ts.getTimeZone().isBlank()) return ts;
        Instant moment = LocalTimestamps.decodeLegacyUtcMidnight(ts);
        return ts.toBuilder()
                .setTimestamp(Timestamp.newBuilder().setSeconds(moment.getEpochSecond()).setNanos(moment.getNano()))
                .build();
    }
}
