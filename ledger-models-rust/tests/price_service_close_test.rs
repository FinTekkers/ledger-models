//! LM-532: PriceService::get_price / get_close_price, driven by
//! test-fixtures/price/lm-532-cases.json, which the Java, Python and JS tests
//! share. Every call goes through the real tonic client against a fresh
//! stub server per case (tests/common/price_fake.rs); no fetcher is
//! injected. One test per case id; a fixture id this file does not list
//! fails `fixture_ids_are_known`.

#[path = "common/price_fake.rs"]
mod price_fake;

mod common;
use common::decimal;

use std::collections::BTreeSet;
use std::time::Duration;

use chrono::{DateTime, NaiveDate, Utc};
use ledger_models::fintekkers::models::price::{PriceKindProto, PriceProto, PriceSourceProto, PriceTypeProto};
use ledger_models::fintekkers::models::security::SecurityProto;
use ledger_models::fintekkers::models::util::{LocalTimestampProto, UuidProto};
use ledger_models::fintekkers::requests::price::query_price_request_proto::TimeRange;
use ledger_models::fintekkers::requests::price::{PriceHorizonProto, QueryPriceRequestProto};
use ledger_models::fintekkers::wrappers::services::price::{PriceService, PriceServiceError};
use price_fake::PriceStub;
use serde_json::Value;
use uuid::Uuid;

/// Every case id this file handles.
const KNOWN_IDS: &[&str] = &[
    "close_exists",
    "close_latest_of_two",
    "no_price_that_day_earlier_day_exists",
    "no_close_fallback",
    "trade_report_close_never_returned",
    "legacy_unset_fallback",
    "getprice_default_vs_trade_report",
    "two_pages",
    "market_filter_matches_unset",
    "unknown_filter_matches_market",
];

fn fixture() -> Value {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../test-fixtures/price/lm-532-cases.json");
    serde_json::from_str(&std::fs::read_to_string(path).expect("read cases")).expect("parse cases")
}

fn case(id: &str) -> Value {
    fixture()["cases"]
        .as_array()
        .expect("cases")
        .iter()
        .find(|c| c["id"] == id)
        .cloned()
        .unwrap_or_else(|| panic!("no case {id} in the fixture"))
}

fn str_of<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().unwrap_or_else(|| panic!("{key} in {v}"))
}

fn instant(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s).unwrap_or_else(|e| panic!("{s}: {e}")).with_timezone(&Utc)
}

fn uuid_proto(s: &str) -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str(s).unwrap_or_else(|e| panic!("{s}: {e}")).as_bytes().to_vec() }
}

fn source(name: &str) -> PriceSourceProto {
    PriceSourceProto::from_str_name(name).unwrap_or_else(|| panic!("unknown source {name}"))
}

fn kind(name: &str) -> PriceKindProto {
    PriceKindProto::from_str_name(name).unwrap_or_else(|| panic!("unknown kind {name}"))
}

fn source_names(values: &[i32]) -> Vec<String> {
    values.iter().map(|v| PriceSourceProto::from_i32(*v).expect("known source").as_str_name().to_string()).collect()
}

fn kind_names(values: &[i32]) -> Vec<String> {
    values.iter().map(|v| PriceKindProto::from_i32(*v).expect("known kind").as_str_name().to_string()).collect()
}

fn names(v: &Value) -> Vec<String> {
    v.as_array().expect("names").iter().map(|n| n.as_str().expect("name").to_string()).collect()
}

/// A seeded row: `spec` holds uuid, as_of, price and optional source / kind.
fn row(spec: &Value, uuid: &str, security: &str) -> PriceProto {
    let as_of = instant(str_of(spec, "as_of"));
    PriceProto {
        uuid: Some(uuid_proto(uuid)),
        as_of: Some(LocalTimestampProto {
            timestamp: Some(prost_types::Timestamp { seconds: as_of.timestamp(), nanos: 0 }),
            time_zone: "UTC".to_string(),
        }),
        security: Some(SecurityProto { uuid: Some(uuid_proto(security)), is_link: true, ..Default::default() }),
        price_type: PriceTypeProto::Percentage as i32,
        price: Some(decimal(str_of(spec, "price"))),
        price_source: spec.get("source").map_or(0, |s| source(s.as_str().expect("source")) as i32),
        price_kind: spec.get("kind").map_or(0, |k| kind(k.as_str().expect("kind")) as i32),
        ..Default::default()
    }
}

