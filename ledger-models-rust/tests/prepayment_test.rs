//! LM-590 — `prepayment::cpr_to_psa` and `derived_psa`, driven by the shared
//! golden fixture test-fixtures/prepayment/cpr-to-psa.json. Parity with Java
//! PrepaymentTest, Python test_prepayment.py and JS prepayment.test.ts: every
//! language runs every case. Expected values are the fixture's.

use std::path::PathBuf;

use ledger_models::fintekkers::models::util::{DecimalValueProto, LocalDateProto};
use ledger_models::fintekkers::requests::valuation::{
    PoolMonthProto, PrepaymentConventionProto, PrepaymentSourceProto,
};
use ledger_models::fintekkers::wrappers::models::prepayment::{cpr_to_psa, derived_psa, FIELD};
use ledger_models::fintekkers::wrappers::models::product_inputs::ProductInputError;
use ledger_models::fintekkers::wrappers::models::utils::decimal::{
    decode_decimal, encode_decimal, parse_decimal_str, CompactDecimal,
};
use num_bigint::BigInt;
use serde_json::Value;

fn cases() -> Vec<Value> {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../test-fixtures/prepayment/cpr-to-psa.json");
    let root: Value = serde_json::from_str(&std::fs::read_to_string(path).expect("read fixture")).expect("parse");
    root["cases"].as_array().expect("cases").clone()
}

fn dec(s: &str) -> DecimalValueProto {
    encode_decimal(&parse_decimal_str(s).expect("decimal"))
}

fn history(case: &Value) -> Vec<PoolMonthProto> {
    case["history"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| {
            let ymd: Vec<u32> = m["month"].as_str().unwrap().split('-').map(|x| x.parse().unwrap()).collect();
            PoolMonthProto {
                month: Some(LocalDateProto { year: ymd[0], month: ymd[1], day: ymd[2] }),
                factor: Some(dec(m["factor"].as_str().unwrap())),
                cpr: m.get("cpr").map(|c| dec(c.as_str().unwrap())),
                wala: m["wala"].as_i64().unwrap() as i32,
            }
        })
        .collect()
}

/// Compared as decimals, not strings: `100` equals `100.000000`.
fn same_value(a: &CompactDecimal, b: &CompactDecimal) -> bool {
    let scale = a.scale.max(b.scale);
    let ten = BigInt::from(10);
    &a.unscaled * ten.pow(scale - a.scale) == &b.unscaled * ten.pow(scale - b.scale)
}

/// Every case runs, in one loop: none can be skipped.
#[test]
fn every_golden_case() {
    let cases = cases();
    let mut ran = 0;
    for case in &cases {
        let name = case["name"].as_str().unwrap();
        let (psa, error) = (case.get("psa"), case.get("error"));
        assert!(psa.is_some() != error.is_some(), "{name}: want exactly one of psa or error");
        match psa {
            Some(want) => {
                let got = decode_decimal(&cpr_to_psa(&history(case)).expect(name)).unwrap();
                let want = parse_decimal_str(want.as_str().unwrap()).unwrap();
                assert!(same_value(&got, &want), "{name}: got {}", got.to_canonical_string());
            }
            None => match cpr_to_psa(&history(case)) {
                Err(ProductInputError::Validation(v)) => {
                    let fields: Vec<&str> = v.iter().map(|x| x.field.as_str()).collect();
                    assert_eq!(fields, vec![error.unwrap().as_str().unwrap()], "{name}");
                }
                other => panic!("{name}: want Validation, got {other:?}"),
            },
        }
        ran += 1;
    }
    assert_eq!(ran, cases.len());
    assert!(ran >= 10, "the fixture has the contract's cases");
}

#[test]
fn result_drops_trailing_zeros() {
    let out = cpr_to_psa(&history(&cases()[0])).unwrap();
    assert_eq!(out, dec("100"));
    assert_eq!(out.scale, 0);
}

#[test]
fn derived_psa_is_psa_speed_derived() {
    let out = derived_psa(&history(&cases()[0])).unwrap();
    assert_eq!(out.convention, PrepaymentConventionProto::Psa as i32);
    assert_eq!(out.source, PrepaymentSourceProto::Derived as i32);
    assert_eq!(out.speed, Some(dec("100")));
}

#[test]
fn derived_psa_fails_as_cpr_to_psa() {
    let case = cases().into_iter().find(|c| c.get("error").is_some()).unwrap();
    match derived_psa(&history(&case)) {
        Err(ProductInputError::Validation(v)) => assert_eq!(v[0].field, FIELD),
        other => panic!("want Validation, got {other:?}"),
    }
}

#[test]
fn errors_map_to_invalid_argument() {
    let err = cpr_to_psa(&[]).expect_err("no history");
    assert_eq!(tonic::Status::from(err).code(), tonic::Code::InvalidArgument);
}
