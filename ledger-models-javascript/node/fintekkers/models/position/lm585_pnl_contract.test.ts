/**
 * LM-585 — the P&L contract on the wire.
 *
 * WarningProto.position_warning, with each P&L ErrorCode, round-trips equal
 * (metric 2). Unset reads back unset; an all-zero position_warning still reads
 * back as set. Measures and codes are named, never numbered.
 * (PositionProto.price_used was removed on 21 Dec, field 23 reserved.)
 */

import { MeasureProto } from './measure_pb';
import { ErrorCode, PositionWarningProto, WarningProto } from '../../requests/util/errors/error_pb';

const CODES = ['STALE_PRICE', 'NO_PRICE', 'ZERO_COST', 'UNSUPPORTED_IN_VIEW', 'TIPS_NO_CPI'] as const;

function code(name: string): ErrorCode {
    const value = (ErrorCode as unknown as Record<string, ErrorCode>)[name];
    expect([name, typeof value]).toEqual([name, 'number']);
    return value;
}

function warning(codeName: string, positionIndex: number, measure: MeasureProto): WarningProto {
    return new WarningProto()
        .setCode(code(codeName))
        .setPositionWarning(new PositionWarningProto().setPositionIndex(positionIndex).setMeasure(measure));
}

function roundtripWarning(message: WarningProto): WarningProto {
    const back = WarningProto.deserializeBinary(message.serializeBinary());
    expect(back.toObject()).toEqual(message.toObject());
    expect(back.serializeBinary()).toEqual(message.serializeBinary());
    return back;
}

describe('WarningProto.position_warning (LM-585)', () => {
    test.each(CODES)('round-trips equal with %s', (name) => {
        const back = roundtripWarning(warning(name, 2, MeasureProto.PROFIT_LOSS));
        expect(back.getCode()).toBe(code(name));
        expect(back.hasPositionWarning()).toBe(true);
        expect(back.getPositionWarning()!.getPositionIndex()).toBe(2);
        expect(back.getPositionWarning()!.getMeasure()).toBe(MeasureProto.PROFIT_LOSS);
    });

    test('REALIZED_PROFIT_LOSS in the TAX_LOT view round-trips', () => {
        const back = roundtripWarning(warning('UNSUPPORTED_IN_VIEW', 1, MeasureProto.REALIZED_PROFIT_LOSS));
        expect(back.getPositionWarning()!.getMeasure()).toBe(MeasureProto.REALIZED_PROFIT_LOSS);
    });

    test('an all-zero position_warning still reads as set', () => {
        // R3: proto3 writes no zero inner fields; only presence ties it to position 0.
        const back = roundtripWarning(warning('NO_PRICE', 0, MeasureProto.UNKNOWN_MEASURE));
        expect(back.hasPositionWarning()).toBe(true);
        expect(back.getPositionWarning()!.getPositionIndex()).toBe(0);
        expect(back.getPositionWarning()!.getMeasure()).toBe(MeasureProto.UNKNOWN_MEASURE);
    });

    test('a warning with only a code has no position_warning', () => {
        // R4: an old-shape warning is not given a subject.
        const back = roundtripWarning(new WarningProto().setCode(ErrorCode.STALE_PRICE));
        expect(back.getCode()).toBe(ErrorCode.STALE_PRICE);
        expect(back.hasPositionWarning()).toBe(false);
    });
});
