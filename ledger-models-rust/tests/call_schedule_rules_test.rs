//! LM-552 — the call-term rules in `validate_security`. Parity with Java
//! CallScheduleRulesTest, Python test_call_schedule_rules.py and JS
//! security.callSchedule.test.ts.
//!
//! The shared cases live in ledger-models-protos/fixtures/call_schedule_rules_cases.json;
//! expected paths come from that file only. The fixture sets the deprecated
//! `call_date` on purpose.
#![allow(deprecated)]

use ledger_models::fintekkers::models::security::bond::{CallScheduleEntryProto, CallTypeProto};
use ledger_models::fintekkers::models::security::{BondDetailsProto, ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::models::util::{DecimalValueProto, LocalDateProto};
use ledger_models::fintekkers::wrappers::models::security::{require_valid_security, validate_security};
use ledger_models::fintekkers::wrappers::models::utils::decimal::{encode_decimal, parse_decimal_str};
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use serde_json::{Map, Value};

const CASE_KEYS: &[&str] = &["name", "rule", "product_type", "is_link", "bond", "expected"];
const BOND_KEYS: &[&str] = &["face_value", "issue_date", "maturity_date", "callable", "call_date", "call_schedule"];
const ENTRY_KEYS: &[&str] = &["type", "start_date", "price", "make_whole_spread_bps"];
const RULES: &[&str] = &["R1", "R2", "R3", "R4", "R5"];

fn fixture() -> Value {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/call_schedule_rules_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn base_bond() -> Map<String, Value> {
    fixture()["base_bond"].as_object().expect("base_bond object").clone()
}

fn cases() -> Vec<Value> {
    fixture()["cases"].as_array().expect("cases array").clone()
}

fn case_named(name: &str) -> Value {
    cases()
        .into_iter()
        .find(|c| c["name"] == name)
        .unwrap_or_else(|| panic!("no fixture case {name}"))
}

fn require_known_keys(o: &Map<String, Value>, allowed: &[&str], where_: &str) -> Result<(), String> {
    match o.keys().find(|k| !allowed.contains(&k.as_str())) {
        Some(key) => Err(format!("unknown key '{key}' in {where_}")),
        None => Ok(()),
    }
}

fn local_date(v: &Value) -> LocalDateProto {
    let parts: Vec<u32> = v.as_str().expect("date string").split('-').map(|p| p.parse().expect("date part")).collect();
    LocalDateProto { year: parts[0], month: parts[1], day: parts[2] }
}

fn decimal(v: &Value) -> DecimalValueProto {
    encode_decimal(&parse_decimal_str(v.as_str().expect("decimal string")).expect("decimal"))
}

fn entry(e: &Value, where_: &str) -> Result<CallScheduleEntryProto, String> {
    let e = e.as_object().expect("entry object");
    require_known_keys(e, ENTRY_KEYS, where_)?;
    let type_name = e["type"].as_str().expect("type string");
    let call_type =
        CallTypeProto::from_str_name(type_name).ok_or_else(|| format!("unknown CallTypeProto {type_name}"))?;
    Ok(CallScheduleEntryProto {
        start_date: e.get("start_date").map(local_date),
        price: e.get("price").map(decimal),
        r#type: call_type as i32,
        make_whole_spread_bps: e.get("make_whole_spread_bps").map(decimal),
    })
}

/// The case's SecurityProto: base_bond plus the case's bond keys.
fn security_of(base: &Map<String, Value>, c: &Value) -> Result<SecurityProto, String> {
    let c = c.as_object().expect("case object");
    let name = c["name"].as_str().expect("name");
    require_known_keys(c, CASE_KEYS, name)?;
    require_known_keys(base, BOND_KEYS, "base_bond")?;
    let case_bond = c["bond"].as_object().expect("bond object");
    require_known_keys(case_bond, BOND_KEYS, &format!("{name}.bond"))?;
    let mut b = base.clone();
    b.extend(case_bond.clone());

    let schedule = match b.get("call_schedule") {
        Some(entries) => entries
            .as_array()
            .expect("call_schedule array")
            .iter()
            .enumerate()
            .map(|(i, e)| entry(e, &format!("{name}.call_schedule[{i}]")))
            .collect::<Result<Vec<_>, _>>()?,
        None => Vec::new(),
    };
    let bond = BondDetailsProto {
        face_value: b.get("face_value").map(decimal),
        issue_date: b.get("issue_date").map(local_date),
        maturity_date: b.get("maturity_date").map(local_date),
        callable: b.get("callable").and_then(Value::as_bool).unwrap_or(false),
        call_date: b.get("call_date").map(local_date),
        call_schedule: schedule,
        ..Default::default()
    };

    let product_name = c.get("product_type").and_then(Value::as_str).unwrap_or("CORP_BOND");
    let product_type = ProductTypeProto::from_str_name(product_name)
        .ok_or_else(|| format!("unknown ProductTypeProto {product_name}"))?;
    Ok(SecurityProto {
        product_type: product_type as i32,
        is_link: c.get("is_link").and_then(Value::as_bool).unwrap_or(false),
        bond_details: Some(bond),
        ..Default::default()
    })
}

fn security_named(name: &str) -> SecurityProto {
    security_of(&base_bond(), &case_named(name)).expect("fixture case builds")
}

fn expected_of(c: &Value) -> Vec<String> {
    let mut out: Vec<String> = c["expected"]
        .as_array()
        .expect("expected array")
        .iter()
        .map(|p| p.as_str().expect("path string").to_string())
        .collect();
    out.sort();
    out
}

// ---------- metric 1: the fixture is complete ----------

#[test]
fn fixture_has_a_failing_and_a_passing_case_per_rule() {
    let cases = cases();
    assert!(!cases.is_empty(), "fixture has no cases");
    let names: std::collections::BTreeSet<&str> = cases.iter().map(|c| c["name"].as_str().expect("name")).collect();
    assert_eq!(names.len(), cases.len(), "case names are unique");
    for rule in RULES {
        let of_rule: Vec<&Value> = cases.iter().filter(|c| c["rule"] == *rule).collect();
        assert!(of_rule.iter().any(|c| !expected_of(c).is_empty()), "{rule} has no failing case");
        assert!(of_rule.iter().any(|c| expected_of(c).is_empty()), "{rule} has no passing case");
    }
}

#[test]
fn loader_rejects_an_unknown_key_or_enum_name() {
    let base = base_bond();
    let mut typo = case_named("r4_make_whole_with_spread_passes");
    let e = typo["bond"]["call_schedule"][0].as_object_mut().expect("entry");
    let spread = e.remove("make_whole_spread_bps").expect("spread");
    e.insert("spred".to_string(), spread);
    assert!(security_of(&base, &typo).unwrap_err().contains("unknown key 'spred'"));

    let mut bad_type = case_named("r1_schedule_with_callable_passes");
    bad_type["bond"]["call_schedule"][0]["type"] = Value::from("PAR");
    assert!(security_of(&base, &bad_type).unwrap_err().contains("unknown CallTypeProto PAR"));

    let mut bad_case_key = case_named("callable_no_schedule");
    bad_case_key.as_object_mut().expect("case").insert("is_lnk".to_string(), Value::from(true));
    assert!(security_of(&base, &bad_case_key).unwrap_err().contains("unknown key 'is_lnk'"));
}

// ---------- metrics 1-4: every case returns exactly its expected paths ----------

#[test]
fn every_case_returns_its_expected_paths() {
    let base = base_bond();
    for c in cases() {
        let proto = security_of(&base, &c).expect("fixture case builds");
        let mut paths: Vec<String> = validate_security(&proto).into_iter().map(|v| v.field).collect();
        paths.sort();
        assert_eq!(paths, expected_of(&c), "case {}", c["name"]);
    }
}

// ---------- guardrails 1 and 2: the typed input error ----------

#[test]
fn require_valid_returns_the_typed_input_error_on_a_make_whole_with_no_spread() {
    match require_valid_security(&security_named("r4_make_whole_without_spread_fails")) {
        Err(Error::Validation(violations)) => {
            assert_eq!(violations[0].field, "bond_details.call_schedule[0].make_whole_spread_bps");
        }
        other => panic!("expected Error::Validation, got {other:?}"),
    }
}

#[test]
fn require_valid_accepts_a_callable_bond_with_only_call_date() {
    assert!(require_valid_security(&security_named("callable_only_call_date")).is_ok());
}
