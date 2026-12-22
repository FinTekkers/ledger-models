"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// LM-654: FieldProto.TRADE_NAME is 34 (STRATEGY keeps 11), and addFilter
// accepts only EQUALS and NOT_EQUALS on STRATEGY and TRADE_NAME, as Java does.
// Parity with Java PositionFilterTest, Python test_position_filter.py and Rust
// lm654_trade_name_field_test.rs.
const positionfilter_1 = require("./positionfilter");
const field_pb_1 = require("../../../fintekkers/models/position/field_pb");
const position_util_pb_1 = require("../../../fintekkers/models/position/position_util_pb");
const RANGE_OPERATORS = [
    position_util_pb_1.PositionFilterOperator.LESS_THAN,
    position_util_pb_1.PositionFilterOperator.LESS_THAN_OR_EQUALS,
    position_util_pb_1.PositionFilterOperator.MORE_THAN,
    position_util_pb_1.PositionFilterOperator.MORE_THAN_OR_EQUALS,
];
const GUARDED_FIELDS = [field_pb_1.FieldProto.STRATEGY, field_pb_1.FieldProto.TRADE_NAME];
test('FieldProto.TRADE_NAME is 34', () => {
    expect(field_pb_1.FieldProto.TRADE_NAME).toBe(34);
    expect(field_pb_1.FieldProto.STRATEGY).toBe(11);
});
test('addFilter throws on range operators for STRATEGY and TRADE_NAME', () => {
    for (const field of GUARDED_FIELDS) {
        for (const operator of RANGE_OPERATORS) {
            const filter = new positionfilter_1.PositionFilter();
            expect(() => filter.addFilter(field, operator, null, 'Alpha')).toThrow(/use EQUALS or NOT_EQUALS/);
            expect(filter.getFilters()).toHaveLength(0);
        }
    }
});
test('addFilter accepts EQUALS and NOT_EQUALS on STRATEGY and TRADE_NAME', () => {
    for (const field of GUARDED_FIELDS) {
        for (const operator of [position_util_pb_1.PositionFilterOperator.EQUALS, position_util_pb_1.PositionFilterOperator.NOT_EQUALS]) {
            const entries = new positionfilter_1.PositionFilter().addFilter(field, operator, null, 'Alpha').getFilters();
            expect(entries).toHaveLength(1);
            expect(entries[0].getField()).toBe(field);
            expect(entries[0].getOperator()).toBe(operator);
            expect(entries[0].getStringValue()).toBe('Alpha');
        }
    }
});
test('other fields still take range operators', () => {
    const entries = new positionfilter_1.PositionFilter()
        .addFilter(field_pb_1.FieldProto.PORTFOLIO_NAME, position_util_pb_1.PositionFilterOperator.LESS_THAN, null, 'M')
        .getFilters();
    expect(entries[0].getOperator()).toBe(position_util_pb_1.PositionFilterOperator.LESS_THAN);
});
//# sourceMappingURL=positionfilter.lm654.test.js.map