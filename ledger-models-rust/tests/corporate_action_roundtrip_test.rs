//! LM-591: Dividend, Split and the corporate-action requests round-trip
//! unchanged, from the shared golden cases. Parity with Java
//! CorporateActionRoundTripTest, Python test_corporate_action.py and JS
//! corporate-action-roundtrip.test.ts.
//!
//! Cases live in ledger-models-protos/fixtures/corporate_action_golden_cases.json.
//! Tolerance is zero: decimals by canonical string with scale kept, dates by
//! day, as_of by seconds, nanos and time zone; unset stays unset.

mod common;
use common::{decimal, Canonical};

use chrono::{Datelike, NaiveDate};
use ledger_models::fintekkers::models::security::corporate_action::{
    DividendProto, DividendTaxSplitProto, DividendTaxSplitStatusProto, DividendTaxTypeProto, DividendTypeProto,
    SplitProto,
};
use ledger_models::fintekkers::models::security::SecurityProto;
use ledger_models::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, ObjectTypeProto, UuidProto};
use ledger_models::fintekkers::requests::security::{
    CreateCorporateActionsRequestProto, CreateCorporateActionsResponseProto, QueryCorporateActionsRequestProto,
    QueryCorporateActionsResponseProto,
};
use ledger_models::fintekkers::requests::util::errors::{ErrorCode, Message as DetailMessage, SummaryProto, WarningProto};
use ledger_models::fintekkers::requests::util::RequestOperationTypeProto;
use ledger_models::fintekkers::wrappers::models::corporate_action::{Dividend, Split};
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use ledger_models::fintekkers::wrappers::util::object_types::{read_type, read_version, stamp_own, SCHEMA_VERSION};
use prost::Message;
use serde_json::Value;
use uuid::Uuid;

fn fixture() -> Value {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/corporate_action_golden_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn str_of<'a>(v: &'a Value, key: &str) -> Option<&'a str> {
    v[key].as_str()
}

fn uuid_of(f: &Value, name_or_id: &str) -> Uuid {
    let id = f["securities"][name_or_id].as_str().unwrap_or(name_or_id);
    Uuid::parse_str(id).unwrap_or_else(|e| panic!("{id}: {e}"))
}

fn uuid_proto(u: Uuid) -> UuidProto {
    UuidProto { raw_uuid: u.as_bytes().to_vec() }
}

fn naive(text: &str) -> NaiveDate {
    NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap_or_else(|e| panic!("{text}: {e}"))
}

fn date(text: &str) -> LocalDateProto {
    let d = naive(text);
    LocalDateProto { year: d.year() as u32, month: d.month(), day: d.day() }
}

fn as_of(spec: &Value) -> LocalTimestampProto {
    LocalTimestampProto {
        timestamp: Some(prost_types::Timestamp {
            seconds: spec["seconds"].as_i64().unwrap(),
            nanos: spec["nanos"].as_i64().unwrap() as i32,
        }),
        time_zone: spec["time_zone"].as_str().unwrap().to_string(),
    }
}

fn currency(f: &Value, name: &str) -> SecurityProto {
    SecurityProto { is_link: true, uuid: Some(uuid_proto(uuid_of(f, name))), ..Default::default() }
}

fn dividend(f: &Value, name: &str) -> Dividend {
    let c = &f["dividends"][name];
    Dividend::from_proto(DividendProto {
        uuid: Some(uuid_proto(Uuid::parse_str(c["uuid"].as_str().unwrap()).unwrap())),
        as_of: Some(as_of(&c["as_of"])),
        security_id: Some(uuid_proto(uuid_of(f, c["security_id"].as_str().unwrap()))),
        ex_date: Some(date(c["ex_date"].as_str().unwrap())),
        record_date: str_of(c, "record_date").map(date),
        pay_date: str_of(c, "pay_date").map(date),
        amount: Some(decimal(c["amount"].as_str().unwrap())),
        settlement_currency: Some(currency(f, c["settlement_currency"].as_str().unwrap())),
        dividend_type: DividendTypeProto::from_str_name(c["dividend_type"].as_str().unwrap()).unwrap() as i32,
        ..Default::default()
    })
}

