"use strict";
/**
 * LM-585 — the P&L contract on the wire.
 *
 * WarningProto.position_warning, with each P&L ErrorCode, round-trips equal
 * (metric 2). Unset reads back unset; an all-zero position_warning still reads
 * back as set. Measures and codes are named, never numbered.
 * (PositionProto.price_used was removed on 21 Dec, field 23 reserved.)
 */
Object.defineProperty(exports, "__esModule", { value: true });
const measure_pb_1 = require("./measure_pb");
const error_pb_1 = require("../../requests/util/errors/error_pb");
const CODES = ['STALE_PRICE', 'NO_PRICE', 'ZERO_COST', 'UNSUPPORTED_IN_VIEW', 'TIPS_NO_CPI'];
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
//# sourceMappingURL=lm585_pnl_contract.test.js.map