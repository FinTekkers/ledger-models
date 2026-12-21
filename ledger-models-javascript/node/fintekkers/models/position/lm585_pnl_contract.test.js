"use strict";
/**
 * LM-585 — the P&L contract on the wire.
 *
 * P&L warnings on PositionProto.warnings round-trip equal (metric 2). Since
 * the 21 Dec owner ruling (LS-131) each warning is a WarningProto in the
 * warnings of the position it is about, with measure set to the measure it is
 * about, or unset when it is about the whole position. Measures and codes are
 * named, never numbered.
 * (WarningProto.position_warning and PositionProto.price_used were removed on
 * 21 Dec, fields 3 and 23 reserved.)
 */
Object.defineProperty(exports, "__esModule", { value: true });
const measure_pb_1 = require("./measure_pb");
const position_pb_1 = require("./position_pb");
const error_pb_1 = require("../../requests/util/errors/error_pb");
const CODES = ['STALE_PRICE', 'NO_PRICE', 'ZERO_COST', 'UNSUPPORTED_IN_VIEW', 'TIPS_NO_CPI', 'FRN_NO_FIXING'];
function code(name) {
    const value = error_pb_1.ErrorCode[name];
    expect([name, typeof value]).toEqual([name, 'number']);
    return value;
}
function warning(codeName, measure) {
    const w = new error_pb_1.WarningProto().setCode(code(codeName));
    return measure === undefined ? w : w.setMeasure(measure);
}
function roundtrip(message) {
    const back = position_pb_1.PositionProto.deserializeBinary(message.serializeBinary());
    expect(back.toObject()).toEqual(message.toObject());
    expect(back.serializeBinary()).toEqual(message.serializeBinary());
    return back;
}
describe('PositionProto.warnings (LM-585)', () => {
    test.each(CODES)('round-trips equal with %s', (name) => {
        const back = roundtrip(new position_pb_1.PositionProto().setWarningsList([warning(name, measure_pb_1.MeasureProto.PROFIT_LOSS)]));
        expect(back.getWarningsList()).toHaveLength(1);
        expect(back.getWarningsList()[0].getCode()).toBe(code(name));
        expect(back.getWarningsList()[0].getMeasure()).toBe(measure_pb_1.MeasureProto.PROFIT_LOSS);
    });
    test('a warning with a measure and one without round-trip', () => {
        const back = roundtrip(new position_pb_1.PositionProto().setWarningsList([
            warning('UNSUPPORTED_IN_VIEW', measure_pb_1.MeasureProto.REALIZED_PROFIT_LOSS),
            warning('NO_PRICE'),
        ]));
        const [withMeasure, withoutMeasure] = back.getWarningsList();
        expect(withMeasure.getCode()).toBe(error_pb_1.ErrorCode.UNSUPPORTED_IN_VIEW);
        expect(withMeasure.getMeasure()).toBe(measure_pb_1.MeasureProto.REALIZED_PROFIT_LOSS);
        // Unset: about the whole position.
        expect(withoutMeasure.getCode()).toBe(error_pb_1.ErrorCode.NO_PRICE);
        expect(withoutMeasure.getMeasure()).toBe(measure_pb_1.MeasureProto.UNKNOWN_MEASURE);
    });
    test('no warnings reads back empty', () => {
        expect(roundtrip(new position_pb_1.PositionProto()).getWarningsList()).toEqual([]);
    });
});
//# sourceMappingURL=lm585_pnl_contract.test.js.map