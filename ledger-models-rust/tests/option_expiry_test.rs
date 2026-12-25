//! LM-687: the option expiry rule and the trade-after-expiry transaction
//! rule, driven by the shared cases in test-fixtures/golden/lm-687.json (also
//! read by Java OptionExpiryTest, Python test_option_expiry.py and JS
//! option_expiry.test.ts, so every language returns the same states). A
//! missing fixture fails; it is never skipped. No store or client is built:
//! the rule is pure.

mod common;
use common::decimal;

use chrono::{Datelike, NaiveDate};
use ledger_models::fintekkers::models::security::option_details_proto::{ExerciseStyle, OptionType, SettlementType};
use ledger_models::fintekkers::models::security::security_proto::NonBondDetails;
use ledger_models::fintekkers::models::security::{EquityDetailsProto, OptionDetailsProto, ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::models::transaction::{TransactionProto, TransactionTypeProto};
use ledger_models::fintekkers::models::util::{LocalDateProto, UuidProto};
use ledger_models::fintekkers::wrappers::models::option_expiry::{
    classify, LotDirection, OptionExpiryError, OptionExpiryResult, OptionExpiryState,
};
use ledger_models::fintekkers::wrappers::models::transaction::{
    validate_transaction, OPTION_TRADE_AFTER_EXPIRY, TRADE_AFTER_EXPIRY, TRADE_DATE,
};
use prost::Message;
use rust_decimal::Decimal;
use serde_json::Value;
use std::collections::BTreeSet;
use std::str::FromStr;
use uuid::Uuid;

fn fixture() -> Value {
    let path = format!("{}/../test-fixtures/golden/lm-687.json", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn uuid_proto(text: &str) -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str(text).unwrap().as_bytes().to_vec() }
}

fn date(text: &str) -> LocalDateProto {
    let parts: Vec<u32> = text.split('-').map(|p| p.parse().unwrap()).collect();
    LocalDateProto { year: parts[0], month: parts[1], day: parts[2] }
}

/// A fixture decimal: a JSON string, never a JSON number.
fn decimal_text<'a>(id: &str, value: &'a Value) -> &'a str {
    value.as_str().unwrap_or_else(|| panic!("{id}: decimal must be a JSON string, got {value}"))
}

fn option(fixture: &Value, c: &Value) -> OptionDetailsProto {
    let id = c["id"].as_str().unwrap();
    let mut spec = fixture["base_option"].as_object().expect("base_option").clone();
    if let Some(overrides) = c.get("option").and_then(Value::as_object) {
        for (key, value) in overrides {
            spec.insert(key.clone(), value.clone());
        }
    }
    let s = |key: &str| spec[key].as_str();
    let dec = |key: &str| (!spec[key].is_null()).then(|| decimal(decimal_text(id, &spec[key])));
    OptionDetailsProto {
        option_type: OptionType::from_str_name(s("option_type").unwrap()).expect("option_type") as i32,
        strike: dec("strike"),
        expiry_date: s("expiry_date").map(date),
        exercise_style: ExerciseStyle::from_str_name(s("exercise_style").unwrap()).expect("exercise_style") as i32,
        multiplier: dec("multiplier"),
        settlement_type: SettlementType::from_str_name(s("settlement_type").unwrap()).expect("settlement_type") as i32,
        underlier: Some(Box::new(SecurityProto {
            is_link: true,
            uuid: Some(uuid_proto(s("underlier").unwrap())),
            ..Default::default()
        })),
        root_symbol: s("root_symbol").unwrap().to_string(),
        underlier_product_type: ProductTypeProto::from_str_name(s("underlier_product_type").unwrap())
            .expect("underlier_product_type") as i32,
    }
}

fn run_classify(fixture: &Value, c: &Value) -> Result<OptionExpiryResult, OptionExpiryError> {
    let id = c["id"].as_str().unwrap();
    let close = (!c["close"].is_null()).then(|| Decimal::from_str(decimal_text(id, &c["close"])).unwrap());
    let direction = match c["direction"].as_str().unwrap() {
        "LONG" => LotDirection::Long,
        "SHORT" => LotDirection::Short,
        other => panic!("{id}: unknown direction {other}"),
    };
    classify(&option(fixture, c), direction, close, c["event_recorded"].as_bool().unwrap())
}

#[test]
fn classify_matches_every_shared_case() {
    let fixture = fixture();
    let cases = fixture["classify"].as_array().expect("classify");
    for c in cases {
        let id = c["id"].as_str().unwrap();
        let name = c["expected"]["state"].as_str().unwrap();
        let state = OptionExpiryState::from_str_name(name).unwrap_or_else(|| panic!("{id}: unknown state {name}"));
        let expiry = date(c["expected"]["expiry_date"].as_str().unwrap());
        let result = run_classify(&fixture, c).unwrap_or_else(|e| panic!("{id}: {e}"));
        assert_eq!(result.state, state, "{id}");
        assert_eq!(
            (result.expiry_date.year() as u32, result.expiry_date.month(), result.expiry_date.day()),
            (expiry.year, expiry.month, expiry.day),
            "{id}"
        );
    }
    assert!(!cases.is_empty());
    assert_eq!(cases.len() as u64, fixture["classify_case_count"].as_u64().unwrap());
}

