"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// LM-659: a filter keeps several conditions on one field (a date range), in
// insertion order, through a serialize/deserialize round trip. Parity with Java
// PositionFilterTest, Python test_position_filter.py and Rust
// position_filter_range_test.rs. The JS wrapper does not evaluate filters.
const positionfilter_1 = require("./positionfilter");
const field_pb_1 = require("../../../fintekkers/models/position/field_pb");
const position_util_pb_1 = require("../../../fintekkers/models/position/position_util_pb");
const position_filter_pb_1 = require("../../../fintekkers/models/position/position_filter_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const GE = position_util_pb_1.PositionFilterOperator.MORE_THAN_OR_EQUALS;
const LE = position_util_pb_1.PositionFilterOperator.LESS_THAN_OR_EQUALS;
function decemberRange() {
    return new positionfilter_1.PositionFilter()
        .addFilter(field_pb_1.FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1))
        .addFilter(field_pb_1.FieldProto.TRADE_DATE, LE, new Date(2026, 11, 31));
}
function wire(filter) {
    return positionfilter_1.PositionFilter.fromProto(position_filter_pb_1.PositionFilterProto.deserializeBinary(filter.toProto().serializeBinary()));
}
function ymd(entry) {
    const date = local_date_pb_1.LocalDateProto.deserializeBinary(entry.getFieldValuePacked().getValue_asU8());
    return [date.getYear(), date.getMonth(), date.getDay()];
}
function fieldsAndOperators(entries) {
    return entries.map(entry => [entry.getField(), entry.getOperator()]);
}
test('a two-bound TRADE_DATE range round-trips as two entries, in order', () => {
    const proto = decemberRange().toProto();
    expect(fieldsAndOperators(proto.getFiltersList())).toEqual([[field_pb_1.FieldProto.TRADE_DATE, GE], [field_pb_1.FieldProto.TRADE_DATE, LE]]);
    const filter = wire(decemberRange());
    const entries = filter.getFilters(field_pb_1.FieldProto.TRADE_DATE);
    expect(fieldsAndOperators(entries)).toEqual([[field_pb_1.FieldProto.TRADE_DATE, GE], [field_pb_1.FieldProto.TRADE_DATE, LE]]);
    expect(entries.map(ymd)).toEqual([[2026, 12, 1], [2026, 12, 31]]);
    expect(filter.getFilters()).toHaveLength(2);
    expect(filter.getFilters(field_pb_1.FieldProto.ASSET_CLASS)).toEqual([]);
});
test('interleaved fields keep their order after the round trip', () => {
    const filter = new positionfilter_1.PositionFilter()
        .addFilter(field_pb_1.FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1))
        .addEqualsStringFilter(field_pb_1.FieldProto.ASSET_CLASS, 'EQUITY')
        .addFilter(field_pb_1.FieldProto.TRADE_DATE, LE, new Date(2026, 11, 31));
    const entries = wire(filter).getFilters();
    expect(fieldsAndOperators(entries)).toEqual([
        [field_pb_1.FieldProto.TRADE_DATE, GE],
        [field_pb_1.FieldProto.ASSET_CLASS, position_util_pb_1.PositionFilterOperator.EQUALS],
        [field_pb_1.FieldProto.TRADE_DATE, LE],
    ]);
    expect(entries[1].getStringValue()).toBe('EQUITY');
    expect(wire(filter).getFilters(field_pb_1.FieldProto.TRADE_DATE).map(ymd)).toEqual([[2026, 12, 1], [2026, 12, 31]]);
});
test('the same condition added twice is kept twice', () => {
    const filter = new positionfilter_1.PositionFilter()
        .addFilter(field_pb_1.FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1))
        .addFilter(field_pb_1.FieldProto.TRADE_DATE, GE, new Date(2026, 11, 1));
    const entries = wire(filter).getFilters(field_pb_1.FieldProto.TRADE_DATE);
    expect(fieldsAndOperators(entries)).toEqual([[field_pb_1.FieldProto.TRADE_DATE, GE], [field_pb_1.FieldProto.TRADE_DATE, GE]]);
    expect(entries.map(ymd)).toEqual([[2026, 12, 1], [2026, 12, 1]]);
});
//# sourceMappingURL=positionfilter.lm659.test.js.map