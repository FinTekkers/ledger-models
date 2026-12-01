
//! LM-290: `validate_price_required_fields` is reachable through the public
//! crate path, as a downstream service (price-service-rust) would call it.

mod common;
use common::decimal;

use ledger_models::fintekkers::models::price::{PriceProto, PriceSourceProto, PriceTypeProto, TradeSideProto, TradeSizeProto};
use ledger_models::fintekkers::models::security::SecurityProto;
use ledger_models::fintekkers::models::util::{LocalTimestampProto, UuidProto};
use ledger_models::fintekkers::requests::util::errors::ErrorProto;
use ledger_models::fintekkers::wrappers::models::price::{is_market_price, validate_price, validate_price_required_fields};
use prost::Message;
use uuid::Uuid;

fn valid_price() -> PriceProto {
    PriceProto {
        security: Some(SecurityProto {
            uuid: Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() }),
            ..Default::default()
        }),
        price: Some(decimal("1.5")),
        ..Default::default()
    }
}

#[test]
fn valid_price_has_no_errors() {
    let errors: Vec<ErrorProto> = validate_price_required_fields(&valid_price());
    assert!(errors.is_empty(), "{:?}", errors);
}

#[test]
fn missing_mid_has_one_error() {
    let mut p = valid_price();
    p.price = None;
    let errors: Vec<ErrorProto> = validate_price_required_fields(&p);
    assert_eq!(errors.len(), 1, "{:?}", errors);
}

#[test]
fn is_market_price_unset_and_trade() {
    // LM-395: a price serialised before price_source existed reads as unset, which is market.
    let old = PriceProto::decode(valid_price().encode_to_vec().as_slice()).expect("decode");
    assert_eq!(old.price_source, PriceSourceProto::UnknownPriceSource as i32);
    assert!(is_market_price(&old));

    let mut trade = valid_price();
    trade.price_source = PriceSourceProto::Trade as i32;
    let trade = PriceProto::decode(trade.encode_to_vec().as_slice()).expect("decode");
    assert!(!is_market_price(&trade));
}

/// A valid price with every LM-532 trade-report field set.
fn with_trade_fields(source: PriceSourceProto) -> PriceProto {
    PriceProto {
        price_type: PriceTypeProto::Percentage as i32,
        price_source: source as i32,
        trade_side: TradeSideProto::CustomerBuy as i32,
        trade_size: Some(TradeSizeProto { quantity: Some(decimal("1000000")), is_capped: true }),
        trade_time: Some(LocalTimestampProto {
            timestamp: Some(prost_types::Timestamp { seconds: 1_796_137_200, nanos: 0 }),
            time_zone: "UTC".to_string(),
        }),
        ..valid_price()
    }
}

#[test]
fn trade_side_on_a_quote_is_a_violation_naming_it() {
    // LM-532: trade_side, trade_size and trade_time are set only on TRADE_REPORT prices.
    let mut p = with_trade_fields(PriceSourceProto::Quote);
    p.trade_size = None;
    p.trade_time = None;
    let fields: Vec<String> = validate_price(&p).into_iter().map(|v| v.field).collect();
    assert_eq!(fields, vec!["trade_side"]);

    let fields: Vec<String> = validate_price(&with_trade_fields(PriceSourceProto::Quote)).into_iter().map(|v| v.field).collect();
    assert_eq!(fields, vec!["trade_side", "trade_size", "trade_time"]);
}

#[test]
fn trade_fields_on_a_trade_report_are_valid() {
    let violations = validate_price(&with_trade_fields(PriceSourceProto::TradeReport));
    assert!(violations.is_empty(), "{:?}", violations);
}
