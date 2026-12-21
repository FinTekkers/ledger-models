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

import { MeasureProto } from './measure_pb';
import { PositionProto } from './position_pb';
import { ErrorCode, WarningProto } from '../../requests/util/errors/error_pb';

const CODES = ['STALE_PRICE', 'NO_PRICE', 'ZERO_COST', 'UNSUPPORTED_IN_VIEW', 'TIPS_NO_CPI', 'FRN_NO_FIXING'] as const;

function code(name: string): ErrorCode {
    const value = (ErrorCode as unknown as Record<string, ErrorCode>)[name];
    expect([name, typeof value]).toEqual([name, 'number']);
    return value;
}

function warning(codeName: string, measure?: MeasureProto): WarningProto {
    const w = new WarningProto().setCode(code(codeName));
    return measure === undefined ? w : w.setMeasure(measure);
}

function roundtrip(message: PositionProto): PositionProto {
    const back = PositionProto.deserializeBinary(message.serializeBinary());
    expect(back.toObject()).toEqual(message.toObject());
    expect(back.serializeBinary()).toEqual(message.serializeBinary());
    return back;
}

describe('PositionProto.warnings (LM-585)', () => {
    test.each(CODES)('round-trips equal with %s', (name) => {
        const back = roundtrip(new PositionProto().setWarningsList([warning(name, MeasureProto.PROFIT_LOSS)]));
        expect(back.getWarningsList()).toHaveLength(1);
        expect(back.getWarningsList()[0].getCode()).toBe(code(name));
        expect(back.getWarningsList()[0].getMeasure()).toBe(MeasureProto.PROFIT_LOSS);
    });

    test('a warning with a measure and one without round-trip', () => {
        const back = roundtrip(new PositionProto().setWarningsList([
            warning('UNSUPPORTED_IN_VIEW', MeasureProto.REALIZED_PROFIT_LOSS),
            warning('NO_PRICE'),
        ]));
        const [withMeasure, withoutMeasure] = back.getWarningsList();
        expect(withMeasure.getCode()).toBe(ErrorCode.UNSUPPORTED_IN_VIEW);
        expect(withMeasure.getMeasure()).toBe(MeasureProto.REALIZED_PROFIT_LOSS);
        // Unset: about the whole position.
        expect(withoutMeasure.getCode()).toBe(ErrorCode.NO_PRICE);
        expect(withoutMeasure.getMeasure()).toBe(MeasureProto.UNKNOWN_MEASURE);
    });

    test('no warnings reads back empty', () => {
        expect(roundtrip(new PositionProto()).getWarningsList()).toEqual([]);
    });
});
