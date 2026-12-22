// LM-659: a filter keeps several conditions on one field (a date range), in
// insertion order, through a serialize/deserialize round trip. Parity with Java
// PositionFilterTest, Python test_position_filter.py and Rust
// position_filter_range_test.rs. The JS wrapper does not evaluate filters.
import { PositionFilter } from './positionfilter';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { FieldMapEntry, PositionFilterOperator } from '../../../fintekkers/models/position/position_util_pb';
import { PositionFilterProto } from '../../../fintekkers/models/position/position_filter_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';

const GE = PositionFilterOperator.MORE_THAN_OR_EQUALS;
const LE = PositionFilterOperator.LESS_THAN_OR_EQUALS;

function decemberRange(): PositionFilter {
    return new PositionFilter()
        .addFilter(FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1))
        .addFilter(FieldProto.TRADE_DATE, LE, new Date(2026, 11, 31));
}

function wire(filter: PositionFilter): PositionFilter {
    return PositionFilter.fromProto(PositionFilterProto.deserializeBinary(filter.toProto().serializeBinary()));
}

function ymd(entry: FieldMapEntry): [number, number, number] {
    const date = LocalDateProto.deserializeBinary(entry.getFieldValuePacked()!.getValue_asU8());
    return [date.getYear(), date.getMonth(), date.getDay()];
}

function fieldsAndOperators(entries: FieldMapEntry[]): Array<[FieldProto, PositionFilterOperator]> {
    return entries.map(entry => [entry.getField(), entry.getOperator()]);
}

test('a two-bound TRADE_DATE range round-trips as two entries, in order', () => {
    const proto = decemberRange().toProto();
    expect(fieldsAndOperators(proto.getFiltersList())).toEqual([[FieldProto.TRADE_DATE, GE], [FieldProto.TRADE_DATE, LE]]);

    const filter = wire(decemberRange());
    const entries = filter.getFilters(FieldProto.TRADE_DATE);
    expect(fieldsAndOperators(entries)).toEqual([[FieldProto.TRADE_DATE, GE], [FieldProto.TRADE_DATE, LE]]);
    expect(entries.map(ymd)).toEqual([[2026, 12, 1], [2026, 12, 31]]);
    expect(filter.getFilters()).toHaveLength(2);
    expect(filter.getFilters(FieldProto.ASSET_CLASS)).toEqual([]);
});

test('interleaved fields keep their order after the round trip', () => {
    const filter = new PositionFilter()
        .addFilter(FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1))
        .addEqualsStringFilter(FieldProto.ASSET_CLASS, 'EQUITY')
        .addFilter(FieldProto.TRADE_DATE, LE, new Date(2026, 11, 31));

    const entries = wire(filter).getFilters();
    expect(fieldsAndOperators(entries)).toEqual([
        [FieldProto.TRADE_DATE, GE],
        [FieldProto.ASSET_CLASS, PositionFilterOperator.EQUALS],
        [FieldProto.TRADE_DATE, LE],
    ]);
    expect(entries[1].getStringValue()).toBe('EQUITY');
    expect(wire(filter).getFilters(FieldProto.TRADE_DATE).map(ymd)).toEqual([[2026, 12, 1], [2026, 12, 31]]);
});

test('the same condition added twice is kept twice', () => {
    const filter = new PositionFilter()
        .addFilter(FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1))
        .addFilter(FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1));

    const entries = wire(filter).getFilters(FieldProto.TRADE_DATE);
    expect(fieldsAndOperators(entries)).toEqual([[FieldProto.TRADE_DATE, GE], [FieldProto.TRADE_DATE, GE]]);
    expect(entries.map(ymd)).toEqual([[2026, 12, 1], [2026, 12, 1]]);
});