fn split(f: &Value, name: &str) -> Split {
    let c = &f["splits"][name];
    Split::from_proto(SplitProto {
        uuid: Some(uuid_proto(Uuid::parse_str(c["uuid"].as_str().unwrap()).unwrap())),
        as_of: Some(as_of(&c["as_of"])),
        security_id: Some(uuid_proto(uuid_of(f, c["security_id"].as_str().unwrap()))),
        ex_date: Some(date(c["ex_date"].as_str().unwrap())),
        from_quantity: Some(decimal(c["from_quantity"].as_str().unwrap())),
        to_quantity: Some(decimal(c["to_quantity"].as_str().unwrap())),
        cash_in_lieu: str_of(c, "cash_in_lieu").map(decimal),
        ..Default::default()
    })
}

fn names(v: &Value) -> Vec<&str> {
    v.as_array().unwrap().iter().map(|n| n.as_str().unwrap()).collect()
}

fn dividends(f: &Value, list: &Value) -> Vec<DividendProto> {
    names(list).into_iter().map(|n| dividend(f, n).to_proto()).collect()
}

fn splits(f: &Value, list: &Value) -> Vec<SplitProto> {
    names(list).into_iter().map(|n| split(f, n).to_proto()).collect()
}

fn create_request(f: &Value) -> CreateCorporateActionsRequestProto {
    let c = &f["create_request"];
    stamp_own(CreateCorporateActionsRequestProto {
        operation_type: RequestOperationTypeProto::from_str_name(c["operation_type"].as_str().unwrap()).unwrap() as i32,
        dividends: dividends(f, &c["dividends"]),
        splits: splits(f, &c["splits"]),
        as_of: Some(as_of(&c["as_of"])),
        ..Default::default()
    })
}

fn create_response(f: &Value) -> CreateCorporateActionsResponseProto {
    let c = &f["create_response"];
    stamp_own(CreateCorporateActionsResponseProto {
        corporate_actions_request: Some(create_request(f)),
        dividends: dividends(f, &c["dividends"]),
        splits: splits(f, &c["splits"]),
        errors_or_warnings: Some(SummaryProto {
            warnings: vec![WarningProto {
                code: ErrorCode::Warning as i32,
                detail: Some(DetailMessage {
                    message_for_user: c["warning"].as_str().unwrap().to_string(),
                    ..Default::default()
                }),
                ..Default::default()
            }],
            ..Default::default()
        }),
        ..Default::default()
    })
}

fn query_request(f: &Value) -> QueryCorporateActionsRequestProto {
    let c = &f["query_request"];
    stamp_own(QueryCorporateActionsRequestProto {
        security_ids: names(&c["security_ids"]).into_iter().map(|s| uuid_proto(uuid_of(f, s))).collect(),
        ex_date_from: Some(date(c["ex_date_from"].as_str().unwrap())),
        ex_date_to: Some(date(c["ex_date_to"].as_str().unwrap())),
        as_of: Some(as_of(&c["as_of"])),
        limit: c["limit"].as_i64().unwrap() as i32,
        page_token: c["page_token"].as_str().unwrap().to_string(),
        ..Default::default()
    })
}

fn query_response(f: &Value) -> QueryCorporateActionsResponseProto {
    let c = &f["query_response"];
    stamp_own(QueryCorporateActionsResponseProto {
        query_request: Some(query_request(f)),
        dividends: dividends(f, &c["dividends"]),
        splits: splits(f, &c["splits"]),
        next_page_token: c["next_page_token"].as_str().unwrap().to_string(),
        ..Default::default()
    })
}

/// message -> bytes -> a new message of the same type.
fn wire<M: Message + Default>(m: &M) -> M {
    M::decode(m.encode_to_vec().as_slice()).expect("decode")
}

fn assert_as_of(ts: &LocalTimestampProto, spec: &Value, what: &str) {
    let t = ts.timestamp.as_ref().expect("timestamp");
    assert_eq!(t.seconds, spec["seconds"].as_i64().unwrap(), "{what}: seconds");
    assert_eq!(t.nanos as i64, spec["nanos"].as_i64().unwrap(), "{what}: nanos");
    assert_eq!(ts.time_zone, spec["time_zone"].as_str().unwrap(), "{what}: time_zone");
}

