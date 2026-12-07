"use strict";
/**
 * LM-551 — the call yields contract.
 *
 * The golden cb7 response (four redemption candidates, maturity last) keeps
 * call_yields (70), every entry's redemption_date, price, call_type and
 * redemption_yield in order, and yield_to_worst_date (71) through a
 * round-trip. A CALLABLE_WITHOUT_SCHEDULE response round-trips with no
 * call_yields and no worst date. ledger-models computes no yield: the values
 * are the approved golden cases, as VS-199 writes them.
 */
Object.defineProperty(exports, "__esModule", { value: true });
const valuation_response_pb_1 = require("./valuation_response_pb");
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const position_util_pb_1 = require("../../../fintekkers/models/position/position_util_pb");
const call_schedule_pb_1 = require("../../../fintekkers/models/security/bond/call_schedule_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const error_pb_1 = require("../util/errors/error_pb");
const message_pb_1 = require("../util/errors/message_pb");
const summary_pb_1 = require("../util/errors/summary_pb");
const decimal_1 = require("../../../wrappers/models/utils/decimal");
function decimal(value) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value));
}
function text(value) {
    expect(value).toBeDefined();
    return (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(value));
}
function date(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day);
}
function iso(d) {
    expect(d).toBeDefined();
    const pad = (n, width) => String(n).padStart(width, '0');
    return `${pad(d.getYear(), 4)}-${pad(d.getMonth(), 2)}-${pad(d.getDay(), 2)}`;
}
// Golden cb7: yields 6.257405%, 5.694154%, 5.53459%, 5.722651% as 0-1 decimals.
const CB7 = [
    ['2027-12-15', '103.5', call_schedule_pb_1.CallTypeProto.ONE_TIME, '0.06257405'],
    ['2028-12-15', '101.75', call_schedule_pb_1.CallTypeProto.ONE_TIME, '0.05694154'],
    ['2029-12-15', '100', call_schedule_pb_1.CallTypeProto.ONE_TIME, '0.0553459'],
    ['2030-06-15', '100', call_schedule_pb_1.CallTypeProto.UNKNOWN_CALL_TYPE, '0.05722651'],
];
function cb7Response() {
    const response = new valuation_response_pb_1.ValuationResponseProto();
    response.addMeasureResults(new position_util_pb_1.MeasureMapEntry()
        .setMeasure(measure_pb_1.MeasureProto.YIELD_TO_WORST).setMeasureDecimalValue(decimal('0.0553459')));
    response.addMeasureResults(new position_util_pb_1.MeasureMapEntry()
        .setMeasure(measure_pb_1.MeasureProto.YIELD_TO_NEXT_CALL).setMeasureDecimalValue(decimal('0.06257405')));
    for (const [d, price, type, yld] of CB7) {
        response.addCallYields(new valuation_response_pb_1.CallYieldProto()
            .setRedemptionDate(date(d))
            .setPrice(decimal(price))
            .setCallType(type)
            .setRedemptionYield(decimal(yld)));
    }
    response.setYieldToWorstDate(date('2029-12-15'));
    const summary = new summary_pb_1.SummaryProto();
    summary.addWarnings(new error_pb_1.WarningProto().setCode(error_pb_1.ErrorCode.NO_CALL_AFTER_SETTLEMENT));
    response.setSummary(summary);
    return response;
}
function roundTrip(response) {
    return valuation_response_pb_1.ValuationResponseProto.deserializeBinary(response.serializeBinary());
}
describe('LM-551 call yields', () => {
    test('measure and error code numbers', () => {
        expect(measure_pb_1.MeasureProto.YIELD_TO_WORST).toBe(33);
        expect(measure_pb_1.MeasureProto.YIELD_TO_NEXT_CALL).toBe(34);
        expect(measure_pb_1.MeasureProto.TAX_PROFIT_LOSS).toBe(32);
        expect(error_pb_1.ErrorCode.CALLABLE_WITHOUT_SCHEDULE).toBe(2);
        expect(error_pb_1.ErrorCode.NO_CALL_AFTER_SETTLEMENT).toBe(3);
    });
    test('field numbers 1-4 and 70/71 on the wire', () => {
        // Each length-delimited tag is (number << 3) | 2; call_type is a varint.
        expect(new valuation_response_pb_1.CallYieldProto().setRedemptionDate(date('2027-12-15')).serializeBinary()[0]).toBe((1 << 3) | 2);
        expect(new valuation_response_pb_1.CallYieldProto().setPrice(decimal('100')).serializeBinary()[0]).toBe((2 << 3) | 2);
        expect(Array.from(new valuation_response_pb_1.CallYieldProto().setCallType(call_schedule_pb_1.CallTypeProto.ONE_TIME).serializeBinary())).toEqual([3 << 3, 1]);
        expect(new valuation_response_pb_1.CallYieldProto().setRedemptionYield(decimal('0.05')).serializeBinary()[0]).toBe((4 << 3) | 2);
        const yields = new valuation_response_pb_1.ValuationResponseProto();
        yields.addCallYields(new valuation_response_pb_1.CallYieldProto());
        expect(Array.from(yields.serializeBinary())).toEqual([0xb2, 0x04, 0x00]);
        const worst = new valuation_response_pb_1.ValuationResponseProto().setYieldToWorstDate(new local_date_pb_1.LocalDateProto());
        expect(Array.from(worst.serializeBinary())).toEqual([0xba, 0x04, 0x00]);
    });
    test('cb7 call_yields round-trip in order with maturity last', () => {
        const response = cb7Response();
        const decoded = roundTrip(response);
        expect(decoded.toObject()).toEqual(response.toObject());
        const entries = decoded.getCallYieldsList();
        expect(entries.length).toBe(CB7.length);
        entries.forEach((entry, i) => {
            const [d, price, type, yld] = CB7[i];
            expect([i, iso(entry.getRedemptionDate())]).toEqual([i, d]);
            expect([i, text(entry.getPrice())]).toEqual([i, price]);
            expect([i, entry.getCallType()]).toEqual([i, type]);
            expect([i, text(entry.getRedemptionYield())]).toEqual([i, yld]);
        });
        const last = entries[entries.length - 1];
        expect(iso(last.getRedemptionDate())).toBe('2030-06-15');
        expect(last.getCallType()).toBe(call_schedule_pb_1.CallTypeProto.UNKNOWN_CALL_TYPE);
        expect(decoded.hasYieldToWorstDate()).toBe(true);
        expect(iso(decoded.getYieldToWorstDate())).toBe('2029-12-15');
        expect(decoded.getSummary().getWarningsList()[0].getCode()).toBe(error_pb_1.ErrorCode.NO_CALL_AFTER_SETTLEMENT);
    });
    test('a CALLABLE_WITHOUT_SCHEDULE response round-trips with no call yields', () => {
        const summary = new summary_pb_1.SummaryProto();
        summary.addErrors(new error_pb_1.ErrorProto()
            .setCode(error_pb_1.ErrorCode.CALLABLE_WITHOUT_SCHEDULE)
            .setDetail(new message_pb_1.Message().setMessageForDeveloper('callable bond has no usable call schedule')));
        const response = new valuation_response_pb_1.ValuationResponseProto().setSummary(summary);
        const decoded = roundTrip(response);
        const errors = decoded.getSummary().getErrorsList();
        expect(errors.map((e) => e.getCode())).toEqual([error_pb_1.ErrorCode.CALLABLE_WITHOUT_SCHEDULE]);
        expect(decoded.getCallYieldsList()).toEqual([]);
        expect(decoded.getMeasureResultsList()).toEqual([]);
        expect(decoded.hasYieldToWorstDate()).toBe(false);
    });
});
//# sourceMappingURL=call_yields.test.js.map