package fintekkers.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Timestamp;
import common.util.ObjectTypes;
import fintekkers.models.price.PriceSeriesBasisProto;
import fintekkers.models.price.PriceSeriesPointProto;
import fintekkers.models.price.PriceSeriesProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.corporate_action.DividendProto;
import fintekkers.models.security.corporate_action.DividendTypeProto;
import fintekkers.models.security.corporate_action.SplitProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.models.util.Uuid.UUIDProto;
import fintekkers.requests.price.PriceSeriesRequestProto;
import fintekkers.requests.price.PriceSeriesResponseProto;
import fintekkers.requests.valuation.PriceSeriesInputProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-592: the price-series request, valuation input and response round-trip
 * unchanged. Tolerance is zero: decoded equals the original, decimal scale
 * included. Parity with Python test_lm592_price_series.py, Rust
 * price_series_roundtrip_test.rs and JS lm592_price_series.test.ts.
 */
class PriceSeriesRoundtripTest {

    private static final UUIDProto SECURITY =
            ProtoSerializationUtil.serializeUUID(UUID.fromString("5f0c6a1e-3b8d-4c2a-9e47-1d2b3c4d5e6f"));
    private static final LocalTimestampProto AS_OF = LocalTimestampProto.newBuilder()
            .setTimestamp(Timestamp.newBuilder().setSeconds(1709683200L).setNanos(500))
            .setTimeZone("America/New_York").build();
    private static final List<PriceSeriesBasisProto> BASES = List.of(
            PriceSeriesBasisProto.RAW, PriceSeriesBasisProto.PRICE_RETURN, PriceSeriesBasisProto.TOTAL_RETURN);
    private static final LocalDate MAR_1 = LocalDate.of(2024, 3, 1);
    private static final LocalDate MAR_4 = LocalDate.of(2024, 3, 4);
    private static final LocalDate MAR_5 = LocalDate.of(2024, 3, 5);

