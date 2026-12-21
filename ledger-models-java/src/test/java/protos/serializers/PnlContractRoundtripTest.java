package protos.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.MeasureProto;
import fintekkers.requests.util.errors.Error.ErrorCode;
import fintekkers.requests.util.errors.Error.PositionWarningProto;
import fintekkers.requests.util.errors.Error.WarningProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-585 — the P&L contract on the wire.
 *
 * <p>WarningProto.position_warning, with each P&L ErrorCode, round-trips equal
 * (metric 2). Unset reads back unset; an all-zero position_warning still reads
 * back as set. Measures and codes are named, never numbered.
 * (PositionProto.price_used was removed on 21 Dec, field 23 reserved.)
 */
class PnlContractRoundtripTest {

    private static WarningProto warning(String code, int index, MeasureProto measure) {
        return WarningProto.newBuilder()
                .setCode(ErrorCode.valueOf(code))
                .setPositionWarning(PositionWarningProto.newBuilder().setPositionIndex(index).setMeasure(measure))
                .build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"STALE_PRICE", "NO_PRICE", "ZERO_COST", "UNSUPPORTED_IN_VIEW", "TIPS_NO_CPI"})
    void positionWarningRoundtripsForEachCode(String code) throws InvalidProtocolBufferException {
        WarningProto warning = warning(code, 2, MeasureProto.PROFIT_LOSS);
        WarningProto back = WarningProto.parseFrom(warning.toByteArray());
        assertEquals(warning, back);
        assertEquals(ErrorCode.valueOf(code), back.getCode());
        assertTrue(back.hasPositionWarning());
        assertEquals(2, back.getPositionWarning().getPositionIndex());
        assertEquals(MeasureProto.PROFIT_LOSS, back.getPositionWarning().getMeasure());
    }

    @Test
    void realizedInTaxLotViewWarningRoundtrips() throws InvalidProtocolBufferException {
        WarningProto warning = warning("UNSUPPORTED_IN_VIEW", 1, MeasureProto.REALIZED_PROFIT_LOSS);
        assertEquals(warning, WarningProto.parseFrom(warning.toByteArray()));
    }

    @Test
    void zeroValuedPositionWarningStillReadsAsSet() throws InvalidProtocolBufferException {
        // R3: proto3 writes no zero inner fields; only presence ties it to position 0.
        WarningProto warning = warning("NO_PRICE", 0, MeasureProto.UNKNOWN_MEASURE);
        WarningProto back = WarningProto.parseFrom(warning.toByteArray());
        assertEquals(warning, back);
        assertTrue(back.hasPositionWarning());
        assertEquals(0, back.getPositionWarning().getPositionIndex());
        assertEquals(MeasureProto.UNKNOWN_MEASURE, back.getPositionWarning().getMeasure());
    }

    @Test
    void warningWithOnlyACodeHasNoPositionWarning() throws InvalidProtocolBufferException {
        // R4: an old-shape warning is not given a subject.
        WarningProto back = WarningProto.parseFrom(
                WarningProto.newBuilder().setCode(ErrorCode.STALE_PRICE).build().toByteArray());
        assertEquals(ErrorCode.STALE_PRICE, back.getCode());
        assertFalse(back.hasPositionWarning());
    }
}
