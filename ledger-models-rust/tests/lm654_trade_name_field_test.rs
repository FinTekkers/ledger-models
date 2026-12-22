//! LM-654 metric 1 (Rust): the bindings expose `FieldProto::TradeName` as 34,
//! and `STRATEGY` keeps 11. Parity with Java PositionFilterTest, Python
//! test_position_filter.py and JS positionfilter.lm654.test.ts.

use ledger_models::fintekkers::models::position::field_map_entry::FieldMapValueOneOf;
use ledger_models::fintekkers::models::position::{
    FieldMapEntry, FieldProto, PositionFilterOperator,
};
use ledger_models::fintekkers::wrappers::models::position_filter_parser::{
    parse_entry, FilterValue,
};

#[test]
fn trade_name_field_proto_exists() {
    assert_eq!(FieldProto::TradeName as i32, 34);
    assert_eq!(FieldProto::from_i32(34), Some(FieldProto::TradeName));
    assert_eq!(FieldProto::TradeName.as_str_name(), "TRADE_NAME");
    assert_eq!(FieldProto::Strategy as i32, 11);
}

#[test]
fn trade_name_parses_as_a_string_filter() {
    let entry = FieldMapEntry {
        field: FieldProto::TradeName as i32,
        operator: PositionFilterOperator::Equals as i32,
        field_map_value_one_of: Some(FieldMapValueOneOf::StringValue("Alpha trade".to_string())),
    };
    let parsed = parse_entry(&entry).expect("TRADE_NAME is a string field");
    assert_eq!(parsed.field, FieldProto::TradeName);
    assert_eq!(parsed.value, FilterValue::String("Alpha trade".to_string()));
}
