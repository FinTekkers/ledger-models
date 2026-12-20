"use strict";
/**
 * LM-585 — the P&L contract on the wire.
 *
 * WarningProto.position_warning, with each P&L ErrorCode, and
 * PositionProto.price_used round-trip equal (metrics 2 and 3). Unset reads
 * back unset; an all-zero position_warning and a partial price_used still read
 * back as set. Measures and codes are named, never numbered.
 */
Object.defineProperty(exports, "__esModule", { value: true });
const measure_pb_1 = require("./measure_pb");
const position_pb_1 = require("./position_pb");
const price_source_pb_1 = require("../price/price_source_pb");
const local_date_pb_1 = require("../util/local_date_pb");
const error_pb_1 = require("../../requests/util/errors/error_pb");
const decimal_1 = require("../../../wrappers/models/utils/decimal");
const CODES = ['STALE_PRICE', 'NO_PRICE', 'ZERO_COST', 'UNSUPPORTED_IN_VIEW', 'TIPS_NO_CPI'];
function decimal(value) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value));
}
function date(year, month, day) {
    return new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day);
}
function code(name) {
    const value = error_pb_1.ErrorCode[name];
    expect([name, typeof value]).toEqual([name, 'number']);
    return value;
}
function warning(codeName, positionIndex, measure) {
    return new error_pb_1.WarningProto()
        .setCode(code(codeName))
        .setPositionWarning(new error_pb_1.PositionWarningProto().setPositionIndex(positionIndex).setMeasure(measure));
}
function roundtripWarning(message) {
    const back = error_pb_1.WarningProto.deserializeBinary(message.serializeBinary());
    expect(back.toObject()).toEqual(message.toObject());
    expect(back.serializeBinary()).toEqual(message.serializeBinary());
    return back;
}
function roundtripPosition(message) {
    const back = position_pb_1.PositionProto.deserializeBinary(message.serializeBinary());
    expect(back.toObject()).toEqual(message.toObject());
    expect(back.serializeBinary()).toEqual(message.serializeBinary());
    return back;
}
describe('WarningProto.position_warning (LM-585)', () => {
    test.each(CODES)('round-trips equal with %s', (name) => {
        const back = roundtripWarning(warning(name, 2, measure_pb_1.MeasureProto.PROFIT_LOSS));
        expect(back.getCode()).toBe(code(name));
        expect(back.hasPositionWarning()).toBe(true);
        expect(back.getPositionWarning().getPositionIndex()).toBe(2);
        expect(back.getPositionWarning().getMeasure()).toBe(measure_pb_1.MeasureProto.PROFIT_LOSS);
    });
    test('REALIZED_PROFIT_LOSS in the TAX_LOT view round-trips', () => {
        const back = roundtripWarning(warning('UNSUPPORTED_IN_VIEW', 1, measure_pb_1.MeasureProto.REALIZED_PROFIT_LOSS));
        expect(back.getPositionWarning().getMeasure()).toBe(measure_pb_1.MeasureProto.REALIZED_PROFIT_LOSS);
    });
    test('an all-zero position_warning still reads as set', () => {
        // R3: proto3 writes no zero inner fields; only presence ties it to position 0.
        const back = roundtripWarning(warning('NO_PRICE', 0, measure_pb_1.MeasureProto.UNKNOWN_MEASURE));
        expect(back.hasPositionWarning()).toBe(true);
        expect(back.getPositionWarning().getPositionIndex()).toBe(0);
        expect(back.getPositionWarning().getMeasure()).toBe(measure_pb_1.MeasureProto.UNKNOWN_MEASURE);
    });
    test('a warning with only a code has no position_warning', () => {
        // R4: an old-shape warning is not given a subject.
        const back = roundtripWarning(new error_pb_1.WarningProto().setCode(error_pb_1.ErrorCode.STALE_PRICE));
        expect(back.getCode()).toBe(error_pb_1.ErrorCode.STALE_PRICE);
        expect(back.hasPositionWarning()).toBe(false);
    });
});
describe('PositionProto.price_used (LM-585)', () => {
    test('round-trips equal with its price, business date and source', () => {
        const position = new position_pb_1.PositionProto().setPriceUsed(new position_pb_1.PriceUsedProto()
            .setPrice(decimal('81.375'))
            .setBusinessDate(date(2026, 12, 18))
            .setSource(price_source_pb_1.PriceSourceProto.EVALUATED));
        const back = roundtripPosition(position);
        expect(back.hasPriceUsed()).toBe(true);
        const used = back.getPriceUsed();
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(used.getPrice()))).toBe('81.375');
        expect(used.getBusinessDate().toObject()).toEqual({ year: 2026, month: 12, day: 18 });
        expect(used.getSource()).toBe(price_source_pb_1.PriceSourceProto.EVALUATED);
    });
    test('unset reads back unset', () => {
        const back = roundtripPosition(new position_pb_1.PositionProto().setPositionType(position_pb_1.PositionTypeProto.TRANSACTION));
        expect(back.hasPriceUsed()).toBe(false);
    });
    test('with only a business date it round-trips and reads as set', () => {
        // R5: partial content, and source at its zero value.
        const back = roundtripPosition(new position_pb_1.PositionProto().setPriceUsed(new position_pb_1.PriceUsedProto().setBusinessDate(date(2026, 12, 17))));
        expect(back.hasPriceUsed()).toBe(true);
        expect(back.getPriceUsed().hasPrice()).toBe(false);
        expect(back.getPriceUsed().getSource()).toBe(price_source_pb_1.PriceSourceProto.UNKNOWN_PRICE_SOURCE);
    });
    test('an empty price_used still reads as set', () => {
        const back = roundtripPosition(new position_pb_1.PositionProto().setPriceUsed(new position_pb_1.PriceUsedProto()));
        expect(back.hasPriceUsed()).toBe(true);
    });
});
//# sourceMappingURL=lm585_pnl_contract.test.js.map