//! LM-532: the new price source / kind / trade-report fields survive a
//! round trip, and bytes written before LM-532 (`pre` in
//! test-fixtures/price/lm-532-cases.json) still read the same, with every
//! new field at its default.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::price::{
    PriceKindProto, PriceProto, PriceSourceProto, PriceTypeProto, TradeSizeProto,
};
use ledger_models::fintekkers::models::util::{LocalTimestampProto, UuidProto};
use ledger_models::fintekkers::requests::price::query_price_request_proto::TimeRange;
use ledger_models::fintekkers::requests::price::{PriceFrequencyProto, QueryPriceRequestProto};
use ledger_models::fintekkers::wrappers::models::price::{is_market_price, validate_price};
use prost::Message;
use serde_json::Value;
use uuid::Uuid;

fn pre() -> Value {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../test-fixtures/price/lm-532-cases.json");
    let cases: Value = serde_json::from_str(&std::fs::read_to_string(path).expect("read cases")).expect("parse cases");
    cases["pre"].clone()
}

fn unhex(s: &str) -> Vec<u8> {
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).expect("hex")).collect()
}

fn uuid(s: &str) -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str(s).expect("uuid").as_bytes().to_vec() }
}

fn seconds(ts: &Option<LocalTimestampProto>) -> (i64, i32, String) {
    let ts = ts.as_ref().expect("timestamp");
    let t = ts.timestamp.as_ref().expect("timestamp");
    (t.seconds, t.nanos, ts.time_zone.clone())
}

fn utc(seconds: i64) -> LocalTimestampProto {
    LocalTimestampProto { timestamp: Some(prost_types::Timestamp { seconds, nanos: 0 }), time_zone: "UTC".to_string() }
}

#[test]
fn pre_lm532_price_bytes_read_as_market_with_no_new_fields() {
    let pre = pre();
    let want = &pre["price"];
    let p = PriceProto::decode(unhex(pre["price_hex"].as_str().expect("hex")).as_slice()).expect("decode");

    assert_eq!(p.price_source, PriceSourceProto::UnknownPriceSource as i32);
    assert!(is_market_price(&p), "an unset source reads as MARKET");
    assert_eq!(p.price_kind, PriceKindProto::UnknownPriceKind as i32);
    assert!(p.trade_size.is_none());
    assert!(p.trade_time.is_none());

    assert_eq!(p.uuid, Some(uuid(want["uuid"].as_str().expect("uuid"))));
    assert_eq!(p.security.as_ref().and_then(|s| s.uuid.clone()), Some(uuid(want["security_uuid"].as_str().expect("uuid"))));
    assert_eq!(
        seconds(&p.as_of),
        (want["as_of_seconds"].as_i64().expect("seconds"), 0, want["time_zone"].as_str().expect("tz").to_string())
    );
    assert_eq!(PriceTypeProto::from_i32(p.price_type).map(|t| t.as_str_name()), want["price_type"].as_str());
    for (field, value) in [("price", &p.price), ("bid", &p.bid), ("ask", &p.ask)] {
        assert_eq!(value.as_ref().map(|d| d.canonical()).as_deref(), want[field].as_str(), "{field}");
    }
    assert!(validate_price(&p).is_empty(), "{:?}", validate_price(&p));
}

#[test]
fn pre_lm532_query_bytes_have_no_source_or_kind_filter() {
    let pre = pre();
    let want = &pre["query"];
    let q = QueryPriceRequestProto::decode(unhex(pre["query_hex"].as_str().expect("hex")).as_slice()).expect("decode");

    assert!(q.price_sources.is_empty());
    assert!(q.price_kinds.is_empty());
    assert_eq!(seconds(&q.as_of).0, want["as_of_seconds"].as_i64().expect("seconds"));
    assert_eq!(PriceFrequencyProto::from_i32(q.frequency).map(|f| f.as_str_name()), want["frequency"].as_str());
    let Some(TimeRange::DateRange(range)) = &q.time_range else { panic!("date_range expected: {:?}", q.time_range) };
    assert_eq!(seconds(&range.start).0, want["date_range_start_seconds"].as_i64().expect("seconds"));
    assert_eq!(seconds(&range.start).1, 0);
    assert_eq!(seconds(&range.end).0, want["date_range_end_seconds"].as_i64().expect("seconds"));
    assert_eq!(seconds(&range.end).1 as i64, want["date_range_end_nanos"].as_i64().expect("nanos"));
    assert_eq!(q.limit as i64, want["limit"].as_i64().expect("limit"));
    assert_eq!(q.page_token, want["page_token"].as_str().expect("page_token"));
}

