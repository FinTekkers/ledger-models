package fintekkers.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Timestamp;
import common.util.ObjectTypes;
import fintekkers.models.position.MeasureMapEntry;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.models.util.Uuid.UUIDProto;
import fintekkers.requests.security.SecurityValuationRequestProto;
import fintekkers.requests.security.SecurityValuationResponseProto;
import fintekkers.requests.util.errors.Summary.SummaryProto;
import fintekkers.requests.valuation.OptionInputsUsedProto;
import fintekkers.requests.valuation.ValuationResponseProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-704: the Security.GetValuation request and response round-trip
 * unchanged, with both stored prices set and with both unset. Unset prices
 * read back absent (has* is false), never as a default PriceProto. Parity
 * with Python test_lm704_security_valuation.py, Rust
 * security_valuation_roundtrip_test.rs and JS security_valuation.test.ts.
 */
class SecurityValuationRoundtripTest {

    private static final UUIDProto OPTION =
            ProtoSerializationUtil.serializeUUID(UUID.fromString("7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d"));
    private static final UUIDProto UNDERLIER = ProtoSerializationUtil.serializeUUID(new UUID(0, 3));
    private static final LocalTimestampProto VALUATION_AT = at(1798934400L);
    private static final LocalTimestampProto PRICE_AT = at(1798848000L);
    private static final List<MeasureProto> MEASURES =
            List.of(MeasureProto.MARKET_VALUE, MeasureProto.DELTA, MeasureProto.GAMMA);

    private static LocalTimestampProto at(long seconds) {
        return LocalTimestampProto.newBuilder().setTimestamp(Timestamp.newBuilder().setSeconds(seconds))
                .setTimeZone("America/New_York").build();
    }

    private static SecurityValuationRequestProto request() {
        SecurityValuationRequestProto.Builder b = SecurityValuationRequestProto.newBuilder()
                .setSecurityId(OPTION).setAsofDatetime(VALUATION_AT).addAllMeasures(MEASURES);
        ObjectTypes.stamp(b, ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_REQUEST);
        return b.build();
    }

    /** A stored price whose security is a link: is_link and uuid only. */
    private static PriceProto storedPrice(long n, UUIDProto security, String value) {
        return PriceProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(new UUID(0, n))).setAsOf(PRICE_AT)
                .setPrice(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal(value)))
                .setSecurity(SecurityProto.newBuilder().setIsLink(true).setUuid(security)).build();
    }

    private static SecurityValuationResponseProto responseWithPrices() {
        ValuationResponseProto.Builder valuation = ValuationResponseProto.newBuilder()
                .addMeasureResults(MeasureMapEntry.newBuilder().setMeasure(MeasureProto.DELTA)
                        .setMeasureDecimalValue(ProtoSerializationUtil.serializeBigDecimal(new BigDecimal("0.54"))))
                .setSummary(SummaryProto.getDefaultInstance())
                .setOptionInputsUsed(OptionInputsUsedProto.newBuilder()
                        .setPriceDate(ProtoSerializationUtil.serializeLocalDate(LocalDate.of(2026, 12, 24))));
        ObjectTypes.stamp(valuation, ObjectTypeProto.OBJECT_TYPE_VALUATION_RESPONSE);
        SecurityValuationResponseProto.Builder b = SecurityValuationResponseProto.newBuilder()
                .setValuation(valuation)
                .setSecurityPrice(storedPrice(1, OPTION, "1.42"))
                .setUnderlierPrice(storedPrice(2, UNDERLIER, "265.10"));
        ObjectTypes.stamp(b, ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
        return b.build();
    }

    @Test
    void requestRoundTripsUnchanged() throws InvalidProtocolBufferException {
        SecurityValuationRequestProto original = request();
        SecurityValuationRequestProto decoded = SecurityValuationRequestProto.parseFrom(original.toByteArray());
        assertEquals(original, decoded);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_REQUEST, ObjectTypes.readType(decoded));
        assertEquals(OPTION, decoded.getSecurityId());
        assertEquals(VALUATION_AT, decoded.getAsofDatetime());
        assertEquals(MEASURES, decoded.getMeasuresList());
    }

    @Test
    void responseWithBothPricesRoundTripsUnchanged() throws InvalidProtocolBufferException {
        SecurityValuationResponseProto original = responseWithPrices();
        SecurityValuationResponseProto decoded = SecurityValuationResponseProto.parseFrom(original.toByteArray());
        assertEquals(original, decoded);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE, ObjectTypes.readType(decoded));

        assertTrue(decoded.hasSecurityPrice());
        assertTrue(decoded.hasUnderlierPrice());
        assertEquals("1.42", ProtoSerializationUtil.deserializeBigDecimal(decoded.getSecurityPrice().getPrice()).toPlainString());
        assertEquals("265.10", ProtoSerializationUtil.deserializeBigDecimal(decoded.getUnderlierPrice().getPrice()).toPlainString());
        assertEquals(PRICE_AT, decoded.getSecurityPrice().getAsOf());
        assertEquals(SecurityProto.newBuilder().setIsLink(true).setUuid(OPTION).build(),
                decoded.getSecurityPrice().getSecurity());
        assertEquals(SecurityProto.newBuilder().setIsLink(true).setUuid(UNDERLIER).build(),
                decoded.getUnderlierPrice().getSecurity());
        assertEquals(MeasureProto.DELTA, decoded.getValuation().getMeasureResults(0).getMeasure());
    }

    @Test
    void responseWithBothPricesUnsetReadsBackAbsent() throws InvalidProtocolBufferException {
        SecurityValuationResponseProto.Builder b = SecurityValuationResponseProto.newBuilder();
        ObjectTypes.stamp(b, ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
        SecurityValuationResponseProto original = b.build();
        SecurityValuationResponseProto decoded = SecurityValuationResponseProto.parseFrom(original.toByteArray());
        assertEquals(original, decoded);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE, ObjectTypes.readType(decoded));
        assertFalse(decoded.hasSecurityPrice());
        assertFalse(decoded.hasUnderlierPrice());
        assertFalse(decoded.hasValuation());
    }
}
