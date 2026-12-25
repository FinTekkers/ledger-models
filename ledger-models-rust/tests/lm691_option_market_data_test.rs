//! LM-691: `OptionInput`'s caller-supplied market data (`underlier_price`,
//! `rate_curve`, `dividends`), `OptionInputsUsedProto`, and the option input
//! type's `accepts` kinds. Parity with Java's `OptionMarketDataInputsTest`.
//! The .hex fixtures are shared with Java, Python and JS.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::position::MeasureProto;
use ledger_models::fintekkers::models::price::PriceProto;
use ledger_models::fintekkers::models::security::corporate_action::DividendProto;
use ledger_models::fintekkers::models::security::index::IndexTypeProto;
use ledger_models::fintekkers::models::security::option_details_proto::OptionType;
use ledger_models::fintekkers::models::security::security_proto::NonBondDetails;
use ledger_models::fintekkers::models::security::{OptionDetailsProto, ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::requests::valuation::product_input::Input;
use ledger_models::fintekkers::requests::valuation::{
    OptionDividendInput, OptionDividendsInput, OptionInput, OptionInputsUsedProto, ProductInput,
    SecurityBasedCurveInput, ValuationResponseProto,
};
use ledger_models::fintekkers::wrappers::models::product_inputs::{
    check_product_input, for_security, market_data_for, measures_for_input_type, parse_valuation_input_types,
    required_market_data,
    MarketData, MarketDataKind, ProductInputError,
};
use prost::Message;

const ALL_SET_HEX: &str = include_str!("../../test-fixtures/wire/lm691-option-market-data/all-set.hex");
const NONE_SET_HEX: &str = include_str!("../../test-fixtures/wire/lm691-option-market-data/none-set.hex");
const INPUTS_USED_HEX: &str = include_str!("../../test-fixtures/wire/lm691-option-market-data/inputs-used.hex");

fn from_hex(hex: &str) -> Vec<u8> {
    let hex = hex.trim();
    (0..hex.len()).step_by(2).map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex")).collect()
}

fn date(year: u32, month: u32, day: u32) -> LocalDateProto {
    LocalDateProto { year, month, day }
}

fn dividend(ex_date: LocalDateProto, amount: &str, projected: bool) -> OptionDividendInput {
    OptionDividendInput {
        dividend: Some(DividendProto { ex_date: Some(ex_date), amount: Some(decimal(amount)), ..Default::default() }),
        projected,
    }
}

/// Announced 0.26 on 2027-02-09, then projected 0.26 on 2027-05-11.
fn two_dividends() -> Vec<OptionDividendInput> {
    vec![dividend(date(2027, 2, 9), "0.26", false), dividend(date(2027, 5, 11), "0.26", true)]
}

fn amazon_call() -> SecurityProto {
    SecurityProto {
        product_type: ProductTypeProto::EquityVanilla as i32,
        non_bond_details: Some(NonBondDetails::OptionDetails(Box::new(OptionDetailsProto {
            option_type: OptionType::Call as i32,
            strike: Some(decimal("265")),
            expiry_date: Some(date(2026, 10, 16)),
            multiplier: Some(decimal("100")),
            ..Default::default()
        }))),
        ..Default::default()
    }
}

fn none_set() -> OptionInput {
    OptionInput { security: Some(amazon_call()), unit_price: Some(decimal("1.42")), ..Default::default() }
}

fn all_set() -> OptionInput {
    OptionInput {
        underlier_price: Some(decimal("187.42")),
        rate_curve: Some(SecurityBasedCurveInput {
            index: IndexTypeProto::UsTreasury as i32,
            reference_date: Some(date(2026, 12, 24)),
            ..Default::default()
        }),
        dividends: Some(OptionDividendsInput { dividends: two_dividends() }),
        ..none_set()
    }
}

fn product_input(option: OptionInput) -> ProductInput {
    ProductInput { input: Some(Input::Option(option)) }
}

fn option_of(input: &ProductInput) -> &OptionInput {
    match &input.input {
        Some(Input::Option(o)) => o,
        other => panic!("expected the option input type, got {other:?}"),
    }
}

// ---------- metric 1: OptionInput round-trips, unset reads as unset ----------

#[test]
fn all_three_fields_round_trip() {
    let sent = product_input(all_set());
    let back = ProductInput::decode(sent.encode_to_vec().as_slice()).unwrap();
    let o = option_of(&back);
    assert_eq!(o.underlier_price.as_ref().unwrap().canonical(), "187.42");
    assert_eq!(o.rate_curve.as_ref().unwrap().index, IndexTypeProto::UsTreasury as i32);
    assert_eq!(o.dividends.as_ref().unwrap().dividends, two_dividends());
    assert_eq!(back, sent);
}

#[test]
fn none_set_reads_as_unset_not_zero_or_empty() {
    let back = ProductInput::decode(product_input(none_set()).encode_to_vec().as_slice()).unwrap();
    let o = option_of(&back);
    assert!(o.underlier_price.is_none());
    assert!(o.rate_curve.is_none());
    assert!(o.dividends.is_none());
    assert_eq!(o.unit_price.as_ref().unwrap().canonical(), "1.42");
}

#[test]
fn empty_dividends_wrapper_is_present_and_empty() {
    let sent = product_input(OptionInput { dividends: Some(OptionDividendsInput::default()), ..none_set() });
    let back = ProductInput::decode(sent.encode_to_vec().as_slice()).unwrap();
    let dividends = option_of(&back).dividends.as_ref();
    assert!(dividends.is_some());
    assert!(dividends.unwrap().dividends.is_empty());
}

// ---------- metric 2: the inputs-used block ----------

#[test]
fn inputs_used_round_trips_with_projected_false_and_true() {
    let sent = ValuationResponseProto {
        option_inputs_used: Some(OptionInputsUsedProto { dividends: two_dividends(), price_date: Some(date(2026, 12, 24)) }),
        ..Default::default()
    };
    let back = ValuationResponseProto::decode(sent.encode_to_vec().as_slice()).unwrap();
    let used = back.option_inputs_used.as_ref().expect("option_inputs_used");
    assert_eq!(used.dividends.len(), 2);
    assert!(!used.dividends[0].projected);
    assert!(used.dividends[1].projected);
    let d0 = used.dividends[0].dividend.as_ref().unwrap();
    let d1 = used.dividends[1].dividend.as_ref().unwrap();
    assert_eq!(d0.ex_date, Some(date(2027, 2, 9)));
    assert_eq!(d1.ex_date, Some(date(2027, 5, 11)));
    assert_eq!(d0.amount.as_ref().unwrap().canonical(), "0.26");
    assert_eq!(d1.amount.as_ref().unwrap().canonical(), "0.26");
    assert_eq!(used.price_date, Some(date(2026, 12, 24)));
    assert_eq!(back, sent);
}

// ---------- metrics 1 and 2: the shared fixtures ----------

#[test]
fn shared_fixtures_decode_and_reencode_to_the_same_bytes() {
    let all = from_hex(ALL_SET_HEX);
    let input = ProductInput::decode(all.as_slice()).unwrap();
    let o = option_of(&input);
    assert_eq!(o.underlier_price.as_ref().unwrap().canonical(), "187.42");
    assert_eq!(o.rate_curve.as_ref().unwrap().points.len(), 2);
    assert!(o.dividends.is_some());
    assert_eq!(input.encode_to_vec(), all);

    let used_bytes = from_hex(INPUTS_USED_HEX);
    let response = ValuationResponseProto::decode(used_bytes.as_slice()).unwrap();
    let used = response.option_inputs_used.as_ref().unwrap();
    assert_eq!(used.dividends, two_dividends());
    assert_eq!(used.price_date, Some(date(2026, 12, 24)));
    assert_eq!(response.encode_to_vec(), used_bytes);
}

/// Guardrail 2: none-set.hex was encoded by the bindings before LM-691.
#[test]
fn pre_lm691_bytes_decode_unset_and_none_set_encodes_to_them() {
    let before = from_hex(NONE_SET_HEX);
    let old = ProductInput::decode(before.as_slice()).unwrap();
    let o = option_of(&old);
    assert!(o.underlier_price.is_none() && o.rate_curve.is_none() && o.dividends.is_none());
    let rebuilt = product_input(OptionInput {
        security: Some(SecurityProto { product_type: ProductTypeProto::EquityVanilla as i32, ..Default::default() }),
        unit_price: Some(decimal("1.42")),
        ..Default::default()
    });
    assert_eq!(rebuilt.encode_to_vec(), before);
    check_product_input(&old).expect("pre-LM-691 option input");
}

/// Guardrail 2: an option with none of the new fields passes check_product_input and for_security.
#[test]
fn quoted_price_callers_are_unchanged() {
    check_product_input(&product_input(none_set())).expect("none set");
    let price = PriceProto { price: Some(decimal("1.42")), ..Default::default() };
    let built = for_security(&amazon_call(), &price, &MarketData::default()).expect("for_security");
    let o = option_of(&built);
    assert!(o.underlier_price.is_none() && o.rate_curve.is_none() && o.dividends.is_none());
}

// ---------- metric 3: the option input type's market data ----------

#[test]
fn market_data_for_an_option_has_the_three_kinds() {
    let kinds = market_data_for(&amazon_call()).expect("option");
    for kind in [MarketDataKind::RateCurve, MarketDataKind::Dividends, MarketDataKind::UnderlierPrice] {
        assert!(kinds.contains(&kind), "{kind:?} not in {kinds:?}");
    }
    assert_eq!(required_market_data(&amazon_call()).expect("option"), vec![]);
}

#[test]
fn a_kind_in_both_requires_and_accepts_is_a_registry_error() {
    let section = r#"{"entries": [{"node": "OPTION", "input_type": "option", "requires": ["DIVIDENDS"],
        "accepts": ["DIVIDENDS"]}], "unpriced": []}"#;
    match parse_valuation_input_types(section) {
        Err(e @ ProductInputError::InvalidRegistry(_)) => assert!(e.to_string().contains("DIVIDENDS"), "{e}"),
        other => panic!("expected InvalidRegistry, got {other:?}"),
    }
}

// ---------- Metric 4: the option input type's measures ----------

/// LM-691 marks the LM-689 measures implemented (valuation-service VS-262), so
/// on the shipped catalog the option input type returns MARKET_VALUE and the
/// eight, in catalog order.
#[test]
fn option_input_type_returns_the_lm689_measures() {
    let expected = vec![
        MeasureProto::MarketValue,
        MeasureProto::ModelPrice,
        MeasureProto::ImpliedVolatility,
        MeasureProto::Delta,
        MeasureProto::Gamma,
        MeasureProto::Vega,
        MeasureProto::Theta,
        MeasureProto::Rho,
        MeasureProto::DeltaShares,
    ];
    assert_eq!(measures_for_input_type("option"), Ok(expected));
}
