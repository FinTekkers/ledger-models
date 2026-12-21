package protos.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.position.PositionProto;
import fintekkers.requests.util.errors.Error.ErrorCode;
import fintekkers.requests.util.errors.Error.WarningProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-585 — the P&L contract on the wire.
 *
 * <p>P&L warnings on PositionProto.warnings round-trip equal (metric 2). Since
 * the 21 Dec owner ruling (LS-131) each warning is a WarningProto in the
 * warnings of the position it is about, with measure set to the measure it is
 * about, or unset when it is about the whole position. Measures and codes are
 * named, never numbered.
 * (WarningProto.position_warning and PositionProto.price_used were removed on
 * 21 Dec, fields 3 and 23 reserved.)
 */
class PnlContractRoundtripTest {

    private static WarningProto warning(String code, MeasureProto measure) {
        return WarningProto.newBuilder().setCode(ErrorCode.valueOf(code)).setMeasure(measure).build();
    }

    private static PositionProto roundtrip(PositionProto position) throws InvalidProtocolBufferException {
        return PositionProto.parseFrom(position.toByteArray());
    }

    @ParameterizedTest
    @ValueSource(strings = {"STALE_PRICE", "NO_PRICE", "ZERO_COST", "UNSUPPORTED_IN_VIEW", "TIPS_NO_CPI", "FRN_NO_FIXING"})
    void positionWarningsRoundtripForEachCode(String code) throws InvalidProtocolBufferException {
        PositionProto position = PositionProto.newBuilder()
                .addWarnings(warning(code, MeasureProto.PROFIT_LOSS))
                .build();
        PositionProto back = roundtrip(position);
        assertEquals(position, back);
        assertEquals(1, back.getWarningsCount());
        assertEquals(ErrorCode.valueOf(code), back.getWarnings(0).getCode());
        assertEquals(MeasureProto.PROFIT_LOSS, back.getWarnings(0).getMeasure());
    }

    @Test
    void warningWithAndWithoutAMeasureRoundtrip() throws InvalidProtocolBufferException {
        PositionProto position = PositionProto.newBuilder()
                .addWarnings(warning("UNSUPPORTED_IN_VIEW", MeasureProto.REALIZED_PROFIT_LOSS))
                .addWarnings(WarningProto.newBuilder().setCode(ErrorCode.NO_PRICE))
                .build();
        PositionProto back = roundtrip(position);
        assertEquals(position, back);
        assertEquals(ErrorCode.UNSUPPORTED_IN_VIEW, back.getWarnings(0).getCode());
        assertEquals(MeasureProto.REALIZED_PROFIT_LOSS, back.getWarnings(0).getMeasure());
        // Unset: about the whole position.
        assertEquals(ErrorCode.NO_PRICE, back.getWarnings(1).getCode());
        assertEquals(MeasureProto.UNKNOWN_MEASURE, back.getWarnings(1).getMeasure());
    }

    @Test
    void noWarningsReadsBackEmpty() throws InvalidProtocolBufferException {
        PositionProto back = roundtrip(PositionProto.getDefaultInstance());
        assertTrue(back.getWarningsList().isEmpty());
    }
}
