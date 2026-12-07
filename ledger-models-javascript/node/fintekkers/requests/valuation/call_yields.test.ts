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

import { CallYieldProto, ValuationResponseProto } from './valuation_response_pb';
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { MeasureMapEntry } from '../../../fintekkers/models/position/position_util_pb';
import { CallTypeProto } from '../../../fintekkers/models/security/bond/call_schedule_pb';
import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { ErrorCode, ErrorProto, WarningProto } from '../util/errors/error_pb';
import { Message } from '../util/errors/message_pb';
import { SummaryProto } from '../util/errors/summary_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../../../wrappers/models/utils/decimal';

function decimal(value: string): DecimalValueProto {
    return encodeDecimal(parseDecimalString(value));
}

function text(value: DecimalValueProto | undefined): string {
    expect(value).toBeDefined();
    return toCanonicalString(decodeDecimal(value!));
}

function date(iso: string): LocalDateProto {
    const [year, month, day] = iso.split('-').map(Number);
    return new LocalDateProto().setYear(year).setMonth(month).setDay(day);
}

function iso(d: LocalDateProto | undefined): string {
    expect(d).toBeDefined();
    const pad = (n: number, width: number) => String(n).padStart(width, '0');
    return `${pad(d!.getYear(), 4)}-${pad(d!.getMonth(), 2)}-${pad(d!.getDay(), 2)}`;
}

// Golden cb7: yields 6.257405%, 5.694154%, 5.53459%, 5.722651% as 0-1 decimals.
const CB7: Array<[string, string, CallTypeProto, string]> = [
    ['2027-12-15', '103.5', CallTypeProto.ONE_TIME, '0.06257405'],
    ['2028-12-15', '101.75', CallTypeProto.ONE_TIME, '0.05694154'],
    ['2029-12-15', '100', CallTypeProto.ONE_TIME, '0.0553459'],
    ['2030-06-15', '100', CallTypeProto.UNKNOWN_CALL_TYPE, '0.05722651'],
];

function cb7Response(): ValuationResponseProto {
    const response = new ValuationResponseProto();
    response.addMeasureResults(new MeasureMapEntry()
        .setMeasure(MeasureProto.YIELD_TO_WORST).setMeasureDecimalValue(decimal('0.0553459')));
    response.addMeasureResults(new MeasureMapEntry()
        .setMeasure(MeasureProto.YIELD_TO_NEXT_CALL).setMeasureDecimalValue(decimal('0.06257405')));
    for (const [d, price, type, yld] of CB7) {
        response.addCallYields(new CallYieldProto()
            .setRedemptionDate(date(d))
            .setPrice(decimal(price))
            .setCallType(type)
            .setRedemptionYield(decimal(yld)));
    }
    response.setYieldToWorstDate(date('2029-12-15'));
    const summary = new SummaryProto();
    summary.addWarnings(new WarningProto().setCode(ErrorCode.NO_CALL_AFTER_SETTLEMENT));
    response.setSummary(summary);
    return response;
}

function roundTrip(response: ValuationResponseProto): ValuationResponseProto {
    return ValuationResponseProto.deserializeBinary(response.serializeBinary());
}

describe('LM-551 call yields', () => {
    test('measure and error code numbers', () => {
        expect(MeasureProto.YIELD_TO_WORST).toBe(33);
        expect(MeasureProto.YIELD_TO_NEXT_CALL).toBe(34);
        expect(MeasureProto.TAX_PROFIT_LOSS).toBe(32);
        expect(ErrorCode.CALLABLE_WITHOUT_SCHEDULE).toBe(2);
        expect(ErrorCode.NO_CALL_AFTER_SETTLEMENT).toBe(3);
    });

    test('field numbers 1-4 and 70/71 on the wire', () => {
        // Each length-delimited tag is (number << 3) | 2; call_type is a varint.
        expect(new CallYieldProto().setRedemptionDate(date('2027-12-15')).serializeBinary()[0]).toBe((1 << 3) | 2);
        expect(new CallYieldProto().setPrice(decimal('100')).serializeBinary()[0]).toBe((2 << 3) | 2);
        expect(Array.from(new CallYieldProto().setCallType(CallTypeProto.ONE_TIME).serializeBinary())).toEqual([3 << 3, 1]);
        expect(new CallYieldProto().setRedemptionYield(decimal('0.05')).serializeBinary()[0]).toBe((4 << 3) | 2);
        const yields = new ValuationResponseProto();
        yields.addCallYields(new CallYieldProto());
        expect(Array.from(yields.serializeBinary())).toEqual([0xb2, 0x04, 0x00]);
        const worst = new ValuationResponseProto().setYieldToWorstDate(new LocalDateProto());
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
        expect(last.getCallType()).toBe(CallTypeProto.UNKNOWN_CALL_TYPE);

        expect(decoded.hasYieldToWorstDate()).toBe(true);
        expect(iso(decoded.getYieldToWorstDate())).toBe('2029-12-15');
        expect(decoded.getSummary()!.getWarningsList()[0].getCode()).toBe(ErrorCode.NO_CALL_AFTER_SETTLEMENT);
    });

    test('a CALLABLE_WITHOUT_SCHEDULE response round-trips with no call yields', () => {
        const summary = new SummaryProto();
        summary.addErrors(new ErrorProto()
            .setCode(ErrorCode.CALLABLE_WITHOUT_SCHEDULE)
            .setDetail(new Message().setMessageForDeveloper('callable bond has no usable call schedule')));
        const response = new ValuationResponseProto().setSummary(summary);
        const decoded = roundTrip(response);
        const errors = decoded.getSummary()!.getErrorsList();
        expect(errors.map((e) => e.getCode())).toEqual([ErrorCode.CALLABLE_WITHOUT_SCHEDULE]);
        expect(decoded.getCallYieldsList()).toEqual([]);
        expect(decoded.getMeasureResultsList()).toEqual([]);
        expect(decoded.hasYieldToWorstDate()).toBe(false);
    });
});
