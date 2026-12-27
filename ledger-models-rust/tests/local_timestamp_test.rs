//! LM-707: the LocalTimestampProto helpers, driven by the shared cases in
//! test-fixtures/golden/lm-707.json (also read by Java
//! LocalTimestampsGoldenTest, Python test_local_timestamp.py and JS
//! localTimestamp.test.ts). The round trip runs through the new writer,
//! `from_instant`. A missing fixture fails; it is never skipped. The host
//! zone is checked by a source scan only: setting TZ races with parallel
//! tests.
//!
//! LM-713: the stamp cases in test-fixtures/golden/lm-713.json, both ways
//! through `to_instant` and `from_instant`. The legacy decoder is deprecated
//! but still public: its tests allow the deprecation.

use chrono::{DateTime, NaiveDate, NaiveDateTime, Offset, TimeZone, Utc};
use chrono_tz::Tz;
use ledger_models::fintekkers::models::util::LocalTimestampProto;
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
#[allow(deprecated)]
use ledger_models::fintekkers::wrappers::models::utils::local_timestamp::{
    date_in, decode_legacy_utc_midnight, end_of_day, from_instant, to_instant,
};
use prost::Message;
use prost_types::Timestamp;
use serde_json::Value;
use std::collections::BTreeSet;

fn fixture() -> Value {
    let path = format!("{}/../test-fixtures/golden/lm-707.json", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn cases(key: &str) -> Vec<Value> {
    fixture()[key].as_array().unwrap_or_else(|| panic!("no {key} array")).clone()
}

fn count(key: &str) -> usize {
    fixture()[key].as_u64().unwrap_or_else(|| panic!("no {key}")) as usize
}

fn text<'a>(case: &'a Value, key: &str) -> &'a str {
    case[key].as_str().unwrap_or_else(|| panic!("{}: no {key}", case["id"]))
}

fn instant(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s).unwrap_or_else(|e| panic!("{s}: {e}")).with_timezone(&Utc)
}

fn date(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap_or_else(|e| panic!("{s}: {e}"))
}

fn proto(case: &Value) -> LocalTimestampProto {
    LocalTimestampProto {
        timestamp: case["timestamp"].as_str().map(|s| {
            let i = instant(s);
            Timestamp { seconds: i.timestamp(), nanos: i.timestamp_subsec_nanos() as i32 }
        }),
        time_zone: text(case, "time_zone").to_string(),
    }
}

fn field_of(result: Result<impl std::fmt::Debug, Error>, id: &str) -> String {
    match result {
        Err(Error::Validation(v)) => v[0].field.clone(),
        other => panic!("{id}: expected Error::Validation, got {other:?}"),
    }
}

#[test]
fn fixture_has_every_case_and_required_id() {
    assert_eq!(cases("moments").len(), count("moment_case_count"));
    assert_eq!(cases("legacy").len(), count("legacy_case_count"));
    assert_eq!(cases("end_of_day").len(), count("end_of_day_case_count"));
    assert_eq!(cases("errors").len(), count("error_case_count"));
    let ids: BTreeSet<String> = cases("moments").iter().map(|c| text(c, "id").to_string()).collect();
    for id in cases("required_moment_ids") {
        let id = id.as_str().unwrap();
        assert!(ids.contains(id), "missing moment case {id}");
    }
}

#[test]
fn moments_give_the_instant_date_and_round_trip_through_from_instant() {
    let mut ran = 0;
    for case in cases("moments") {
        let id = text(&case, "id");
        let p = proto(&case);
        let moment = to_instant(&p).unwrap_or_else(|e| panic!("{id}: {e}"));
        assert_eq!(moment, instant(text(&case, "expected_instant")), "{id}");
        assert_eq!(date_in(&p).unwrap(), date(text(&case, "expected_date")), "{id}");
        let back = from_instant(moment, &p.time_zone).unwrap_or_else(|e| panic!("{id}: {e}"));
        assert_eq!(back.timestamp, p.timestamp, "{id}");
        assert_eq!(back.time_zone, p.time_zone, "{id}");
        assert_eq!(back.encode_to_vec(), p.encode_to_vec(), "{id}");
        ran += 1;
    }
    assert_eq!(ran, count("moment_case_count"));
}

#[test]
#[allow(deprecated)]
fn legacy_decoder_reads_the_utc_wall_clock_in_the_zone() {
    let mut ran = 0;
    for case in cases("legacy") {
        let id = text(&case, "id");
        let got = decode_legacy_utc_midnight(&proto(&case)).unwrap_or_else(|e| panic!("{id}: {e}"));
        assert_eq!(got, instant(text(&case, "expected_instant")), "{id}");
        ran += 1;
    }
    assert_eq!(ran, count("legacy_case_count"));
}