fn assert_dividend(f: &Value, w: &Dividend, name: &str) {
    let c = &f["dividends"][name];
    let p = w.proto();
    assert_eq!(read_type(p), ObjectTypeProto::ObjectTypeDividend, "{name}");
    assert_eq!(read_version(p), Some(SCHEMA_VERSION), "{name}");
    assert_eq!(w.uuid().unwrap(), Some(Uuid::parse_str(c["uuid"].as_str().unwrap()).unwrap()), "{name}");
    assert_as_of(p.as_of.as_ref().expect("as_of"), &c["as_of"], name);
    assert!(w.as_of().unwrap().is_some(), "{name}");
    assert_eq!(w.security_id().unwrap(), uuid_of(f, c["security_id"].as_str().unwrap()), "{name}");
    assert_eq!(w.ex_date().unwrap(), naive(c["ex_date"].as_str().unwrap()), "{name}");
    assert_eq!(w.record_date().unwrap(), str_of(c, "record_date").map(naive), "{name}");
    assert_eq!(w.pay_date().unwrap(), str_of(c, "pay_date").map(naive), "{name}");
    assert_eq!(p.pay_date.is_some(), str_of(c, "pay_date").is_some(), "{name}: pay_date presence");
    assert_eq!(p.record_date.is_some(), str_of(c, "record_date").is_some(), "{name}: record_date presence");
    assert_eq!(w.amount().unwrap().to_string(), c["amount"].as_str().unwrap(), "{name}");
    assert_eq!(p.amount.as_ref().unwrap().canonical(), c["amount"].as_str().unwrap(), "{name}");
    assert_eq!(w.settlement_currency().unwrap(), &currency(f, c["settlement_currency"].as_str().unwrap()), "{name}");
    assert_eq!(w.dividend_type().as_str_name(), c["dividend_type"].as_str().unwrap(), "{name}");
}

fn assert_split(f: &Value, w: &Split, name: &str) {
    let c = &f["splits"][name];
    let p = w.proto();
    assert_eq!(read_type(p), ObjectTypeProto::ObjectTypeSplit, "{name}");
    assert_eq!(read_version(p), Some(SCHEMA_VERSION), "{name}");
    assert_eq!(w.uuid().unwrap(), Some(Uuid::parse_str(c["uuid"].as_str().unwrap()).unwrap()), "{name}");
    assert_as_of(p.as_of.as_ref().expect("as_of"), &c["as_of"], name);
    assert_eq!(w.security_id().unwrap(), uuid_of(f, c["security_id"].as_str().unwrap()), "{name}");
    assert_eq!(w.ex_date().unwrap(), naive(c["ex_date"].as_str().unwrap()), "{name}");
    assert_eq!(w.from_quantity().unwrap().to_string(), c["from_quantity"].as_str().unwrap(), "{name}");
    assert_eq!(w.to_quantity().unwrap().to_string(), c["to_quantity"].as_str().unwrap(), "{name}");
    assert_eq!(p.cash_in_lieu.is_some(), str_of(c, "cash_in_lieu").is_some(), "{name}: cash_in_lieu presence");
    assert_eq!(w.cash_in_lieu().unwrap().map(|d| d.to_string()).as_deref(), str_of(c, "cash_in_lieu"), "{name}");
}

#[test]
fn dividends_round_trip_every_field() {
    let f = fixture();
    for name in f["dividends"].as_object().unwrap().keys() {
        let original = dividend(&f, name).to_proto();
        let parsed = wire(&original);
        assert_eq!(parsed, original, "{name}");
        assert_dividend(&f, &Dividend::from_proto(parsed), name);
    }
}

#[test]
fn splits_round_trip_every_field() {
    let f = fixture();
    for name in f["splits"].as_object().unwrap().keys() {
        let original = split(&f, name).to_proto();
        let parsed = wire(&original);
        assert_eq!(parsed, original, "{name}");
        assert_split(&f, &Split::from_proto(parsed), name);
    }
}

#[test]
fn special_dividend_pay_date_unset_reads_as_none() {
    let f = fixture();
    let parsed = Dividend::from_proto(wire(&dividend(&f, "dividend_special_pay_date_unset").to_proto()));
    assert!(parsed.proto().pay_date.is_none());
    assert_eq!(parsed.pay_date().unwrap(), None);
    assert_eq!(parsed.record_date().unwrap(), None);
}

#[test]
fn split_ratio_cases_keep_quantities_and_cash_in_lieu() {
    let f = fixture();
    for name in names(&f["ratio_cases"]) {
        let c = &f["splits"][name];
        let parsed = Split::from_proto(wire(&split(&f, name).to_proto()));
        // The quantities as sent: never a computed ratio.
        assert_eq!(parsed.from_quantity().unwrap().to_string(), c["from_quantity"].as_str().unwrap(), "{name}");
        assert_eq!(parsed.to_quantity().unwrap().to_string(), c["to_quantity"].as_str().unwrap(), "{name}");
        match str_of(c, "cash_in_lieu") {
            None => {
                assert!(parsed.proto().cash_in_lieu.is_none(), "{name}");
                assert_eq!(parsed.cash_in_lieu().unwrap(), None, "{name}");
            }
            Some(cash) => assert_eq!(parsed.cash_in_lieu().unwrap().unwrap().to_string(), cash, "{name}"),
        }
    }
}

