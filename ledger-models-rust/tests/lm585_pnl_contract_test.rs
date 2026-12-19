//! LM-585 — the P&L contract on the wire.
//!
//! WarningProto.position_warning, with each P&L ErrorCode, and
//! PositionProto.price_used round-trip equal (metrics 2 and 3). Unset reads
//! back unset; an all-zero position_warning and a partial price_used still
//! read back as set. Measures and codes are named, never numbered.

mod common;
use common::decimal;

use ledger_models::fintekkers::models::position::{MeasureProto, PositionProto, PositionTypeProto, PriceUsedProto};
use ledger_models::fintekkers::models::price::PriceSourceProto;
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::requests::util::errors::{ErrorCode, PositionWarningProto, WarningProto};
use prost::Message;

const CODES: [&str; 5] = ["STALE_PRICE", "NO_PRICE", "ZERO_COST", "UNSUPPORTED_IN_VIEW", "TIPS_NO_CPI"];

fn date(year: u32, month: u32, day: u32) -> LocalDateProto {
    LocalDateProto { year, month, day }
}

fn code(name: &str) -> ErrorCode {
    ErrorCode::from_str_name(name).unwrap_or_else(|| panic!("{name} is not an ErrorCode"))
}

fn warning(code_name: &str, position_index: i32, measure: MeasureProto) -> WarningProto {
    WarningProto {
        code: code(code_name) as i32,
        detail: None,
        position_warning: Some(PositionWarningProto { position_index, measure: measure as i32 }),
    }
}

fn roundtrip<M: Message + Default>(message: &M) -> M {
    M::decode(message.encode_to_vec().as_slice()).expect("decode")
}

#[test]
fn position_warning_roundtrips_for_each_code() {
    for name in CODES {
        let w = warning(name, 2, MeasureProto::ProfitLoss);
        let back = roundtrip(&w);
        assert_eq!(back, w, "{name}");
        assert_eq!(back.code(), code(name), "{name}");
        let subject = back.position_warning.expect("position_warning");
        assert_eq!(subject.position_index, 2, "{name}");
        assert_eq!(subject.measure(), MeasureProto::ProfitLoss, "{name}");
    }
}

#[test]
fn realized_in_tax_lot_view_warning_roundtrips() {
    let w = warning("UNSUPPORTED_IN_VIEW", 1, MeasureProto::RealizedProfitLoss);
    assert_eq!(roundtrip(&w), w);
}

#[test]
fn zero_valued_position_warning_still_reads_as_set() {
    // R3: proto3 writes no zero inner fields; only presence ties it to position 0.
    let w = warning("NO_PRICE", 0, MeasureProto::UnknownMeasure);
    let back = roundtrip(&w);
    assert_eq!(back, w);
    let subject = back.position_warning.expect("position_warning is set");
    assert_eq!(subject.position_index, 0);
    assert_eq!(subject.measure(), MeasureProto::UnknownMeasure);
}

#[test]
fn warning_with_only_a_code_has_no_position_warning() {
    // R4: an old-shape warning is not given a subject.
    let back = roundtrip(&WarningProto { code: ErrorCode::StalePrice as i32, ..Default::default() });
    assert_eq!(back.code(), ErrorCode::StalePrice);
    assert!(back.position_warning.is_none());
}

#[test]
fn price_used_roundtrips_equal() {
    let position = PositionProto {
        price_used: Some(PriceUsedProto {
            price: Some(decimal("81.375")),
            business_date: Some(date(2026, 12, 18)),
            source: PriceSourceProto::Evaluated as i32,
        }),
        ..Default::default()
    };
    let back = roundtrip(&position);
    assert_eq!(back, position);
    let used = back.price_used.expect("price_used is set");
    assert_eq!(used.price, Some(decimal("81.375")));
    assert_eq!(used.business_date, Some(date(2026, 12, 18)));
    assert_eq!(used.source(), PriceSourceProto::Evaluated);
}

#[test]
fn price_used_unset_reads_back_unset() {
    let position = PositionProto { position_type: PositionTypeProto::Transaction as i32, ..Default::default() };
    assert!(roundtrip(&position).price_used.is_none());
}

#[test]
fn price_used_with_only_business_date_roundtrips() {
    // R5: partial content, and source at its zero value.
    let position = PositionProto {
        price_used: Some(PriceUsedProto { business_date: Some(date(2026, 12, 17)), ..Default::default() }),
        ..Default::default()
    };
    let back = roundtrip(&position);
    assert_eq!(back, position);
    let used = back.price_used.expect("price_used is set");
    assert!(used.price.is_none());
    assert_eq!(used.source(), PriceSourceProto::UnknownPriceSource);
}

#[test]
fn empty_price_used_still_reads_as_set() {
    let position = PositionProto { price_used: Some(PriceUsedProto::default()), ..Default::default() };
    let back = roundtrip(&position);
    assert_eq!(back, position);
    assert!(back.price_used.is_some());
}
