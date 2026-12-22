//! LM-659: a filter keeps several conditions on one field (a date range), in
//! insertion order, through a round trip, and `filter_positions` ANDs them.
//! Parity with Java PositionFilterTest, Python test_position_filter.py and JS
//! positionfilter.lm659.test.ts. The fixture bytes are written by Java.

use ledger_models::fintekkers::models::position::field_map_entry::FieldMapValueOneOf;
use ledger_models::fintekkers::models::position::{
    FieldMapEntry, FieldProto, PositionFilterOperator, PositionFilterProto, PositionProto,
};
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::wrappers::models::position::{Position, PositionFilter};
use prost::Message;
use prost_types::Any;

const RANGE_HEX: &str = include_str!("../../test-fixtures/wire/lm-659-position-filter-range.hex");

const GE: PositionFilterOperator = PositionFilterOperator::MoreThanOrEquals;
const LE: PositionFilterOperator = PositionFilterOperator::LessThanOrEquals;

fn from_hex(hex: &str) -> Vec<u8> {
    let hex = hex.trim();
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("fixture is hex"))
        .collect()
}

fn packed_date(year: u32, month: u32, day: u32) -> Option<FieldMapValueOneOf> {
    Some(FieldMapValueOneOf::FieldValuePacked(Any {
        type_url: "type.googleapis.com/fintekkers.models.util.LocalDateProto".to_string(),
        value: LocalDateProto { year, month, day }.encode_to_vec(),
    }))
}

fn entry(field: FieldProto, operator: PositionFilterOperator, value: Option<FieldMapValueOneOf>) -> FieldMapEntry {
    FieldMapEntry { field: field as i32, operator: operator as i32, field_map_value_one_of: value }
}

fn december_range() -> PositionFilterProto {
    PositionFilterProto {
        filters: vec![
            entry(FieldProto::TradeDate, GE, packed_date(2026, 12, 1)),
            entry(FieldProto::TradeDate, LE, packed_date(2026, 12, 31)),
        ],
        ..Default::default()
    }
}

/// Encode, decode and wrap, as a receiving service does.
fn wire(proto: &PositionFilterProto) -> PositionFilter {
    let bytes = PositionFilter::new(proto.clone()).to_proto().encode_to_vec();
    PositionFilter::new(PositionFilterProto::try_from(bytes.as_slice()).expect("decodes"))
}

/// A position whose TRADE_DATE is a packed LocalDateProto, as real positions store it.
fn traded_on(year: u32, month: u32, day: u32) -> Position {
    Position::new(PositionProto {
        fields: vec![
            entry(FieldProto::TradeDate, PositionFilterOperator::UnknownOperator, packed_date(year, month, day)),
            entry(
                FieldProto::TradeName,
                PositionFilterOperator::UnknownOperator,
                Some(FieldMapValueOneOf::StringValue(format!("{year:04}-{month:02}-{day:02}"))),
            ),
        ],
        ..Default::default()
    })
}

fn five_days() -> Vec<Position> {
    vec![
        traded_on(2026, 12, 15),
        traded_on(2026, 12, 1),
        traded_on(2026, 12, 31),
        traded_on(2026, 11, 30),
        traded_on(2027, 1, 1),
    ]
}

fn kept_names(positions: &[Position], filter: &PositionFilter) -> Vec<String> {
    PositionFilter::filter_positions(positions, filter)
        .into_iter()
        .map(|p| match p.get_fields().iter().find(|f| f.field == FieldProto::TradeName as i32) {
            Some(FieldMapEntry { field_map_value_one_of: Some(FieldMapValueOneOf::StringValue(s)), .. }) => s.clone(),
            _ => String::new(),
        })
        .collect()
}

fn fields_and_operators(entries: &[&FieldMapEntry]) -> Vec<(i32, i32)> {
    entries.iter().map(|e| (e.field, e.operator)).collect()
}

#[test]
fn range_round_trips_both_entries_in_order() {
    let filter = wire(&december_range());
    let entries = filter.find_filters(FieldProto::TradeDate);
    assert_eq!(
        fields_and_operators(&entries),
        vec![(FieldProto::TradeDate as i32, GE as i32), (FieldProto::TradeDate as i32, LE as i32)]
    );
    assert_eq!(entries[0].field_map_value_one_of, packed_date(2026, 12, 1));
    assert_eq!(entries[1].field_map_value_one_of, packed_date(2026, 12, 31));
    assert!(filter.find_filters(FieldProto::AssetClass).is_empty());
}

#[test]
fn range_matches_dates_after_round_trip() {
    let filter = wire(&december_range());
    assert_eq!(kept_names(&five_days(), &filter), vec!["2026-12-15", "2026-12-01", "2026-12-31"]);
}

#[test]
fn java_written_range_evaluates() {
    let proto = PositionFilterProto::try_from(from_hex(RANGE_HEX)).expect("fixture decodes");
    let filter = PositionFilter::new(proto);
    let entries = filter.find_filters(FieldProto::TradeDate);
    assert_eq!(entries.len(), 2);
    assert_eq!(entries[0].operator, GE as i32);
    assert_eq!(entries[0].field_map_value_one_of, packed_date(2026, 12, 1));
    assert_eq!(entries[1].operator, LE as i32);
    assert_eq!(entries[1].field_map_value_one_of, packed_date(2026, 12, 31));
    assert_eq!(kept_names(&five_days(), &filter), vec!["2026-12-15", "2026-12-01", "2026-12-31"]);
}

#[test]
fn position_without_trade_date_is_dropped() {
    let undated = Position::new(PositionProto {
        fields: vec![entry(
            FieldProto::TradeName,
            PositionFilterOperator::UnknownOperator,
            Some(FieldMapValueOneOf::StringValue("no date".to_string())),
        )],
        ..Default::default()
    });
    let positions = vec![undated, traded_on(2026, 12, 15)];
    assert_eq!(kept_names(&positions, &wire(&december_range())), vec!["2026-12-15"]);
}

#[test]
fn interleaved_fields_keep_order() {
    let proto = PositionFilterProto {
        filters: vec![
            entry(FieldProto::TradeDate, GE, packed_date(2026, 12, 1)),
            entry(
                FieldProto::AssetClass,
                PositionFilterOperator::Equals,
                Some(FieldMapValueOneOf::StringValue("EQUITY".to_string())),
            ),
            entry(FieldProto::TradeDate, LE, packed_date(2026, 12, 31)),
        ],
        ..Default::default()
    };
    let filter = wire(&proto);
    let all: Vec<&FieldMapEntry> = filter.get_filters().iter().collect();
    assert_eq!(
        fields_and_operators(&all),
        vec![
            (FieldProto::TradeDate as i32, GE as i32),
            (FieldProto::AssetClass as i32, PositionFilterOperator::Equals as i32),
            (FieldProto::TradeDate as i32, LE as i32),
        ]
    );
    assert_eq!(filter.to_proto(), proto);
}

#[test]
fn same_condition_twice_is_kept_twice() {
    let proto = PositionFilterProto {
        filters: vec![
            entry(FieldProto::TradeDate, GE, packed_date(2026, 12, 1)),
            entry(FieldProto::TradeDate, GE, packed_date(2026, 12, 1)),
        ],
        ..Default::default()
    };
    let filter = wire(&proto);
    let entries = filter.find_filters(FieldProto::TradeDate);
    assert_eq!(entries.len(), 2);
    assert!(entries.iter().all(|e| e.field_map_value_one_of == packed_date(2026, 12, 1)));
}
