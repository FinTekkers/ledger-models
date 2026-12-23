//! LM-646: settlement status accessors and the LM-645 settlement rules. The
//! same fixture (test-fixtures/transaction-settlement/cases.json) runs in
//! Java, Python and JS; Java's TransactionSettlementRulesTest checks it
//! against the reference first.

use chrono::NaiveDate;
use ledger_models::fintekkers::models::position::PositionStatusProto;
use ledger_models::fintekkers::models::price::{PriceProto, PriceTypeProto};
use ledger_models::fintekkers::models::security::{ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::models::transaction::{TransactionProto, TransactionTypeProto};
use ledger_models::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, UuidProto};
use ledger_models::fintekkers::requests::util::errors::FieldViolationProto;
use ledger_models::fintekkers::wrappers::models::transaction::{
    require_valid_transition, validate_transaction, validate_transition, SettlementStatus, TransactionWrapper,
    SETTLED_TO_PENDING, SETTLEMENT_STATUS, SETTLEMENT_STATUS_ON_LINK,
};
use ledger_models::fintekkers::wrappers::models::transaction_type::transaction_direction;
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use ledger_models::fintekkers::wrappers::util::link_cache;
use prost::Message;
use prost_types::Timestamp;
use serde_json::Value;
use std::collections::BTreeSet;
use uuid::Uuid;

/// The same lists as Java TransactionSettlementRulesTest: a case deleted from the fixture fails here too.
const VALIDATE_CASES: &[&str] = &[
    "pending_without_settlement_date", "settled_without_settlement_date",
    "pending_with_settlement_date", "settled_with_settlement_date",
    "unset_status_without_settlement_date", "unspecified_without_settlement_date",
    "unrecognised_status_without_settlement_date", "fee_on_non_cash", "fee_on_cash", "fee_on_link_security",
    "unknown_price_and_pending_without_settlement_date", "fee_on_non_cash_settled_without_settlement_date",    "pending_dividend_deposit_without_settlement_date", "settled_dividend_deposit_without_settlement_date",
    "pending_deposit_without_dividend_id_without_settlement_date",
];
const TRANSITION_CASES: &[&str] = &[
    "pending_date_change", "pending_to_settled", "settled_to_pending", "cancelled_settled_to_pending",
    "cancelled_pending_uncancel", "cancelled_pending_to_settled", "cancelled_unspecified_uncancel",
    "cancelled_uncancel_and_status_change", "pending_to_unspecified", "settled_to_unspecified",
    "pending_to_unrecognised", "unrecognised_to_settled", "unspecified_to_pending", "unspecified_to_settled",
    "settled_to_cancelled", "next_without_uuid_uses_prior_uuid", "no_uuid_settled_to_pending",
];

fn repo_path(rel: &str) -> String {
    format!("{}/../{rel}", env!("CARGO_MANIFEST_DIR"))
}

fn section(name: &str) -> Vec<Value> {
    let path = repo_path("test-fixtures/transaction-settlement/cases.json");
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let root: Value = serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"));
    root[name].as_array().unwrap_or_else(|| panic!("{name} array")).clone()
}

fn case(section_name: &str, name: &str) -> Value {
    section(section_name).into_iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no case {name}"))
}

/// A name goes through the generated enum; one it does not have is an error, never Unspecified.
fn status(v: &Value) -> Result<i32, String> {
    match v {
        Value::Number(n) => Ok(n.as_i64().ok_or("status number")? as i32),
        Value::String(s) => SettlementStatus::from_str_name(s)
            .map(|st| st as i32)
            .ok_or_else(|| format!("unknown SettlementStatusProto name: {s}")),
        other => Err(format!("bad status {other}")),
    }
}

fn uuid(s: &str) -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str(s).expect("uuid").as_bytes().to_vec() }
}

fn local_date(s: &str) -> LocalDateProto {
    let d = NaiveDate::parse_from_str(s, "%Y-%m-%d").expect("date");
    use chrono::Datelike;
    LocalDateProto { year: d.year() as u32, month: d.month(), day: d.day() }
}

fn common(t: &Value) -> TransactionProto {
    TransactionProto {
        uuid: t["uuid"].as_str().map(uuid),
        settlement_status: t.get("settlement_status").map_or(0, |s| status(s).expect("status")),
        settlement_date: t["settlement_date"].as_str().map(local_date),
        ..Default::default()
    }
}

