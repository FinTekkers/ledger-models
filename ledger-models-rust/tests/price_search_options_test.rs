//! LM-661: `price_selection::build_search_query` with the optional limit,
//! date_range and horizon, and what `PriceService::search` sends for it
//! through the real tonic client against the stub server
//! (tests/common/price_fake.rs). With no options the request is the one
//! recorded from the wrapper before LM-661 in
//! test-fixtures/wire/lm-661-search-no-options.hex, which the Java, Python
//! and JS tests share.

#[path = "common/price_fake.rs"]
mod price_fake;

use std::time::Duration;

use chrono::{DateTime, TimeZone, Utc};
use ledger_models::fintekkers::models::position::field_map_entry::FieldMapValueOneOf;
use ledger_models::fintekkers::models::position::{FieldMapEntry, FieldProto, PositionFilterOperator, PositionFilterProto};
use ledger_models::fintekkers::models::price::PriceProto;
use ledger_models::fintekkers::models::util::{DateRangeProto, LocalTimestampProto, ObjectTypeProto, UuidProto};
use ledger_models::fintekkers::requests::price::query_price_request_proto::TimeRange;
use ledger_models::fintekkers::requests::price::{PriceHorizonProto, QueryPriceRequestProto};
use ledger_models::fintekkers::wrappers::models::price_selection::{
    build_search_query, PriceSearchInputError, PriceSearchOptions,
};
use ledger_models::fintekkers::wrappers::services::price::PriceService;
use ledger_models::fintekkers::wrappers::util::object_types::stamp_own;
use price_fake::PriceStub;
use prost::Message;
use prost_types::Any;
use uuid::Uuid;

const NO_OPTIONS_HEX: &str = include_str!("../../test-fixtures/wire/lm-661-search-no-options.hex");

fn from_hex(hex: &str) -> Vec<u8> {
    let hex = hex.trim();
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("fixture is hex"))
        .collect()
}

fn no_options() -> QueryPriceRequestProto {
    QueryPriceRequestProto::decode(from_hex(NO_OPTIONS_HEX).as_slice()).expect("fixture decodes")
}

fn utc(year: i32, month: u32, day: u32, hour: u32, minute: u32, second: u32) -> DateTime<Utc> {
    Utc.with_ymd_and_hms(year, month, day, hour, minute, second).single().expect("valid time")
}

/// The fixture's inputs: as_of 2026-01-02T15:04:05Z and a SECURITY_ID EQUALS filter.
fn as_of() -> DateTime<Utc> {
    utc(2026, 1, 2, 15, 4, 5)
}

fn filter() -> PositionFilterProto {
    let security_id = Uuid::parse_str("00000000-0000-0000-0000-000000000661").expect("uuid");
    stamp_own(PositionFilterProto {
        filters: vec![FieldMapEntry {
            field: FieldProto::SecurityId as i32,
            operator: PositionFilterOperator::Equals as i32,
            field_map_value_one_of: Some(FieldMapValueOneOf::FieldValuePacked(Any {
                type_url: "type.googleapis.com/fintekkers.models.util.UUIDProto".to_string(),
                value: UuidProto { raw_uuid: security_id.as_bytes().to_vec() }.encode_to_vec(),
            })),
        }],
        ..Default::default()
    })
}

fn build(options: &PriceSearchOptions) -> Result<QueryPriceRequestProto, PriceSearchInputError> {
    build_search_query(as_of(), filter(), &[], options)
}

/// End set, start unset.
fn open_start() -> DateRangeProto {
    DateRangeProto {
        end: Some(LocalTimestampProto {
            timestamp: Some(prost_types::Timestamp { seconds: utc(2026, 12, 1, 0, 0, 0).timestamp(), nanos: 0 }),
            time_zone: "UTC".to_string(),
        }),
        ..Default::default()
    }
}