#[test]
fn decimal_scale_survives() {
    let f = fixture();
    let parsed = Split::from_proto(wire(&split(&f, "split_10_for_1_cash_in_lieu").to_proto()));
    assert_eq!(parsed.to_quantity().unwrap().to_string(), "10.0");
    assert_eq!(parsed.cash_in_lieu().unwrap().unwrap().to_string(), "12.50");
    assert_eq!(parsed.proto().to_quantity.as_ref().unwrap().scale, 1);
    assert_eq!(parsed.proto().cash_in_lieu.as_ref().unwrap().scale, 2);
}

#[test]
fn create_request_round_trips_with_both_knowledge_times() {
    let f = fixture();
    let c = &f["create_request"];
    let original = create_request(&f);
    let parsed = wire(&original);
    assert_eq!(parsed, original);
    assert_eq!(read_type(&parsed), ObjectTypeProto::ObjectTypeCreateCorporateActionsRequest);
    assert_eq!(parsed.operation_type, RequestOperationTypeProto::Create as i32);
    assert_as_of(parsed.as_of.as_ref().unwrap(), &c["as_of"], "request");
    for (p, name) in parsed.dividends.iter().zip(names(&c["dividends"])) {
        assert_dividend(&f, &Dividend::from_proto(p.clone()), name);
        assert_ne!(p.as_of, parsed.as_of, "{name}");
    }
    for (p, name) in parsed.splits.iter().zip(names(&c["splits"])) {
        assert_split(&f, &Split::from_proto(p.clone()), name);
        assert_ne!(p.as_of, parsed.as_of, "{name}");
    }
    assert_eq!(parsed.dividends.len(), names(&c["dividends"]).len());
    assert_eq!(parsed.splits.len(), names(&c["splits"]).len());
}

#[test]
fn create_response_round_trips() {
    let f = fixture();
    let c = &f["create_response"];
    let original = create_response(&f);
    let parsed = wire(&original);
    assert_eq!(parsed, original);
    assert_eq!(read_type(&parsed), ObjectTypeProto::ObjectTypeCreateCorporateActionsResponse);
    assert_eq!(parsed.corporate_actions_request, Some(create_request(&f)));
    assert_eq!(parsed.dividends, dividends(&f, &c["dividends"]));
    assert_eq!(parsed.splits, splits(&f, &c["splits"]));
    let warning = &parsed.errors_or_warnings.as_ref().unwrap().warnings[0];
    assert_eq!(warning.detail.as_ref().unwrap().message_for_user, c["warning"].as_str().unwrap());
}

#[test]
fn query_request_round_trips_every_paging_field() {
    let f = fixture();
    let c = &f["query_request"];
    let original = query_request(&f);
    let parsed = wire(&original);
    assert_eq!(parsed, original);
    assert_eq!(read_type(&parsed), ObjectTypeProto::ObjectTypeQueryCorporateActionsRequest);
    let ids: Vec<Uuid> = parsed.security_ids.iter().map(|u| Uuid::from_slice(&u.raw_uuid).unwrap()).collect();
    let expected: Vec<Uuid> = names(&c["security_ids"]).into_iter().map(|s| uuid_of(&f, s)).collect();
    assert_eq!(ids, expected);
    assert_eq!(parsed.ex_date_from, Some(date(c["ex_date_from"].as_str().unwrap())));
    assert_eq!(parsed.ex_date_to, Some(date(c["ex_date_to"].as_str().unwrap())));
    assert_as_of(parsed.as_of.as_ref().unwrap(), &c["as_of"], "query");
    assert_eq!(parsed.limit as i64, c["limit"].as_i64().unwrap());
    assert_eq!(parsed.page_token, c["page_token"].as_str().unwrap());
}

#[test]
fn query_response_round_trips() {
    let f = fixture();
    let c = &f["query_response"];
    let original = query_response(&f);
    let parsed = wire(&original);
    assert_eq!(parsed, original);
    assert_eq!(read_type(&parsed), ObjectTypeProto::ObjectTypeQueryCorporateActionsResponse);
    assert_eq!(parsed.query_request, Some(query_request(&f)));
    assert_as_of(parsed.query_request.as_ref().unwrap().as_of.as_ref().unwrap(), &f["query_request"]["as_of"], "echo");
    for (p, name) in parsed.dividends.iter().zip(names(&c["dividends"])) {
        assert_dividend(&f, &Dividend::from_proto(p.clone()), name);
    }
    for (p, name) in parsed.splits.iter().zip(names(&c["splits"])) {
        assert_split(&f, &Split::from_proto(p.clone()), name);
    }
    assert_eq!(parsed.next_page_token, c["next_page_token"].as_str().unwrap());
}