fn transaction(t: &Value) -> TransactionProto {
    let mut p = common(t);
    if let Some(name) = t["transaction_type"].as_str() {
        p.transaction_type = TransactionTypeProto::from_str_name(name).expect("transaction_type") as i32;
    }
    if let Some(s) = t.get("security") {
        p.security = Some(SecurityProto {
            uuid: s["uuid"].as_str().map(uuid),
            is_link: s["link"].as_bool() == Some(true),
            product_type: s["product_type"]
                .as_str()
                .map_or(0, |n| ProductTypeProto::from_str_name(n).expect("product_type") as i32),
            ..Default::default()
        });
    }
    if let Some(pr) = t.get("price") {
        p.price = Some(PriceProto {
            uuid: pr["uuid"].as_str().map(uuid),
            price_type: PriceTypeProto::from_str_name(pr["price_type"].as_str().expect("price_type name"))
                .expect("price_type") as i32,
            ..Default::default()
        });
    }
    p.dividend_id = t["dividend_id"].as_str().map(uuid);
    p
}

fn state(t: &Value) -> TransactionProto {
    TransactionProto {
        transaction_type: TransactionTypeProto::Buy as i32,
        is_cancelled: t["is_cancelled"].as_bool() == Some(true),
        ..common(t)
    }
}

fn assert_violations(name: &str, want: &Value, actual: &[FieldViolationProto]) {
    let want = want.as_array().expect("violations array");
    let fields: Vec<&str> = actual.iter().map(|v| v.field.as_str()).collect();
    let want_fields: Vec<&str> = want.iter().map(|w| w["field"].as_str().expect("field")).collect();
    assert_eq!(fields, want_fields, "{name}");
    for (w, got) in want.iter().zip(actual) {
        assert_eq!(got.message, w["message"].as_str().expect("message"), "{name}");
        match w["object_id"].as_str() {
            None => assert!(got.object_id.is_none(), "{name}"),
            Some(id) => assert_eq!(got.object_id.as_ref(), Some(&uuid(id)), "{name}"),
        }
    }
}

fn names(cases: &[Value]) -> BTreeSet<String> {
    cases.iter().map(|c| c["name"].as_str().expect("name").to_string()).collect()
}

// ---- fixture integrity ----

#[test]
fn fixture_has_every_case() {
    let validate = section("validate");
    let transitions = section("transitions");
    assert_eq!(names(&validate).len(), validate.len(), "validate names must be unique");
    assert_eq!(names(&transitions).len(), transitions.len(), "transition names must be unique");
    assert_eq!(names(&validate), VALIDATE_CASES.iter().map(|s| s.to_string()).collect());
    assert_eq!(names(&transitions), TRANSITION_CASES.iter().map(|s| s.to_string()).collect());
}

#[test]
fn unknown_status_name_fails_loudly() {
    assert_eq!(status(&Value::from("SETTLED")), Ok(SettlementStatus::Settled as i32));
    assert!(status(&Value::from("SETLED")).is_err());
}

// ---- metrics 3 and 4: the same violations as Java ----

#[test]
fn validate_matches_java_case_for_case() {
    for name in VALIDATE_CASES {
        let c = case("validate", name);
        assert_violations(name, &c["violations"], &validate_transaction(&transaction(&c["transaction"])));
    }
}

#[test]
fn validate_transition_matches_java_case_for_case() {
    for name in TRANSITION_CASES {
        let c = case("transitions", name);
        assert_violations(name, &c["violations"], &validate_transition(&state(&c["prior"]), &state(&c["next"])));
    }
}

#[test]
fn require_valid_transition_is_a_validation_error_on_a_refused_move_only() {
    let refused = case("transitions", "settled_to_pending");
    match require_valid_transition(&state(&refused["prior"]), &state(&refused["next"])) {
        Err(Error::Validation(v)) => {
            assert_eq!(v[0].field, SETTLEMENT_STATUS);
            assert_eq!(v[0].message, SETTLED_TO_PENDING);
        }
        other => panic!("expected Error::Validation, got {other:?}"),
    }
    let allowed = case("transitions", "pending_to_settled");
    assert!(require_valid_transition(&state(&allowed["prior"]), &state(&allowed["next"])).is_ok());
}

// ---- metric 1: typed status getter and setter ----

fn as_of() -> LocalTimestampProto {
    LocalTimestampProto { timestamp: Some(Timestamp { seconds: 1_700_000_000, nanos: 0 }), time_zone: "UTC".into() }
}

fn new_transaction() -> TransactionWrapper {
    TransactionWrapper::new(TransactionProto {
        uuid: Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() }),
        as_of: Some(as_of()),
        transaction_type: TransactionTypeProto::Buy as i32,
        ..Default::default()
    })
}

#[test]
fn new_transaction_reads_unspecified_then_each_set_value() {
    let mut t = new_transaction();
    let unset: SettlementStatus = t.settlement_status();
    assert_eq!(unset, SettlementStatus::Unspecified);
    t.set_settlement_status(SettlementStatus::Pending).expect("not a link");
    assert_eq!(t.settlement_status(), SettlementStatus::Pending);
    t.set_settlement_status(SettlementStatus::Settled).expect("not a link");
    assert_eq!(t.settlement_status(), SettlementStatus::Settled);
}

