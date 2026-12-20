//! LM-589 metrics 3 and 4: `principal_paydown_amount` against the shared golden
//! cases. Parity with Java PrincipalPaydownTest, Python test_principal_paydown.py
//! and JS principal_paydown.test.ts.
//!
//! Cases live in ledger-models-protos/fixtures/principal_paydown_golden_cases.json,
//! read at test time; expected values come from that file only, never from the
//! code under test.

use std::str::FromStr;

use ledger_models::fintekkers::wrappers::models::principal_paydown::principal_paydown_amount;
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use rust_decimal::Decimal;
use serde_json::Value;

fn fixture() -> Value {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/principal_paydown_golden_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn decimal(case: &Value, key: &str) -> Option<Decimal> {
    case[key].as_str().map(|s| Decimal::from_str(s).unwrap_or_else(|e| panic!("{key} {s}: {e}")))
}

fn amount(case: &Value) -> Result<Decimal, Error> {
    principal_paydown_amount(
        decimal(case, "current_face"),
        decimal(case, "old_factor"),
        decimal(case, "new_factor"),
    )
}

#[test]
fn amount_matches_every_golden_case() {
    let fixture = fixture();
    let cases = fixture["cases"].as_array().expect("cases array");
    assert!(!cases.is_empty());
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let expected = case["amount"].as_str().unwrap();

        let actual = amount(case).unwrap_or_else(|e| panic!("{id}: {e}"));

        assert_eq!(actual, Decimal::from_str(expected).unwrap(), "{id}");
        assert_eq!(actual.to_string(), expected, "{id}: trailing zeros stripped");
    }
}

#[test]
fn bad_input_is_a_typed_error_naming_the_field() {
    let fixture = fixture();
    let cases = fixture["error_cases"].as_array().expect("error_cases array");
    assert!(!cases.is_empty());
    for case in cases {
        let id = case["id"].as_str().unwrap();

        let err = amount(case).expect_err(id);

        assert!(matches!(err, Error::Validation(_)), "{id}: {err:?}");
        let violations = err.violations();
        assert_eq!(violations.len(), 1, "{id}");
        assert_eq!(violations[0].field, case["field"].as_str().unwrap(), "{id}");
    }
}
