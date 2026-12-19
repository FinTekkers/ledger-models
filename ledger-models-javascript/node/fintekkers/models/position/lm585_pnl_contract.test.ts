/**
 * LM-585 — the P&L contract on the wire.
 *
 * WarningProto.position_warning, with each P&L ErrorCode, and
 * PositionProto.price_used round-trip equal (metrics 2 and 3). Unset reads
 * back unset; an all-zero position_warning and a partial price_used still read
 * back as set. Measures and codes are named, never numbered.
 */

import { MeasureProto } from './measure_pb';
import { PositionProto, PositionTypeProto, PriceUsedProto } from './position_pb';
import { PriceSourceProto } from '../price/price_source_pb';
import { DecimalValueProto } from '../util/decimal_value_pb';
import { LocalDateProto } from '../util/local_date_pb';
import { ErrorCode, PositionWarningProto, WarningProto } from '../../requests/util/errors/error_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../../../wrappers/models/utils/decimal';

const CODES = ['STALE_PRICE', 'NO_PRICE', 'ZERO_COST', 'UNSUPPORTED_IN_VIEW', 'TIPS_NO_CPI'] as const;

function decimal(value: string): DecimalValueProto {
    return encodeDecimal(parseDecimalString(value));
}

function date(year: number, month: number, day: number): LocalDateProto {
    return new LocalDateProto().setYear(year).setMonth(month).setDay(day);
}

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

function roundtripPosition(message: PositionProto): PositionProto {
    const back = PositionProto.deserializeBinary(message.serializeBinary());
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

describe('PositionProto.price_used (LM-585)', () => {
    test('round-trips equal with its price, business date and source', () => {
        const position = new PositionProto().setPriceUsed(new PriceUsedProto()
            .setPrice(decimal('81.375'))
            .setBusinessDate(date(2026, 12, 18))
            .setSource(PriceSourceProto.EVALUATED));
        const back = roundtripPosition(position);
        expect(back.hasPriceUsed()).toBe(true);
        const used = back.getPriceUsed()!;
        expect(toCanonicalString(decodeDecimal(used.getPrice()!))).toBe('81.375');
        expect(used.getBusinessDate()!.toObject()).toEqual({ year: 2026, month: 12, day: 18 });
        expect(used.getSource()).toBe(PriceSourceProto.EVALUATED);
    });

    test('unset reads back unset', () => {
        const back = roundtripPosition(new PositionProto().setPositionType(PositionTypeProto.TRANSACTION));
        expect(back.hasPriceUsed()).toBe(false);
    });

    test('with only a business date it round-trips and reads as set', () => {
        // R5: partial content, and source at its zero value.
        const back = roundtripPosition(new PositionProto().setPriceUsed(
            new PriceUsedProto().setBusinessDate(date(2026, 12, 17))));
        expect(back.hasPriceUsed()).toBe(true);
        expect(back.getPriceUsed()!.hasPrice()).toBe(false);
        expect(back.getPriceUsed()!.getSource()).toBe(PriceSourceProto.UNKNOWN_PRICE_SOURCE);
    });

    test('an empty price_used still reads as set', () => {
        const back = roundtripPosition(new PositionProto().setPriceUsed(new PriceUsedProto()));
        expect(back.hasPriceUsed()).toBe(true);
    });
});
