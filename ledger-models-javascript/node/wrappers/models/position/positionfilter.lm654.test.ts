// LM-654: FieldProto.TRADE_NAME is 34 (STRATEGY keeps 11), and addFilter
// accepts only EQUALS and NOT_EQUALS on STRATEGY and TRADE_NAME, as Java does.
// Parity with Java PositionFilterTest, Python test_position_filter.py and Rust
// lm654_trade_name_field_test.rs.
import { PositionFilter } from './positionfilter';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { PositionFilterOperator } from '../../../fintekkers/models/position/position_util_pb';

const RANGE_OPERATORS = [
    PositionFilterOperator.LESS_THAN,
    PositionFilterOperator.LESS_THAN_OR_EQUALS,
    PositionFilterOperator.MORE_THAN,
    PositionFilterOperator.MORE_THAN_OR_EQUALS,
];
const GUARDED_FIELDS = [FieldProto.STRATEGY, FieldProto.TRADE_NAME];

test('FieldProto.TRADE_NAME is 34', () => {
    expect(FieldProto.TRADE_NAME).toBe(34);
    expect(FieldProto.STRATEGY).toBe(11);
});

test('addFilter throws on range operators for STRATEGY and TRADE_NAME', () => {
    for (const field of GUARDED_FIELDS) {
        for (const operator of RANGE_OPERATORS) {
            const filter = new PositionFilter();
            expect(() => filter.addFilter(field, operator, null, 'Alpha')).toThrow(/use EQUALS or NOT_EQUALS/);
            expect(filter.getFilters()).toHaveLength(0);
        }
    }
});

test('addFilter accepts EQUALS and NOT_EQUALS on STRATEGY and TRADE_NAME', () => {
    for (const field of GUARDED_FIELDS) {
        for (const operator of [PositionFilterOperator.EQUALS, PositionFilterOperator.NOT_EQUALS]) {
            const entries = new PositionFilter().addFilter(field, operator, null, 'Alpha').getFilters();
            expect(entries).toHaveLength(1);
            expect(entries[0].getField()).toBe(field);
            expect(entries[0].getOperator()).toBe(operator);
            expect(entries[0].getStringValue()).toBe('Alpha');
        }
    }
});

test('other fields still take range operators', () => {
    const entries = new PositionFilter()
        .addFilter(FieldProto.PORTFOLIO_NAME, PositionFilterOperator.LESS_THAN, null, 'M')
        .getFilters();
    expect(entries[0].getOperator()).toBe(PositionFilterOperator.LESS_THAN);
});
