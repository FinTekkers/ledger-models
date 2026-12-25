//! LM-685: option contract rules and the OSI builder, driven by the shared
//! golden cases in test-fixtures/golden/lm-685.json (also read by Java
//! OptionRulesFixtureTest, Python test_option_rules.py and JS
//! security.optionRules.test.ts, so codes and fields agree in all four
//! languages). Every case goes through bytes and the public
//! `validate_security`. A missing fixture fails; it is never skipped.

mod common;
use common::decimal;

use ledger_models::fintekkers::models::security::option_details_proto::{ExerciseStyle, OptionType, SettlementType};
use ledger_models::fintekkers::models::security::security_proto::NonBondDetails;
use ledger_models::fintekkers::models::security::{
    BondDetailsProto, EquityDetailsProto, IdentifierProto, IdentifierTypeProto, OptionDetailsProto, ProductTypeProto,
    SecurityProto,
};
use ledger_models::fintekkers::models::util::{LocalDateProto, UuidProto};
use ledger_models::fintekkers::requests::util::errors::FieldViolationProto;
use ledger_models::fintekkers::wrappers::models::option_rules::{build_osi_symbol, option_violations, ALL_CODES};
use ledger_models::fintekkers::wrappers::models::product_hierarchy::{active_product_types, is_descendant_of};
use ledger_models::fintekkers::wrappers::models::security::validate_security;
use ledger_models::fintekkers::wrappers::models::utils::decimal::{decode_decimal, encode_decimal, parse_decimal_str};
use prost::Message;
use serde_json::{Map, Value};
use std::collections::BTreeSet;
use uuid::Uuid;

fn fixture_path() -> String {
    format!("{}/../test-fixtures/golden/lm-685.json", env!("CARGO_MANIFEST_DIR"))
}

fn fixture() -> Value {
    let path = fixture_path();
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn uuid_proto(text: &str) -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str(text).unwrap().as_bytes().to_vec() }
}

fn date(text: &str) -> LocalDateProto {
    let parts: Vec<u32> = text.split('-').map(|p| p.parse().unwrap()).collect();
    LocalDateProto { year: parts[0], month: parts[1], day: parts[2], ..Default::default() }
}

fn product_type(name: &str) -> i32 {
    ProductTypeProto::from_str_name(name).unwrap_or_else(|| panic!("no ProductTypeProto {name}")) as i32
}

fn option(spec: &Map<String, Value>) -> OptionDetailsProto {
    let s = |key: &str| spec[key].as_str();
    OptionDetailsProto {
        option_type: OptionType::from_str_name(s("option_type").unwrap()).expect("option_type") as i32,
        strike: s("strike").map(decimal),
        expiry_date: s("expiry_date").map(date),
        exercise_style: ExerciseStyle::from_str_name(s("exercise_style").unwrap()).expect("exercise_style") as i32,
        multiplier: s("multiplier").map(decimal),
        settlement_type: SettlementType::from_str_name(s("settlement_type").unwrap()).expect("settlement_type") as i32,
        underlier: s("underlier").map(|uuid| {
            Box::new(SecurityProto {
                is_link: true,
                uuid: if uuid.is_empty() { None } else { Some(uuid_proto(uuid)) },
                ..Default::default()
            })
        }),
        root_symbol: s("root_symbol").unwrap().to_string(),
        underlier_product_type: product_type(s("underlier_product_type").unwrap()),
    }
}

fn option_security(fixture: &Value, c: &Value) -> SecurityProto {
    let base = &fixture["base"];
    let pick = |key: &str| if c.get(key).is_some() { &c[key] } else { &base[key] };
    let identifiers = pick("identifiers")
        .as_array()
        .expect("identifiers")
        .iter()
        .map(|i| IdentifierProto {
            identifier_type: IdentifierTypeProto::from_str_name(i["type"].as_str().unwrap()).expect("type") as i32,
            identifier_value: i["value"].as_str().unwrap().to_string(),
            ..Default::default()
        })
        .collect();
    let mut proto = SecurityProto {
        uuid: Some(uuid_proto(fixture["security_uuid"].as_str().unwrap())),
        product_type: product_type(pick("product_type").as_str().unwrap()),
        identifiers,
        ..Default::default()
    };
    if c.get("option").map(Value::is_null).unwrap_or(false) {
        return proto;
    }
    let mut spec = base["option"].as_object().expect("base option").clone();
    if let Some(overrides) = c.get("option").and_then(Value::as_object) {
        for (key, value) in overrides {
            spec.insert(key.clone(), value.clone());
        }
    }
    proto.non_bond_details = Some(NonBondDetails::OptionDetails(Box::new(option(&spec))));
    proto
}

fn non_option_security(fixture: &Value, c: &Value) -> SecurityProto {
    let mut proto = SecurityProto {
        uuid: Some(uuid_proto(fixture["security_uuid"].as_str().unwrap())),
        product_type: product_type(c["product_type"].as_str().unwrap()),
        ..Default::default()
    };
    if c["equity"].as_bool().unwrap_or(false) {
        proto.non_bond_details = Some(NonBondDetails::EquityDetails(EquityDetailsProto::default()));
    }
    if let Some(bond) = c.get("bond") {
        let s = |key: &str| bond[key].as_str().unwrap();
        proto.bond_details = Some(BondDetailsProto {
            face_value: Some(decimal(s("face_value"))),
            coupon_rate: Some(decimal(s("coupon_rate"))),
            issue_date: Some(date(s("issue_date"))),
            maturity_date: Some(date(s("maturity_date"))),
            ..Default::default()
        });
    }
    proto
}