fn rows(n: u128) -> Vec<PriceProto> {
    (1..=n)
        .map(|i| PriceProto {
            uuid: Some(UuidProto { raw_uuid: Uuid::from_u128(i).as_bytes().to_vec() }),
            as_of: Some(LocalTimestampProto {
                timestamp: Some(prost_types::Timestamp { seconds: 1_796_000_000 + i as i64, nanos: 0 }),
                time_zone: "UTC".to_string(),
            }),
            ..Default::default()
        })
        .collect()
}

fn service(stub: &PriceStub) -> PriceService {
    PriceService::from_address(stub.address(), Duration::from_secs(5))
}

#[test]
fn no_options_is_the_recorded_request() {
    assert_eq!(build(&PriceSearchOptions::default()), Ok(no_options()));
}

#[test]
fn limit_only_sets_limit_and_no_time_range() {
    let request = build(&PriceSearchOptions { limit: Some(10), ..Default::default() }).expect("builds");
    assert_eq!(request.limit, 10);
    assert_eq!(request.time_range, None);
    assert_eq!(QueryPriceRequestProto { limit: 0, ..request }, no_options());
}

#[test]
fn open_start_date_range_only_sets_date_range_and_no_limit() {
    let range = open_start();
    let request = build(&PriceSearchOptions { date_range: Some(range.clone()), ..Default::default() }).expect("builds");
    assert_eq!(request.limit, 0);
    match &request.time_range {
        Some(TimeRange::DateRange(sent)) => {
            assert_eq!(sent.start, None);
            assert_eq!(sent.end, range.end);
            assert_eq!(sent.object_type, ObjectTypeProto::ObjectTypeDateRange as i32);
        }
        other => panic!("expected a date_range, got {:?}", other),
    }
    assert_eq!(QueryPriceRequestProto { time_range: None, ..request }, no_options());
}

#[test]
fn horizon_max_only_sets_horizon_and_no_date_range_or_limit() {
    let request =
        build(&PriceSearchOptions { horizon: Some(PriceHorizonProto::PriceHorizonMax), ..Default::default() }).expect("builds");
    assert_eq!(request.time_range, Some(TimeRange::Horizon(PriceHorizonProto::PriceHorizonMax as i32)));
    assert_eq!(request.limit, 0);
    assert_eq!(QueryPriceRequestProto { time_range: None, ..request }, no_options());
}

#[test]
fn bad_options_are_an_input_error() {
    assert_eq!(
        build(&PriceSearchOptions { limit: Some(0), ..Default::default() }),
        Err(PriceSearchInputError::InvalidLimit(0))
    );
    assert_eq!(
        build(&PriceSearchOptions { limit: Some(-1), ..Default::default() }),
        Err(PriceSearchInputError::InvalidLimit(-1))
    );
    assert_eq!(
        build(&PriceSearchOptions {
            date_range: Some(open_start()),
            horizon: Some(PriceHorizonProto::PriceHorizonMax),
            ..Default::default()
        }),
        Err(PriceSearchInputError::BothDateRangeAndHorizon)
    );
}

#[tokio::test]
async fn search_sends_the_request_unchanged() {
    let stub = PriceStub::start(vec![], None).await;
    service(&stub).search(build(&PriceSearchOptions::default()).expect("builds")).await.expect("search");
    assert_eq!(stub.requests(), vec![no_options()]);
}

#[tokio::test]
async fn with_limit_search_sends_one_request_and_trims_nothing() {
    let stub = PriceStub::start(rows(5), Some(3)).await;
    let prices = service(&stub)
        .search(build(&PriceSearchOptions { limit: Some(2), ..Default::default() }).expect("builds"))
        .await
        .expect("search");
    assert_eq!(stub.requests().len(), 1);
    // The stub ignores limit and sends 3 rows with a next_page_token: all 3 come back.
    assert_eq!(prices.len(), 3);
}

#[tokio::test]
async fn without_limit_search_follows_next_page_token() {
    let stub = PriceStub::start(rows(5), Some(3)).await;
    let prices = service(&stub).search(build(&PriceSearchOptions::default()).expect("builds")).await.expect("search");
    let requests = stub.requests();
    assert_eq!(requests.len(), 2);
    assert_eq!(requests[1].page_token, "page-3");
    assert_eq!(prices.len(), 5);
}
