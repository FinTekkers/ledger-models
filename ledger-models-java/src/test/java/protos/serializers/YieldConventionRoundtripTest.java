package protos.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.requests.valuation.BondInput;
import fintekkers.requests.valuation.ProductInput;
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
 * <p>BondInput.yield_convention (3) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips inside a
 * ValuationRequestProto, and request bytes written by v1.1.62 (before LM-522)
 * parse as COMPOUNDED.
 */
class YieldConventionRoundtripTest {

    private static final Path OLD_REQUEST_HEX = Path.of("..", "test-fixtures", "wire", "lm-509-request-v1.1.62.hex");

    @Test
    void enumNumbers() {
        assertEquals(0, YieldConventionProto.COMPOUNDED.getNumber());
        assertEquals(1, YieldConventionProto.STREET.getNumber());
        assertEquals(3, BondInput.YIELD_CONVENTION_FIELD_NUMBER);
    }

    @Test
    void streetRoundTrips() throws InvalidProtocolBufferException {
        ValuationRequestProto request = ValuationRequestProto.newBuilder()
                .setProductInput(ProductInput.newBuilder()
                        .setBond(BondInput.newBuilder().setYieldConvention(YieldConventionProto.STREET)))
                .build();
        BondInput parsed = ValuationRequestProto.parseFrom(request.toByteArray()).getProductInput().getBond();
        assertEquals(YieldConventionProto.STREET, parsed.getYieldConvention());
        assertEquals(1, parsed.getYieldConventionValue());
    }

    @Test
    void v1162RequestBytesReadCompounded() throws IOException {
        byte[] bytes = HexFormat.of().parseHex(Files.readString(OLD_REQUEST_HEX).trim());
        ValuationRequestProto parsed = ValuationRequestProto.parseFrom(bytes);
        assertTrue(parsed.getProductInput().hasBond());
        assertEquals(YieldConventionProto.COMPOUNDED, parsed.getProductInput().getBond().getYieldConvention());
        assertEquals(0, parsed.getProductInput().getBond().getYieldConventionValue());
    }
}