fn round_trip(proto: &SecurityProto) -> SecurityProto {
    SecurityProto::decode(proto.encode_to_vec().as_slice()).expect("decode")
}

fn option_of(proto: &SecurityProto) -> Option<&OptionDetailsProto> {
    match proto.non_bond_details.as_ref() {
        Some(NonBondDetails::OptionDetails(option)) => Some(option),
        _ => None,
    }
}

fn assert_exactly(fixture: &Value, actual: &[FieldViolationProto], c: &Value) {
    let id = c["id"].as_str().unwrap();
    let expected: Vec<(String, String)> = c["expected"]
        .as_array()
        .expect("expected")
        .iter()
        .map(|v| (v["code"].as_str().unwrap().to_string(), v["field"].as_str().unwrap().to_string()))
        .collect();
    let got: Vec<(String, String)> = actual.iter().map(|v| (v.code.clone(), v.field.clone())).collect();
    assert_eq!(got, expected, "{id}");
    let security = uuid_proto(fixture["security_uuid"].as_str().unwrap());
    for v in actual {
        assert!(!v.message.is_empty(), "{id} {}", v.field);
        assert_eq!(v.object_id.as_ref(), Some(&security), "{id}");
    }
}

// ---------- guardrail 2: the fixture runs whole, never skipped ----------

#[test]
fn fixture_counts_match_and_every_code_has_a_case() {
    assert!(std::path::Path::new(&fixture_path()).is_file(), "{} is missing", fixture_path());
    let fixture = fixture();
    let cases = fixture["cases"].as_array().expect("cases");
    assert_eq!(cases.len() as u64, fixture["case_count"].as_u64().unwrap());
    assert_eq!(
        fixture["non_option_cases"].as_array().expect("non_option_cases").len() as u64,
        fixture["non_option_case_count"].as_u64().unwrap()
    );
    let covered: BTreeSet<&str> = cases
        .iter()
        .flat_map(|c| c["expected"].as_array().unwrap().iter().map(|v| v["code"].as_str().unwrap()))
        .collect();
    assert_eq!(covered, ALL_CODES.iter().copied().collect::<BTreeSet<&str>>());
}

// ---------- metric 1: the AMZN 265 call ----------

#[test]
fn amzn_265_call_round_trips_validates_and_builds_its_osi() {
    let fixture = fixture();
    let amzn = &fixture["cases"][0];
    assert_eq!(amzn["id"], "amzn_265c");
    let parsed = round_trip(&option_security(&fixture, amzn));
    let option = option_of(&parsed).expect("option_details is the non_bond_details case");
    assert_eq!(parsed.product_type, ProductTypeProto::EquityVanilla as i32);
    let strike = decode_decimal(option.strike.as_ref().unwrap()).unwrap();
    assert_eq!(encode_decimal(&strike), encode_decimal(&parse_decimal_str("265").unwrap()));
    let multiplier = decode_decimal(option.multiplier.as_ref().unwrap()).unwrap();
    assert_eq!(encode_decimal(&multiplier), encode_decimal(&parse_decimal_str("100").unwrap()));
    assert_eq!(validate_security(&parsed), Vec::new());
    assert_eq!(build_osi_symbol(option).as_deref(), Some("AMZN  261016C00265000"));
}

#[test]
fn equity_vanilla_is_active_under_option_in_the_loaded_hierarchy() {
    assert!(active_product_types().contains(&"EQUITY_VANILLA".to_string()));
    assert!(is_descendant_of("EQUITY_VANILLA", "OPTION"));
}

// ---------- metrics 2 and 3, guardrails 2-4: every golden case ----------

#[test]
fn every_golden_case_gives_its_exact_violations_and_osi() {
    let fixture = fixture();
    let mut ran = 0;
    for c in fixture["cases"].as_array().expect("cases") {
        let parsed = round_trip(&option_security(&fixture, c));
        assert_exactly(&fixture, &validate_security(&parsed), c);
        if let Some(option) = option_of(&parsed) {
            assert_eq!(build_osi_symbol(option).as_deref(), c["expected_osi"].as_str(), "{}", c["id"]);
        }
        ran += 1;
    }
    assert_eq!(ran, fixture["case_count"].as_u64().unwrap());
}

// ---------- guardrail 1: no new rule fires on a non-option ----------

#[test]
fn non_option_cases_are_unchanged() {
    let fixture = fixture();
    let mut ran = 0;
    for c in fixture["non_option_cases"].as_array().expect("non_option_cases") {
        let parsed = round_trip(&non_option_security(&fixture, c));
        assert_eq!(option_violations(&parsed, parsed.uuid.as_ref()), Vec::new(), "{}", c["id"]);
        assert_exactly(&fixture, &validate_security(&parsed), c);
        ran += 1;
    }
    assert_eq!(ran, fixture["non_option_case_count"].as_u64().unwrap());
}

#[test]
fn builder_returns_none_for_an_empty_option() {
    assert_eq!(build_osi_symbol(&OptionDetailsProto::default()), None);
}