#[test]
fn missing_amount_is_a_typed_error_naming_it() {
    let f = fixture();
    let mut proto = dividend(&f, "dividend_regular_with_pay_date").to_proto();
    proto.amount = None;
    match Dividend::from_proto(proto).amount() {
        Err(Error::Validation(v)) => {
            assert_eq!(v.len(), 1);
            assert_eq!(v[0].field, "amount");
            assert!(v[0].object_id.is_some());
        }
        other => panic!("expected Error::Validation naming amount, got {other:?}"),
    }
}

// ---------- LM-676: DividendProto.tax_splits = 17 ----------

fn tax_split(tax_type: DividendTaxTypeProto, per_share: &str, status: DividendTaxSplitStatusProto) -> DividendTaxSplitProto {
    DividendTaxSplitProto {
        tax_type: tax_type as i32,
        amount_per_share: Some(decimal(per_share)),
        status: status as i32,
    }
}

#[test]
fn lm676_tax_splits_round_trip_every_field_in_order() {
    let f = fixture();
    let mut original = dividend(&f, "dividend_regular_with_pay_date").to_proto();
    original.tax_splits = vec![
        tax_split(DividendTaxTypeProto::Qualified, "0.30", DividendTaxSplitStatusProto::Estimated),
        tax_split(DividendTaxTypeProto::ReturnOfCapital, "0.20", DividendTaxSplitStatusProto::Final),
        DividendTaxSplitProto {
            tax_type: DividendTaxTypeProto::Ordinary as i32,
            amount_per_share: Some(decimal("0.00")),
            ..Default::default()
        },
    ];
    let parsed = DividendProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(parsed, original);
    let got: Vec<(DividendTaxTypeProto, String, DividendTaxSplitStatusProto)> = parsed
        .tax_splits
        .iter()
        .map(|s| (s.tax_type(), s.amount_per_share.as_ref().unwrap().canonical(), s.status()))
        .collect();
    assert_eq!(
        got,
        vec![
            (DividendTaxTypeProto::Qualified, "0.30".to_string(), DividendTaxSplitStatusProto::Estimated),
            (DividendTaxTypeProto::ReturnOfCapital, "0.20".to_string(), DividendTaxSplitStatusProto::Final),
            // Unset status reads as unknown, never ESTIMATED or FINAL.
            (DividendTaxTypeProto::Ordinary, "0.00".to_string(), DividendTaxSplitStatusProto::UnknownTaxSplitStatus),
        ]
    );
}

#[test]
fn lm676_empty_tax_splits_decode_as_unknown() {
    let f = fixture();
    let proto = dividend(&f, "dividend_regular_with_pay_date").to_proto();
    let parsed = DividendProto::decode(proto.encode_to_vec().as_slice()).unwrap();
    assert!(parsed.tax_splits.is_empty());
    assert_eq!(DividendTaxSplitProto::default().tax_type(), DividendTaxTypeProto::UnknownDividendTaxType);
    assert_eq!(DividendTaxSplitProto::default().status(), DividendTaxSplitStatusProto::UnknownTaxSplitStatus);
}

#[test]
fn lm676_pre_change_dividend_decodes_unchanged() {
    let path = format!("{}/../ledger-models-protos/fixtures/lm676_pre_change_payloads.json", env!("CARGO_MANIFEST_DIR"));
    let all: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    let c = &all["dividend"];
    let text = c["hex"].as_str().unwrap();
    let bytes: Vec<u8> = (0..text.len()).step_by(2).map(|i| u8::from_str_radix(&text[i..i + 2], 16).unwrap()).collect();
    let parsed = DividendProto::decode(bytes.as_slice()).unwrap();
    assert!(parsed.tax_splits.is_empty());
    assert_eq!(parsed.uuid.as_ref().unwrap().raw_uuid, Uuid::parse_str(c["uuid"].as_str().unwrap()).unwrap().as_bytes());
    assert_eq!(parsed.amount.as_ref().unwrap().canonical(), c["amount"].as_str().unwrap());
    assert_eq!(parsed.encode_to_vec(), bytes);
}
