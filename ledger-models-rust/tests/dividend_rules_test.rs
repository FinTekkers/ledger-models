//! LM-676 metric 2: validate_dividend returns the exact field-level
//! violations of every case in
//! ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json, with
//! exact decimal maths (BigInt, not the 28-digit rust_decimal). Parity with
//! Java DividendRulesTest, Python test_dividend_rules.py and JS
//! dividend_rules.test.ts.

mod common;
use common::decimal;

use ledger_models::fintekkers::models::security::corporate_action::{
    DividendProto, DividendTaxSplitProto, DividendTaxTypeProto,
};
use ledger_models::fintekkers::models::util::{DecimalValueProto, UuidProto};
use ledger_models::fintekkers::wrappers::models::corporate_action::{
    amount_per_share_field, require_valid_dividend, validate_dividend, AMOUNT_FIELD,
};
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use serde_json::Value;
use uuid::Uuid;

const ID: &str = "00000000-0000-4000-8000-000000000676";

fn cases() -> Vec<Value> {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let v: Value = serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"));
    v["cases"].as_array().expect("cases").clone()
}

fn build(c: &Value) -> DividendProto {
    DividendProto {
        uuid: Some(UuidProto { raw_uuid: Uuid::parse_str(ID).unwrap().as_bytes().to_vec() }),
        amount: c["amount"].as_str().map(decimal),
        tax_splits: c["splits"]
            .as_array()
            .expect("splits")
            .iter()
            .map(|s| DividendTaxSplitProto {
                tax_type: DividendTaxTypeProto::Ordinary as i32,
                amount_per_share: s.as_str().map(decimal),
                ..Default::default()
            })
            .collect(),
        ..Default::default()
    }
}

fn fields(proto: &DividendProto) -> Vec<String> {
    validate_dividend(proto).into_iter().map(|v| v.field).collect()
}

#[test]
fn every_golden_case_gives_its_exact_violations() {
    let cases = cases();
    let mut ran = 0;
    for c in &cases {
        let name = c["name"].as_str().expect("name");
        let expected: Vec<String> =
            c["violations"].as_array().expect("violations").iter().map(|v| v.as_str().unwrap().to_string()).collect();
        let violations = validate_dividend(&build(c));
        assert_eq!(violations.iter().map(|v| v.field.clone()).collect::<Vec<_>>(), expected, "{name}");
        for v in &violations {
            assert_eq!(v.object_id.as_ref().map(|u| u.raw_uuid.clone()), Some(Uuid::parse_str(ID).unwrap().as_bytes().to_vec()), "{name}");
        }
        ran += 1;
    }
    assert_eq!(ran, cases.len());
    assert!(ran >= 10);
}

#[test]
fn empty_is_valid() {
    assert!(validate_dividend(&DividendProto::default()).is_empty());
    assert!(require_valid_dividend(&DividendProto::default()).is_ok());
}

#[test]
fn require_valid_returns_the_typed_input_error_with_every_violation() {
    let proto = DividendProto {
        tax_splits: vec![
            DividendTaxSplitProto { amount_per_share: Some(decimal("0.30")), ..Default::default() },
            DividendTaxSplitProto::default(),
        ],
        ..Default::default()
    };
    match require_valid_dividend(&proto) {
        Err(Error::Validation(v)) => assert_eq!(
            v.into_iter().map(|v| v.field).collect::<Vec<_>>(),
            vec![AMOUNT_FIELD.to_string(), amount_per_share_field(1)]
        ),
        other => panic!("expected Error::Validation, got {other:?}"),
    }
}

#[test]
fn an_unreadable_decimal_is_a_violation_never_an_error() {
    let over_scale = DecimalValueProto { unscaled_value: vec![1], scale: 5000 };
    let proto = DividendProto {
        amount: Some(over_scale.clone()),
        tax_splits: vec![DividendTaxSplitProto { amount_per_share: Some(over_scale), ..Default::default() }],
        uuid: Some(UuidProto { raw_uuid: vec![] }),
        ..Default::default()
    };
    assert_eq!(fields(&proto), vec![AMOUNT_FIELD.to_string(), amount_per_share_field(0)]);
    assert!(validate_dividend(&proto)[0].object_id.is_none());
}
