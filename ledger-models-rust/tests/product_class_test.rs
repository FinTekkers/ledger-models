//! LM-634 — product class by product type, from catalog/fields.json
//! PRODUCT_CLASS product_class_by_product_type. Parity with Java
//! ProductClassTest, Python test_product_class.py and JS product_class.test.ts.
//!
//! The shared cases live in ledger-models-protos/fixtures/product_class_golden_cases.json;
//! expected values come from that file only, never from the map under test.

use ledger_models::fintekkers::models::security::{BondDetailsProto, ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::wrappers::models::product_class::{
    parse_product_class_map, product_class_for, product_class_map, ProductClassError,
};
use ledger_models::fintekkers::wrappers::models::product_hierarchy::is_descendant_of;
use ledger_models::fintekkers::wrappers::models::security::SecurityWrapper;
use serde_json::Value;

fn golden_cases() -> Vec<Value> {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/product_class_golden_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let root: Value = serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"));
    root["cases"].as_array().expect("cases array").clone()
}

fn local_date(iso: &str) -> LocalDateProto {
    let parts: Vec<u32> = iso.split('-').map(|p| p.parse().expect("date part")).collect();
    LocalDateProto { year: parts[0], month: parts[1], day: parts[2] }
}

fn security(product_type: i32, dates: Option<(&str, &str)>) -> SecurityWrapper {
    let mut proto = SecurityProto { product_type, ..Default::default() };
    if let Some((issue, maturity)) = dates {
        proto.bond_details = Some(BondDetailsProto {
            issue_date: Some(local_date(issue)),
            maturity_date: Some(local_date(maturity)),
            ..Default::default()
        });
    }
    SecurityWrapper::new(proto)
}

/// Every ProductTypeProto name except PRODUCT_TYPE_UNKNOWN.
fn leaves() -> Vec<String> {
    (0..100)
        .filter_map(ProductTypeProto::from_i32)
        .filter(|t| *t != ProductTypeProto::ProductTypeUnknown)
        .map(|t| t.as_str_name().to_string())
        .collect()
}

fn assert_unmapped(result: Result<&'static str, ProductClassError>, named: &str) {
    match result {
        Err(ProductClassError::Unmapped { ref product_type }) => {
            assert_eq!(product_type, named);
            assert!(result.unwrap_err().to_string().contains(named));
        }
        other => {
            if let Ok(v) = other {
                assert!(!["Bond", "BondSecurity", "Security"].contains(&v), "default label {v}");
            }
            panic!("expected Unmapped for {named}, got {other:?}");
        }
    }
}

// ---------- metric 1: COMMON_STOCK and ETF are EquitySecurity ----------

#[test]
fn common_stock_and_etf_are_equity_security() {
    for t in [ProductTypeProto::CommonStock, ProductTypeProto::Etf] {
        assert_eq!(security(t as i32, None).product_class(), Ok("EquitySecurity"), "{t:?}");
    }
}

// ---------- metric 2: shared golden cases ----------

#[test]
fn golden_file_has_eight_cases_covering_every_category() {
    let cases = golden_cases();
    assert_eq!(cases.len(), 8);
    let names: Vec<&str> = cases.iter().map(|c| c["name"].as_str().expect("name")).collect();
    for want in ["bond", "tips", "frn", "mbs", "equity", "cash", "index"] {
        assert!(names.contains(&want), "missing golden case {want}");
    }
}

#[test]
fn golden_cases_match() {
    for case in golden_cases() {
        let name = case["name"].as_str().expect("name");
        let product_type = ProductTypeProto::from_str_name(case["product_type"].as_str().expect("product_type"))
            .unwrap_or_else(|| panic!("{name}: unknown product_type"));
        let dates = case["issue_date"].as_str().map(|issue| {
            (issue, case["maturity_date"].as_str().expect("maturity_date"))
        });
        let expected = case["expected_product_class"].as_str().expect("expected_product_class");
        assert_eq!(security(product_type as i32, dates).product_class(), Ok(expected), "{name}");
    }
}

// ---------- metric 4: every mapped type, no error ----------

#[test]
fn map_has_a_row_for_every_leaf_and_nothing_else() {
    let map = product_class_map().expect("shipped map parses");
    assert_eq!(map.len(), 31); // LM-685 adds EQUITY_VANILLA
    let mut keys: Vec<String> = map.keys().cloned().collect();
    keys.sort();
    let mut want = leaves();
    want.sort();
    assert_eq!(keys, want);
}

#[test]
fn every_leaf_resolves() {
    let map = product_class_map().expect("shipped map parses");
    assert_eq!(map.len(), 31); // LM-685 adds EQUITY_VANILLA
    for name in leaves() {
        let t = ProductTypeProto::from_str_name(&name).expect("leaf name");
        let dates = is_descendant_of(&name, "BOND").then_some(("2024-01-15", "2034-01-15"));
        let got = security(t as i32, dates).product_class();
        assert_eq!(got, Ok(map[&name].as_str()), "{name}");
    }
}

// ---------- guardrail: unmapped types are a typed error, never a default ----------

#[test]
fn product_type_unknown_is_unmapped() {
    let unknown = ProductTypeProto::ProductTypeUnknown as i32;
    assert_unmapped(security(unknown, None).product_class(), "PRODUCT_TYPE_UNKNOWN");
    assert_unmapped(product_class_for(unknown), "PRODUCT_TYPE_UNKNOWN");
}

#[test]
fn out_of_range_product_type_is_unmapped() {
    assert_unmapped(security(999, None).product_class(), "999");
    assert_unmapped(product_class_for(999), "999");
}

#[test]
fn broken_catalog_is_an_error_not_a_panic() {
    assert!(matches!(parse_product_class_map("{"), Err(ProductClassError::InvalidCatalog(_))));
    assert!(matches!(parse_product_class_map(r#"{"fields": []}"#), Err(ProductClassError::InvalidCatalog(_))));
}