#[test]
fn end_of_day_is_the_next_local_midnight_minus_one_millisecond() {
    let mut ran = 0;
    for case in cases("end_of_day") {
        let id = text(&case, "id");
        let got = end_of_day(date(text(&case, "date")), text(&case, "time_zone"))
            .unwrap_or_else(|e| panic!("{id}: {e}"));
        assert_eq!(got, instant(text(&case, "expected")), "{id}");
        assert_eq!(got.timestamp_subsec_nanos(), 999_000_000, "{id}");
        ran += 1;
    }
    assert_eq!(ran, count("end_of_day_case_count"));
}

#[test]
#[allow(deprecated)]
fn error_cases_raise_the_typed_error_naming_the_field() {
    let mut ran = 0;
    for case in cases("errors") {
        let id = text(&case, "id");
        let field = text(&case, "field");
        let zone = text(&case, "time_zone");
        let p = proto(&case);
        let calls = case["calls"].as_array().unwrap();
        assert!(!calls.is_empty(), "{id}");
        for call in calls {
            let name = call.as_str().unwrap();
            let got = match name {
                "toInstant" => field_of(to_instant(&p), id),
                "fromInstant" => field_of(from_instant(instant("2026-12-24T15:00:00Z"), zone), id),
                "dateIn" => field_of(date_in(&p), id),
                "endOfDay" => field_of(end_of_day(date("2026-12-24"), zone), id),
                "decodeLegacyUtcMidnight" => field_of(decode_legacy_utc_midnight(&p), id),
                other => panic!("{id}: unknown call {other}"),
            };
            assert_eq!(got, field, "{id} {name}");
        }
        ran += 1;
    }
    assert_eq!(ran, count("error_case_count"));
}

#[test]
fn a_helper_error_can_be_relabelled() {
    let err = to_instant(&LocalTimestampProto { timestamp: None, time_zone: "UTC".into() })
        .unwrap_err()
        .in_field("price.as_of");
    assert_eq!(err.violations()[0].field, "price.as_of.local_timestamp.timestamp");
}

/// The source without `//` comments.
fn code(source: &str) -> String {
    source.lines().map(|l| l.split("//").next().unwrap_or("")).collect::<Vec<_>>().join("\n")
}

#[test]
fn helper_never_reads_the_host_zone() {
    let path = format!(
        "{}/fintekkers/wrappers/models/utils/local_timestamp.rs",
        env!("CARGO_MANIFEST_DIR")
    );
    let source = code(&std::fs::read_to_string(&path).unwrap());
    for banned in ["chrono::Local", "Local::", "Local}", "Local,", "iana_time_zone", "SystemTime", "Utc::now"] {
        assert!(!source.contains(banned), "local_timestamp.rs uses {banned}");
    }
}

fn lm713() -> Value {
    let path = format!("{}/../test-fixtures/golden/lm-713.json", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("LM-713 golden fixture missing: read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

#[test]
fn lm713_stamps_read_as_their_local_wall_clock_and_write_back() {
    let f = lm713();
    let stamps = f["stamps"].as_array().expect("no stamps array");
    assert_eq!(stamps.len() as u64, f["stamp_case_count"].as_u64().expect("no stamp_case_count"));
    for case in stamps {
        let id = text(case, "id");
        let label = text(case, "time_zone");
        let p = LocalTimestampProto {
            timestamp: Some(Timestamp {
                seconds: case["seconds"].as_i64().unwrap(),
                nanos: case["nanos"].as_i64().unwrap() as i32,
            }),
            time_zone: label.to_string(),
        };
        assert_eq!(p, proto(case), "{id}");
        let tz: Tz = if label == "Z" { chrono_tz::UTC } else { label.parse().unwrap() };
        let local_wall = NaiveDateTime::parse_from_str(text(case, "local"), "%Y-%m-%dT%H:%M:%S")
            .unwrap_or_else(|e| panic!("{id}: {e}"));

        let local = to_instant(&p).unwrap_or_else(|e| panic!("{id}: {e}")).with_timezone(&tz);
        assert_eq!(local.naive_local(), local_wall, "{id}");
        assert_eq!(local.offset().fix().to_string(), text(case, "offset"), "{id}");
        assert_eq!(date_in(&p).unwrap(), date(text(case, "expected_date")), "{id}");

        let moment = tz.from_local_datetime(&local_wall).single().unwrap().with_timezone(&Utc);
        assert_eq!(from_instant(moment, label).unwrap_or_else(|e| panic!("{id}: {e}")), p, "{id}");
    }
}