/// Filler first, then rows.
fn rows(c: &Value, security: &str) -> Vec<PriceProto> {
    let mut out = vec![];
    if let Some(filler) = c.get("filler") {
        let prefix = str_of(filler, "uuid_prefix");
        for i in 0..filler["count"].as_u64().expect("count") {
            out.push(row(filler, &format!("{prefix}{i:012}"), security));
        }
    }
    for r in c["rows"].as_array().expect("rows") {
        out.push(row(r, str_of(r, "uuid"), security));
    }
    out
}

fn result_uuid(p: Option<&PriceProto>) -> Option<String> {
    p.map(|p| Uuid::from_slice(&p.uuid.as_ref().expect("uuid").raw_uuid).expect("16 bytes").to_string())
}

fn timestamp_of(ts: &Option<LocalTimestampProto>) -> (i64, i32) {
    let t = ts.as_ref().and_then(|t| t.timestamp.as_ref()).expect("timestamp");
    (t.seconds, t.nanos)
}

fn assert_request(id: &str, request: &QueryPriceRequestProto, expect: &Value, security: &str) {
    assert_eq!(source_names(&request.price_sources), names(&expect["price_sources"]), "{id}: price_sources");
    assert_eq!(kind_names(&request.price_kinds), names(&expect["price_kinds"]), "{id}: price_kinds");
    assert_eq!(request.frequency, 0, "{id}: no frequency");
    assert_eq!(request.limit, 1000, "{id}: limit");
    assert!(request.page_token.is_empty(), "{id}: first request has no page token");
    let filter = request.search_price_input.as_ref().expect("search_price_input");
    assert_eq!(filter.filters.len(), 1, "{id}: one filter");
    assert_eq!(filter.filters[0].field, 53, "{id}: SECURITY_ID");
    assert_eq!(filter.filters[0].operator, 1, "{id}: EQUALS");
    let packed = match &filter.filters[0].field_map_value_one_of {
        Some(ledger_models::fintekkers::models::position::field_map_entry::FieldMapValueOneOf::FieldValuePacked(a)) => a,
        other => panic!("{id}: packed uuid expected, got {other:?}"),
    };
    let decoded: UuidProto = prost::Message::decode(packed.value.as_slice()).expect("uuid");
    assert_eq!(decoded, uuid_proto(security), "{id}: security uuid");
    if let Some(range) = expect.get("date_range") {
        let Some(TimeRange::DateRange(got)) = &request.time_range else {
            panic!("{id}: date_range expected, got {:?}", request.time_range)
        };
        let start = (instant(str_of(range, "start")).timestamp(), range["start_nanos"].as_i64().expect("nanos") as i32);
        let end = (instant(str_of(range, "end")).timestamp(), range["end_nanos"].as_i64().expect("nanos") as i32);
        assert_eq!(timestamp_of(&got.start), start, "{id}: date_range.start");
        assert_eq!(timestamp_of(&got.end), end, "{id}: date_range.end");
        assert_eq!(got.start.as_ref().map(|t| t.time_zone.as_str()), Some("UTC"), "{id}: start time_zone");
        assert_eq!(got.end.as_ref().map(|t| t.time_zone.as_str()), Some("UTC"), "{id}: end time_zone");
    }
    if let Some(horizon) = expect.get("horizon") {
        let want = PriceHorizonProto::from_str_name(horizon.as_str().expect("horizon")).expect("known horizon");
        assert_eq!(request.time_range, Some(TimeRange::Horizon(want as i32)), "{id}: horizon");
    }
    if let Some(as_of) = expect.get("as_of") {
        assert_eq!(timestamp_of(&request.as_of), (instant(as_of.as_str().expect("as_of")).timestamp(), 0), "{id}: as_of");
    }
}