#[test]
fn classify_errors_are_typed_and_name_the_field() {
    let fixture = fixture();
    let cases = fixture["classify_errors"].as_array().expect("classify_errors");
    for c in cases {
        let id = c["id"].as_str().unwrap();
        let field = c["field"].as_str().unwrap();
        let error = run_classify(&fixture, c).expect_err(id);
        assert_eq!(error.field(), field, "{id}");
        assert!(error.to_string().starts_with(field), "{id}: {error}");
    }
    assert!(!cases.is_empty());
    assert_eq!(cases.len() as u64, fixture["classify_error_case_count"].as_u64().unwrap());
}

#[test]
fn every_state_has_a_shared_case() {
    let fixture = fixture();
    let seen: BTreeSet<&str> =
        fixture["classify"].as_array().unwrap().iter().map(|c| c["expected"]["state"].as_str().unwrap()).collect();
    for state in [
        OptionExpiryState::EventRecorded,
        OptionExpiryState::OutOfTheMoney,
        OptionExpiryState::InTheMoney,
        OptionExpiryState::CloseMissing,
    ] {
        assert!(seen.contains(state.as_str_name()), "{}", state.as_str_name());
    }
}

#[test]
fn result_expiry_is_a_calendar_date() {
    let fixture = fixture();
    let result = run_classify(&fixture, &fixture["classify"][0]).unwrap();
    assert_eq!(result.expiry_date, NaiveDate::from_ymd_opt(2026, 10, 16).unwrap());
}

fn security(fixture: &Value, c: &Value) -> SecurityProto {
    let mut proto = SecurityProto {
        uuid: Some(uuid_proto(fixture["security_uuid"].as_str().unwrap())),
        ..Default::default()
    };
    match c["security"].as_str().unwrap() {
        "option" => {
            proto.product_type = ProductTypeProto::EquityVanilla as i32;
            proto.non_bond_details = Some(NonBondDetails::OptionDetails(Box::new(option(fixture, c))));
        }
        "link" => proto.is_link = true,
        "equity" => {
            proto.product_type = ProductTypeProto::CommonStock as i32;
            proto.non_bond_details = Some(NonBondDetails::EquityDetails(EquityDetailsProto::default()));
        }
        other => panic!("unknown security kind {other}"),
    }
    proto
}

fn transaction(fixture: &Value, c: &Value) -> TransactionProto {
    let proto = TransactionProto {
        uuid: Some(uuid_proto(fixture["transaction_uuid"].as_str().unwrap())),
        transaction_type: TransactionTypeProto::Buy as i32,
        security: Some(security(fixture, c)),
        trade_date: c["trade_date"].as_str().map(date),
        ..Default::default()
    };
    TransactionProto::decode(proto.encode_to_vec().as_slice()).expect("decode")
}

#[test]
fn trade_after_expiry_matches_every_shared_case() {
    let fixture = fixture();
    let cases = fixture["trade_after_expiry"].as_array().expect("trade_after_expiry");
    for c in cases {
        let id = c["id"].as_str().unwrap();
        let expected: Vec<(String, Option<String>, String, String)> = c["violations"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| {
                (
                    v["field"].as_str().unwrap().to_string(),
                    v["object_id"].as_str().map(str::to_string),
                    v["message"].as_str().unwrap().to_string(),
                    v["code"].as_str().unwrap().to_string(),
                )
            })
            .collect();
        let actual: Vec<(String, Option<String>, String, String)> = validate_transaction(&transaction(&fixture, c))
            .into_iter()
            .map(|v| {
                let object_id =
                    v.object_id.as_ref().map(|u| Uuid::from_slice(&u.raw_uuid).unwrap().to_string());
                (v.field, object_id, v.message, v.code)
            })
            .collect();
        assert_eq!(actual, expected, "{id}");
    }
    assert!(!cases.is_empty());
    assert_eq!(cases.len() as u64, fixture["trade_after_expiry_case_count"].as_u64().unwrap());
}

#[test]
fn shared_constants() {
    assert_eq!(TRADE_DATE, "trade_date");
    assert_eq!(TRADE_AFTER_EXPIRY, "trade_date is after the option's expiry_date");
    assert_eq!(OPTION_TRADE_AFTER_EXPIRY, "OPTION_TRADE_AFTER_EXPIRY");
}