#[test]
fn new_price_fields_round_trip() {
    let sources = [PriceSourceProto::Quote, PriceSourceProto::TradeReport, PriceSourceProto::Evaluated];
    let kinds = [PriceKindProto::Open, PriceKindProto::Close, PriceKindProto::Intraday];
    for (i, (source, kind)) in sources.iter().zip(kinds).enumerate() {
        let original = PriceProto {
            uuid: Some(uuid("53200000-0000-4000-8000-000000000001")),
            as_of: Some(utc(1_796_137_200)),
            price: Some(decimal("99.5")),
            price_source: *source as i32,
            price_kind: kind as i32,
            trade_size: Some(TradeSizeProto { quantity: Some(decimal("1000000")), is_capped: true }),
            trade_time: Some(utc(1_796_137_200 - i as i64)),
            ..Default::default()
        };
        let back = PriceProto::decode(original.encode_to_vec().as_slice()).expect("decode");
        assert_eq!(back, original);
        assert_eq!(PriceSourceProto::from_i32(back.price_source), Some(*source));
        assert_eq!(PriceKindProto::from_i32(back.price_kind), Some(kind));
        let size = back.trade_size.as_ref().expect("trade_size");
        assert_eq!(size.quantity.as_ref().map(|q| q.canonical()).as_deref(), Some("1000000"));
        assert!(size.is_capped);
        assert_eq!(seconds(&back.trade_time).0, 1_796_137_200 - i as i64);
    }
}

#[test]
fn new_query_filters_round_trip() {
    let original = QueryPriceRequestProto {
        price_sources: vec![
            PriceSourceProto::Quote as i32,
            PriceSourceProto::TradeReport as i32,
            PriceSourceProto::Evaluated as i32,
        ],
        price_kinds: vec![PriceKindProto::Open as i32, PriceKindProto::Close as i32, PriceKindProto::Intraday as i32],
        ..Default::default()
    };
    let back = QueryPriceRequestProto::decode(original.encode_to_vec().as_slice()).expect("decode");
    assert_eq!(back, original);
    assert_eq!(
        back.price_sources().collect::<Vec<_>>(),
        vec![PriceSourceProto::Quote, PriceSourceProto::TradeReport, PriceSourceProto::Evaluated]
    );
    assert_eq!(
        back.price_kinds().collect::<Vec<_>>(),
        vec![PriceKindProto::Open, PriceKindProto::Close, PriceKindProto::Intraday]
    );
}

/// LM-667: PLACEHOLDER and NYFED_OPERATION are added without renumbering, and
/// neither is a market price. An unset source still reads as MARKET.
#[test]
fn lm667_sources_round_trip_and_are_not_market() {
    assert_eq!(PriceSourceProto::Placeholder as i32, 6);
    assert_eq!(PriceSourceProto::NyfedOperation as i32, 7);
    for source in [PriceSourceProto::Placeholder, PriceSourceProto::NyfedOperation] {
        let original = PriceProto { price_source: source as i32, ..Default::default() };
        let back = PriceProto::decode(original.encode_to_vec().as_slice()).expect("decode");
        assert_eq!(PriceSourceProto::from_i32(back.price_source), Some(source));
        assert!(!is_market_price(&back), "{source:?} is not a market price");
    }

    let unset = PriceProto::decode(PriceProto::default().encode_to_vec().as_slice()).expect("decode");
    assert_eq!(unset.price_source, PriceSourceProto::UnknownPriceSource as i32);
    assert!(is_market_price(&unset), "an unset source still reads as MARKET");
}