    private static PriceSeriesPointProto point(LocalDate date, String value) {
        return PriceSeriesPointProto.newBuilder()
                .setDate(ProtoSerializationUtil.serializeLocalDate(date))
                .setValue(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal(value))).build();
    }

    private static PriceSeriesRequestProto request() {
        PriceSeriesRequestProto.Builder b = PriceSeriesRequestProto.newBuilder()
                .setSecurityId(SECURITY)
                .setStartDate(ProtoSerializationUtil.serializeLocalDate(MAR_1))
                .setEndDate(ProtoSerializationUtil.serializeLocalDate(MAR_5))
                .addAllBases(BASES).setAsOf(AS_OF);
        ObjectTypes.stamp(b, ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST);
        return b.build();
    }

    private static PriceSeriesInputProto input() {
        DividendProto dividend = DividendProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(new UUID(0, 1))).setAsOf(AS_OF)
                .setSecurityId(SECURITY).setExDate(ProtoSerializationUtil.serializeLocalDate(MAR_5))
                .setPayDate(ProtoSerializationUtil.serializeLocalDate(LocalDate.of(2024, 3, 20)))
                .setAmount(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal("0.50")))
                .setSettlementCurrency(SecurityProto.newBuilder().setIsLink(true)
                        .setUuid(ProtoSerializationUtil.serializeUUID(new UUID(0, 2))))
                .setDividendType(DividendTypeProto.REGULAR).build();
        SplitProto split = SplitProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(new UUID(0, 3))).setAsOf(AS_OF)
                .setSecurityId(SECURITY).setExDate(ProtoSerializationUtil.serializeLocalDate(MAR_4))
                .setFromQuantity(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal("1")))
                .setToQuantity(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal("2"))).build();
        PriceSeriesInputProto.Builder b = PriceSeriesInputProto.newBuilder()
                .setSecurityId(SECURITY)
                .setStartDate(ProtoSerializationUtil.serializeLocalDate(MAR_1))
                .setEndDate(ProtoSerializationUtil.serializeLocalDate(MAR_5))
                .addAllBases(BASES).setAsOf(AS_OF)
                .addCloses(point(MAR_1, "100.00")).addCloses(point(MAR_4, "50.50")).addCloses(point(MAR_5, "51.00"))
                .addDividends(dividend).addSplits(split);
        ObjectTypes.stamp(b, ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_INPUT);
        return b.build();
    }

    private static PriceSeriesResponseProto response() {
        PriceSeriesResponseProto.Builder b = PriceSeriesResponseProto.newBuilder().setSecurityId(SECURITY)
                .addSeries(series(PriceSeriesBasisProto.RAW, "100.00", "50.50", "51.00"))
                .addSeries(series(PriceSeriesBasisProto.PRICE_RETURN, "50.000000", "50.50", "51.000000"))
                .addSeries(series(PriceSeriesBasisProto.TOTAL_RETURN, "50.000000", "50.500000", "51.500000"));
        ObjectTypes.stamp(b, ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);
        return b.build();
    }

    private static PriceSeriesProto series(PriceSeriesBasisProto basis, String mar1, String mar4, String mar5) {
        return PriceSeriesProto.newBuilder().setBasis(basis)
                .addPoints(point(MAR_1, mar1)).addPoints(point(MAR_4, mar4)).addPoints(point(MAR_5, mar5)).build();
    }

    @Test
    void requestRoundTripsUnchanged() throws InvalidProtocolBufferException {
        PriceSeriesRequestProto original = request();
        PriceSeriesRequestProto decoded = PriceSeriesRequestProto.parseFrom(original.toByteArray());
        assertEquals(original, decoded);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST, ObjectTypes.readType(decoded));
        assertEquals(BASES, decoded.getBasesList());
    }

    @Test
    void inputRoundTripsWithRealCorporateActions() throws InvalidProtocolBufferException {
        PriceSeriesInputProto original = input();
        PriceSeriesInputProto decoded = PriceSeriesInputProto.parseFrom(original.toByteArray());
        assertEquals(original, decoded);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_INPUT, ObjectTypes.readType(decoded));
        assertEquals(BASES, decoded.getBasesList());
        assertEquals(1, decoded.getDividendsCount());
        assertNotEquals(DividendProto.getDefaultInstance(), decoded.getDividends(0));
        assertEquals("0.50", ProtoSerializationUtil.deserializeBigDecimal(decoded.getDividends(0).getAmount()).toPlainString());
        assertEquals(1, decoded.getSplitsCount());
        assertNotEquals(SplitProto.getDefaultInstance(), decoded.getSplits(0));
        assertEquals("2", ProtoSerializationUtil.deserializeBigDecimal(decoded.getSplits(0).getToQuantity()).toPlainString());
    }

    @Test
    void responseRoundTripsWithOneSeriesPerBasis() throws InvalidProtocolBufferException {
        PriceSeriesResponseProto original = response();
        PriceSeriesResponseProto decoded = PriceSeriesResponseProto.parseFrom(original.toByteArray());
        assertEquals(original, decoded);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE, ObjectTypes.readType(decoded));

        assertEquals(BASES, decoded.getSeriesList().stream().map(PriceSeriesProto::getBasis).collect(Collectors.toList()));
        Map<PriceSeriesBasisProto, PriceSeriesProto> byBasis = decoded.getSeriesList().stream()
                .collect(Collectors.toMap(PriceSeriesProto::getBasis, Function.identity()));
        assertEquals(3, byBasis.size());
        for (PriceSeriesBasisProto basis : BASES) {
            assertTrue(byBasis.get(basis).getPointsCount() >= 2, basis.name());
        }

        // 50.50 keeps scale 2 after decoding.
        PriceSeriesPointProto raw = byBasis.get(PriceSeriesBasisProto.RAW).getPoints(1);
        assertEquals(2, raw.getValue().getScale());
        assertEquals("50.50", ProtoSerializationUtil.deserializeBigDecimal(raw.getValue()).toPlainString());
        assertEquals(MAR_4, ProtoSerializationUtil.deserializeLocalDate(raw.getDate()));
    }
}
