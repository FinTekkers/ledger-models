//! LM-633: `EquityDetailsProto.first_trade_date` (the IPO or first trade
//! date). An equity (`equity_details` set) reads its issue date from it,
//! never from `bond_details.issue_date`, and an unset date stays `None`,
//! never 1970-01-01. Parity with Java EquityFirstTradeDateTest, Python
//! test_equity_first_trade_date.py and JS equity-first-trade-date.test.ts.
//!
//! The shared cases live in
//! ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json.

use chrono::NaiveDate;
use ledger_models::fintekkers::models::security::security_proto::NonBondDetails;
use ledger_models::fintekkers::models::security::{
    BondDetailsProto, EquityDetailsProto, ProductTypeProto, SecurityProto,
};
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::wrappers::models::security::SecurityWrapper;
use serde_json::Value;

fn cases() -> Vec<Value> {
    let path = format!(
        "{}/../ledger-models-protos/fixtures/equity_first_trade_date_golden_cases.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let fixture: Value = serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"));
    fixture["cases"].as_array().expect("cases array").clone()
}

fn date(value: &Value) -> Option<NaiveDate> {
    value
        .as_str()
        .map(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap_or_else(|e| panic!("date {s}: {e}")))
}

fn local_date(d: NaiveDate) -> LocalDateProto {
    use chrono::Datelike;
    LocalDateProto { year: d.year() as u32, month: d.month(), day: d.day() }
}

fn security(case: &Value) -> SecurityWrapper {
    let bond_details = date(&case["bond_issue_date"]).map(|d| BondDetailsProto {
        issue_date: Some(local_date(d)),
        ..Default::default()
    });
    SecurityWrapper::new(SecurityProto {
        product_type: ProductTypeProto::CommonStock as i32,
        issuer_name: case["ticker"].as_str().unwrap().to_string(),
        bond_details,
        non_bond_details: Some(NonBondDetails::EquityDetails(EquityDetailsProto {
            first_trade_date: date(&case["first_trade_date"]).map(local_date),
        })),
        ..Default::default()
    })
}

#[test]
fn fixture_has_three_cases_including_aapl() {
    let cases = cases();
    assert_eq!(cases.len(), 3);
    let aapl: Vec<&Value> = cases.iter().filter(|c| c["name"] == "aapl_ipo").collect();
    assert_eq!(aapl.len(), 1);
    assert_eq!(aapl[0]["first_trade_date"], "1980-12-12");
    assert_eq!(aapl[0]["expected_issue_date"], "1980-12-12");
}

#[test]
fn equity_issue_date_is_first_trade_date() {
    let epoch = NaiveDate::from_ymd_opt(1970, 1, 1).unwrap();
    for case in cases() {
        let name = case["name"].as_str().unwrap();
        let actual = security(&case).issue_date();
        assert_eq!(actual, date(&case["expected_issue_date"]), "{name}");
        assert_ne!(actual, Some(epoch), "{name}");
    }
}
