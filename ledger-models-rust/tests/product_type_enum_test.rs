//! LM-529 — ProductTypeProto gains AGENCY = 11 and nothing else. Every value
//! in ledger-models-protos/fixtures/product_type_enum_frozen.json (the enum
//! before LM-529) keeps its name and number, both ways. The Java, Python and
//! JS enum tests read the same fixture.
//!
//! LM-536 adds FED_FUNDS_SERIES = 37; the fixture stays the pre-LM-529 enum,
//! so the exact guard allows AGENCY and FED_FUNDS_SERIES only.

use std::collections::BTreeMap;

use ledger_models::fintekkers::models::security::ProductTypeProto;
use serde_json::Value;

fn frozen() -> BTreeMap<String, i32> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../ledger-models-protos/fixtures/product_type_enum_frozen.json");
    let root: Value = serde_json::from_str(&std::fs::read_to_string(path).expect("read fixture")).expect("parse fixture");
    root["values"]
        .as_object()
        .expect("values")
        .iter()
        .map(|(name, number)| (name.clone(), number.as_i64().expect("number") as i32))
        .collect()
}

// Metric line 1: AGENCY resolves by name to 11.
#[test]
fn agency_resolves_by_name_to_11() {
    assert_eq!(ProductTypeProto::from_str_name("AGENCY"), Some(ProductTypeProto::Agency));
    assert_eq!(ProductTypeProto::Agency as i32, 11);
    assert_eq!(ProductTypeProto::from_i32(11), Some(ProductTypeProto::Agency));
    assert_eq!(ProductTypeProto::Agency.as_str_name(), "AGENCY");
}

// LM-536 metric line 5: FED_FUNDS_SERIES resolves by name to 37 and back.
#[test]
fn fed_funds_series_resolves_by_name_to_37() {
    assert_eq!(ProductTypeProto::from_str_name("FED_FUNDS_SERIES"), Some(ProductTypeProto::FedFundsSeries));
    assert_eq!(ProductTypeProto::FedFundsSeries as i32, 37);
    assert_eq!(ProductTypeProto::from_i32(37), Some(ProductTypeProto::FedFundsSeries));
    assert_eq!(ProductTypeProto::FedFundsSeries.as_str_name(), "FED_FUNDS_SERIES");
}

// Metric line 5: every pre-LM-529 value keeps its name and number.
#[test]
fn frozen_values_keep_their_name_and_number() {
    let frozen = frozen();
    assert_eq!(frozen.len(), 29);
    for (name, number) in &frozen {
        let value = ProductTypeProto::from_str_name(name).unwrap_or_else(|| panic!("{name} no longer resolves"));
        assert_eq!(value as i32, *number, "{name}");
        let back = ProductTypeProto::from_i32(*number).unwrap_or_else(|| panic!("{number} no longer resolves"));
        assert_eq!(back.as_str_name(), name, "{number}");
    }
}

// Guardrail 1: AGENCY (LM-529), FED_FUNDS_SERIES (LM-536) and EQUITY_VANILLA (LM-685) are the only values added.
#[test]
fn enum_is_exactly_the_frozen_values_plus_agency_and_fed_funds_series() {
    let frozen = frozen();
    assert!(!frozen.contains_key("AGENCY"));
    assert!(!frozen.contains_key("FED_FUNDS_SERIES"));
    assert!(!frozen.values().any(|n| *n == 11 || *n == 37), "11 or 37 was used before LM-529");
    assert!(!frozen.contains_key("EQUITY_VANILLA"));
    assert!(!frozen.values().any(|n| *n == 70), "70 was used before LM-685");
    let mut expected = frozen.clone();
    expected.insert("AGENCY".to_string(), 11);
    expected.insert("FED_FUNDS_SERIES".to_string(), 37);
    expected.insert("EQUITY_VANILLA".to_string(), 70);
    // Every number prost knows, 0..=127 covers the whole enum (largest 70).
    let actual: BTreeMap<String, i32> = (0..=127)
        .filter_map(ProductTypeProto::from_i32)
        .map(|v| (v.as_str_name().to_string(), v as i32))
        .collect();
    assert_eq!(actual, expected);
}