async fn run_case(id: &str) {
    let c = case(id);
    let security = fixture()["security_uuid"].as_str().expect("security_uuid").to_string();
    let page_size = c.get("page_size").map(|p| p.as_u64().expect("page_size") as usize);
    let stub = PriceStub::start(rows(&c, &security), page_size).await;
    let service = PriceService::from_address(stub.address(), Duration::from_secs(10));
    let security_id = Uuid::parse_str(&security).expect("security uuid");

    for call in c["calls"].as_array().expect("calls") {
        let expect = &call["expect"];
        let before = stub.requests().len();
        let (got, warning) = match str_of(call, "call") {
            "close" => {
                let date = NaiveDate::parse_from_str(str_of(call, "date"), "%Y-%m-%d").expect("date");
                let close = service.get_close_price(security_id, date).await.expect("close call");
                (result_uuid(close.price.as_ref().map(|p| &p.proto)), Some(close.warning))
            }
            "price" => {
                let sources: Vec<PriceSourceProto> = names(&call["sources"]).iter().map(|n| source(n)).collect();
                let as_of = instant(str_of(call, "as_of"));
                let price = service.get_price(security_id, as_of, &sources).await.expect("price call");
                (result_uuid(price.as_ref().map(|p| &p.proto)), None)
            }
            other => panic!("{id}: unknown call {other}"),
        };
        assert_eq!(got.as_deref(), expect["uuid"].as_str(), "{id}: uuid");
        if let Some(warning) = warning {
            assert_eq!(warning.as_deref(), expect["warning"].as_str(), "{id}: warning");
        }
        let requests = stub.requests();
        let made = &requests[before..];
        assert!(!made.is_empty(), "{id}: the call made no request");
        assert_request(id, &made[0], &expect["request"], &security);
        if let Some(pages) = expect.get("pages") {
            assert_eq!(made.len() as u64, pages.as_u64().expect("pages"), "{id}: pages");
        }
    }
    stub.stop();
}

#[test]
fn fixture_ids_are_known() {
    let ids: BTreeSet<String> = fixture()["cases"]
        .as_array()
        .expect("cases")
        .iter()
        .map(|c| c["id"].as_str().expect("id").to_string())
        .collect();
    let known: BTreeSet<String> = KNOWN_IDS.iter().map(|s| s.to_string()).collect();
    assert_eq!(ids, known);
}

macro_rules! fixture_cases {
    ($($id:ident),* $(,)?) => {
        $(
            #[tokio::test]
            async fn $id() {
                run_case(stringify!($id)).await;
            }
        )*

        #[test]
        fn every_known_id_has_a_test() {
            let tests: BTreeSet<&str> = [$(stringify!($id)),*].into_iter().collect();
            assert_eq!(tests, KNOWN_IDS.iter().copied().collect::<BTreeSet<_>>());
        }
    };
}

fixture_cases!(
    close_exists,
    close_latest_of_two,
    no_price_that_day_earlier_day_exists,
    no_close_fallback,
    trade_report_close_never_returned,
    legacy_unset_fallback,
    getprice_default_vs_trade_report,
    two_pages,
    market_filter_matches_unset,
    unknown_filter_matches_market,
);

// A gRPC error is an Err, never "no price".

#[tokio::test]
async fn a_failed_search_is_an_error_not_no_price() {
    let stub = PriceStub::start(vec![], None).await;
    stub.fail_with(tonic::Code::Internal, "boom");
    let service = PriceService::from_address(stub.address(), Duration::from_secs(10));
    let security_id = Uuid::from_u128(1);

    let e = service.get_price(security_id, instant("2026-12-01T17:00:00Z"), &[]).await.unwrap_err();
    assert!(matches!(&e, PriceServiceError::Rpc { code, rpc, .. } if code == "INTERNAL" && rpc == "Search"), "{e:?}");
    assert!(e.to_string().contains(&format!("127.0.0.1:{}", stub.port)), "{e}");

    let date = NaiveDate::from_ymd_opt(2026, 12, 1).expect("date");
    let e = service.get_close_price(security_id, date).await.unwrap_err();
    assert!(matches!(e, PriceServiceError::Rpc { .. }), "{e:?}");
}

#[tokio::test]
async fn an_unreachable_service_is_service_unavailable() {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("bind");
    let port = listener.local_addr().expect("local addr").port();
    drop(listener);
    let env = move |name: &str| match name {
        "PRICE_SERVICE_HOST" => Some("127.0.0.1".to_string()),
        "PRICE_SERVICE_PORT" => Some(port.to_string()),
        _ => None,
    };
    let service = PriceService::from_env_with(env).expect("address").with_timeout(Duration::from_secs(5));
    let e = service.get_price(Uuid::from_u128(1), instant("2026-12-01T17:00:00Z"), &[]).await.unwrap_err();
    assert!(matches!(e, PriceServiceError::ServiceUnavailable { .. }), "{e:?}");
    assert!(e.to_string().contains(&format!("127.0.0.1:{port}")), "{e}");
}