#[test]
fn set_settlement_status_updates_the_cash_child_only() {
    let mut proto = new_transaction().as_ref().clone();
    let child = |transaction_type: TransactionTypeProto, product_type: ProductTypeProto| TransactionProto {
        transaction_type: transaction_type as i32,
        security: Some(SecurityProto { product_type: product_type as i32, ..Default::default() }),
        ..Default::default()
    };
    proto.child_transactions = vec![
        child(TransactionTypeProto::Withdrawal, ProductTypeProto::Currency),
        child(TransactionTypeProto::Maturation, ProductTypeProto::TreasuryNote),
    ];
    let mut t = TransactionWrapper::new(proto);
    t.set_settlement_status(SettlementStatus::Pending).expect("not a link");
    assert_eq!(t.as_ref().child_transactions[0].settlement_status, SettlementStatus::Pending as i32);
    assert_eq!(t.as_ref().child_transactions[1].settlement_status, SettlementStatus::Unspecified as i32);
}

#[test]
fn unrecognised_wire_number_reads_as_unspecified() {
    // Wrapper difference: Rust reads Unspecified; Python and JS return 99, Java UNRECOGNIZED.
    let mut proto = new_transaction().as_ref().clone();
    proto.settlement_status = 99;
    let t = TransactionWrapper::new(proto);
    assert_eq!(t.settlement_status(), SettlementStatus::Unspecified);
    assert_eq!(t.as_ref().settlement_status, 99);
}

#[test]
fn setter_on_a_link_is_refused_and_other_wrappers_keep_their_status() {
    // Fresh uuid → targeted evict at end; never .clear() (parallel tests).
    let id = Uuid::new_v4();
    let full = TransactionProto {
        uuid: Some(UuidProto { raw_uuid: id.as_bytes().to_vec() }),
        as_of: Some(as_of()),
        settlement_status: SettlementStatus::Pending as i32,
        ..Default::default()
    };
    link_cache::transaction().put(id, full, Some(as_of()));
    let stub = || {
        TransactionWrapper::new(TransactionProto {
            uuid: Some(UuidProto { raw_uuid: id.as_bytes().to_vec() }),
            as_of: Some(as_of()),
            is_link: true,
            ..Default::default()
        })
    };

    let mut first = stub();
    let second = stub();
    assert_eq!(first.settlement_status(), SettlementStatus::Pending); // hydrated
    let mut unhydrated = stub();
    for wrapper in [&mut first, &mut unhydrated] {
        match wrapper.set_settlement_status(SettlementStatus::Settled) {
            Err(Error::Validation(v)) => {
                assert_eq!(v.len(), 1);
                assert_eq!(v[0].field, SETTLEMENT_STATUS);
                assert_eq!(v[0].message, SETTLEMENT_STATUS_ON_LINK);
                assert_eq!(v[0].object_id, Some(UuidProto { raw_uuid: id.as_bytes().to_vec() }));
            }
            other => panic!("expected Error::Validation, got {other:?}"),
        }
    }
    assert_eq!(first.settlement_status(), SettlementStatus::Pending);
    assert_eq!(second.settlement_status(), SettlementStatus::Pending);
    assert_eq!(first.as_ref().settlement_status, 0, "the stub carries no status");
    link_cache::transaction().evict(id);
}

// ---- metric 2: typed settlement date getter ----

#[test]
fn settlement_date_reads_back_and_unset_is_none() {
    let t = new_transaction();
    assert!(matches!(t.try_settlement_date(), Ok(None)));
    let mut proto = t.as_ref().clone();
    proto.settlement_date = Some(LocalDateProto { year: 2026, month: 12, day: 24 });
    let got: Option<NaiveDate> = TransactionWrapper::new(proto).try_settlement_date().expect("valid date");
    assert_eq!(got, NaiveDate::from_ymd_opt(2026, 12, 24));
}

// ---- metric 5 and the UNKNOWN difference ----

#[test]
fn fee_direction_is_minus_one_and_unknown_is_none() {
    assert_eq!(transaction_direction(TransactionTypeProto::Fee), Some(-1));
    // Wrapper difference: Rust gives None; Python raises, JS throws, Java returns null.
    assert_eq!(transaction_direction(TransactionTypeProto::Unknown), None);
}

// ---- guardrails ----

#[test]
fn position_status_default_unchanged() {
    assert_eq!(new_transaction().position_status_i32(), PositionStatusProto::Unknown as i32);
}

#[test]
fn pre_lm644_bytes_read_and_write_unchanged() {
    let path = repo_path("test-fixtures/transaction-children/valid_buy.bin");
    let raw = std::fs::read(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let t = TransactionWrapper::new(TransactionProto::decode(raw.as_slice()).expect("decode"));
    assert_eq!(t.settlement_status(), SettlementStatus::Unspecified);
    assert!(matches!(t.try_settlement_date(), Ok(None)));
    assert_eq!(t.as_ref().encode_to_vec(), raw);
}
