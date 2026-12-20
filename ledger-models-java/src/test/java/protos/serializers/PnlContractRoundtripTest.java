package protos.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.position.PositionProto;
import fintekkers.models.position.PositionTypeProto;
import fintekkers.models.position.PriceUsedProto;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.util.errors.Error.ErrorCode;
import fintekkers.requests.util.errors.Error.PositionWarningProto;
import fintekkers.requests.util.errors.Error.WarningProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.*;
import static testutil.Decimals.decimal;
import static testutil.Decimals.text;

/**
 * LM-585 — the P&L contract on the wire.
 *
 * <p>WarningProto.position_warning, with each P&L ErrorCode, and
 * PositionProto.price_used round-trip equal (metrics 2 and 3). Unset reads
 * back unset; an all-zero position_warning and a partial price_used still read
 * back as set. Measures and codes are named, never numbered.
 */
class PnlContractRoundtripTest {

    private static LocalDateProto date(int year, int month, int day) {
        return LocalDateProto.newBuilder().setYear(year).setMonth(month).setDay(day).build();
    }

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

    @Test
    void priceUsedRoundtripsEqual() throws InvalidProtocolBufferException {
        PositionProto position = PositionProto.newBuilder()
                .setPriceUsed(PriceUsedProto.newBuilder()
                        .setPrice(decimal("81.375"))
                        .setBusinessDate(date(2026, 12, 18))
                        .setSource(PriceSourceProto.EVALUATED))
                .build();
        PositionProto back = PositionProto.parseFrom(position.toByteArray());
        assertEquals(position, back);
        assertTrue(back.hasPriceUsed());
        assertEquals("81.375", text(back.getPriceUsed().getPrice()));
        assertEquals(date(2026, 12, 18), back.getPriceUsed().getBusinessDate());
        assertEquals(PriceSourceProto.EVALUATED, back.getPriceUsed().getSource());
    }

    @Test
    void priceUsedUnsetReadsBackUnset() throws InvalidProtocolBufferException {
        PositionProto back = PositionProto.parseFrom(
                PositionProto.newBuilder().setPositionType(PositionTypeProto.TRANSACTION).build().toByteArray());
        assertFalse(back.hasPriceUsed());
    }

    @Test
    void priceUsedWithOnlyBusinessDateRoundtrips() throws InvalidProtocolBufferException {
        // R5: partial content, and source at its zero value.
        PositionProto position = PositionProto.newBuilder()
                .setPriceUsed(PriceUsedProto.newBuilder().setBusinessDate(date(2026, 12, 17)))
                .build();
        PositionProto back = PositionProto.parseFrom(position.toByteArray());
        assertEquals(position, back);
        assertTrue(back.hasPriceUsed());
        assertFalse(back.getPriceUsed().hasPrice());
        assertEquals(PriceSourceProto.UNKNOWN_PRICE_SOURCE, back.getPriceUsed().getSource());
    }

    @Test
    void emptyPriceUsedStillReadsAsSet() throws InvalidProtocolBufferException {
        PositionProto position = PositionProto.newBuilder()
                .setPriceUsed(PriceUsedProto.newBuilder().setSource(PriceSourceProto.UNKNOWN_PRICE_SOURCE))
                .build();
        PositionProto back = PositionProto.parseFrom(position.toByteArray());
        assertEquals(position, back);
        assertTrue(back.hasPriceUsed());
    }
}
