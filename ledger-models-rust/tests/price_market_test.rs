//! LM-632: market_price_decimal beside resolved_price_decimal. Driven by
//! test-fixtures/price/lm-632-market-cases.json, which the Java, Python and JS
//! tests share. Values compare as canonical plain strings
//! (`to_canonical_string` keeps the scale), so float rounding or a precision
//! drift fails.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::price::PriceProto;
use ledger_models::fintekkers::wrappers::models::price::{market_price_decimal, resolved_price_decimal};
use serde_json::Value;

const EXPECTED_NAMES: [&str; 7] = [
    "mid_exact",
    "beyond_float_precision",
    "bid_only",
    "ask_only",
    "price_only",
    "none_set",
    "price_and_quotes",
];

fn cases() -> Vec<Value> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../test-fixtures/price/lm-632-market-cases.json");
    let all: Value = serde_json::from_str(&std::fs::read_to_string(path).expect("read cases")).expect("parse cases");
    all["cases"].as_array().expect("cases").clone()
}

fn name(c: &Value) -> &str {
    c["name"].as_str().expect("name")
}

fn proto(c: &Value) -> PriceProto {
    let side = |key: &str| c.get(key).map(|v| decimal(v.as_str().expect("decimal string")));
    PriceProto { price: side("price"), bid: side("bid"), ask: side("ask"), ..Default::default() }
}

fn expected(c: &Value, key: &str) -> Option<String> {
    c.get(key).map(|v| v.as_str().expect("string").to_string())
}

#[test]
fn fixture_loads_every_expected_case() {
    let mut names: Vec<String> = cases().iter().map(|c| name(c).to_string()).collect();
    names.sort();
    let mut want: Vec<String> = EXPECTED_NAMES.iter().map(|s| s.to_string()).collect();
    want.sort();
    assert_eq!(names, want);
}

#[test]
fn market_and_resolved_readers_follow_each_case() {
    for c in cases() {
        let p = proto(&c);

        let market = market_price_decimal(&p).expect("market");
        assert_eq!(market.map(|d| d.canonical()), expected(&c, "market"), "{}", name(&c));
        let resolved = resolved_price_decimal(&p).expect("resolve");
        assert_eq!(resolved.map(|d| d.canonical()), expected(&c, "resolved"), "{}", name(&c));
    }
}

#[test]
fn nothing_set_is_none_never_zero_or_100() {
    assert_eq!(market_price_decimal(&PriceProto::default()).expect("market"), None);
}
