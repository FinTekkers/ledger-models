package protos.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.requests.valuation.ValuationRequestProto;
import fintekkers.requests.valuation.YieldConventionProto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-522 — the yield convention contract.
 *
 * <p>ValuationRequestProto.yield_convention (90) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, and request
 * bytes written by v1.1.62 (before LM-522) parse as COMPOUNDED.
 */
class YieldConventionRoundtripTest {

    private static final Path OLD_REQUEST_HEX = Path.of("..", "test-fixtures", "wire", "lm-509-request-v1.1.62.hex");

    @Test
    void enumNumbers() {
        assertEquals(0, YieldConventionProto.COMPOUNDED.getNumber());
        assertEquals(1, YieldConventionProto.STREET.getNumber());
        assertEquals(90, ValuationRequestProto.YIELD_CONVENTION_FIELD_NUMBER);
    }

    @Test
    void streetRoundTrips() throws InvalidProtocolBufferException {
        ValuationRequestProto request = ValuationRequestProto.newBuilder()
                .setYieldConvention(YieldConventionProto.STREET)
                .build();
        ValuationRequestProto parsed = ValuationRequestProto.parseFrom(request.toByteArray());
        assertEquals(YieldConventionProto.STREET, parsed.getYieldConvention());
        assertEquals(1, parsed.getYieldConventionValue());
    }

    @Test
    void v1162RequestBytesReadCompounded() throws IOException {
        byte[] bytes = HexFormat.of().parseHex(Files.readString(OLD_REQUEST_HEX).trim());
        ValuationRequestProto parsed = ValuationRequestProto.parseFrom(bytes);
        assertTrue(parsed.hasProductInput());
        assertEquals(YieldConventionProto.COMPOUNDED, parsed.getYieldConvention());
        assertEquals(0, parsed.getYieldConventionValue());
    }
}
