//! LM-586: Z_SPREAD, G_SPREAD and CS01 are Supported on CORP_BOND, MUNI_BOND
//! and AGENCY and NotApplicable on TREASURY_FRN. Owner ruling (21 Dec):
//! CONVEXITY, MODIFIED_DURATION, DV01 and WEIGHTED_AVERAGE_LIFE are Supported
//! on MORTGAGE_BACKED, and an MbsInput whose request asks only for
//! WEIGHTED_AVERAGE_LIFE passes validation without a price. Names are written
//! out, never read from the catalog. The planned CONVERTIBLE_BOND and COCO
//! have no ProductTypeProto value; measure_support_test checks no entry
//! covers them.

use ledger_models::fintekkers::models::position::{MeasureProto, PositionProto};
use ledger_models::fintekkers::models::security::ProductTypeProto;
use ledger_models::fintekkers::models::util::LocalTimestampProto;
use ledger_models::fintekkers::requests::valuation::product_input::Input;
use ledger_models::fintekkers::requests::valuation::ProductInput;
use ledger_models::fintekkers::wrappers::models::measure_support::{measure_support, MeasureSupport};
use ledger_models::fintekkers::wrappers::models::product_inputs::{
    check_product_input, check_product_input_for, ProductInputError,
};
use ledger_models::fintekkers::wrappers::models::valuation_requests::typed;
use prost::Message;
use serde_json::Value;

const CREDIT_SPREADS: [MeasureProto; 3] = [MeasureProto::ZSpread, MeasureProto::GSpread, MeasureProto::Cs01];
const MBS_SWITCHED_ON: [MeasureProto; 4] = [
    MeasureProto::Convexity,
    MeasureProto::ModifiedDuration,
    MeasureProto::Dv01,
    MeasureProto::WeightedAverageLife,
];

fn read(relative: &str) -> Vec<u8> {
    let path = format!("{}/{relative}", env!("CARGO_MANIFEST_DIR"));
    std::fs::read(&path).unwrap_or_else(|e| panic!("read {path}: {e}"))
}

fn assert_supported_on(leaf: ProductTypeProto) {
    for measure in CREDIT_SPREADS {
        assert_eq!(measure_support(measure, leaf), Ok(MeasureSupport::Supported), "{measure:?} {leaf:?}");
    }
}

#[test]
fn credit_spreads_supported_on_corp_bond() {
    assert_supported_on(ProductTypeProto::CorpBond);
}

#[test]
fn credit_spreads_supported_on_muni_bond() {
    assert_supported_on(ProductTypeProto::MuniBond);
}

#[test]
fn credit_spreads_supported_on_agency() {
    assert_supported_on(ProductTypeProto::Agency);
}

#[test]
fn credit_spreads_not_applicable_on_treasury_frn() {
    for measure in CREDIT_SPREADS {
        assert_eq!(
            measure_support(measure, ProductTypeProto::TreasuryFrn),
            Ok(MeasureSupport::NotApplicable),
            "{measure:?}"
        );
    }
}

#[test]
fn planned_convertible_bond_and_coco_have_no_product_type() {
    assert_eq!(ProductTypeProto::from_str_name("CONVERTIBLE_BOND"), None);
    assert_eq!(ProductTypeProto::from_str_name("COCO"), None);
}

#[test]
fn mbs_measures_supported() {
    for measure in MBS_SWITCHED_ON {
        assert_eq!(
            measure_support(measure, ProductTypeProto::MortgageBacked),
            Ok(MeasureSupport::Supported),
            "{measure:?}"
        );
    }
}

#[test]
fn binding_catalog_is_byte_identical_to_source() {
    assert_eq!(read("catalog/measures.json"), read("../ledger-models-protos/catalog/measures.json"));
}

/// A WAL request's MbsInput with no clean_price and no model_yield, shared
/// with the Java, JS and Python tests.
fn mbs_without_price() -> ProductInput {
    let case: Value = serde_json::from_slice(&read("../test-fixtures/product-inputs/mbs-missing-price.json"))
        .expect("parse mbs-missing-price.json");
    let hex = case["typed"]["product_input_hex"].as_str().expect("product_input_hex");
    let bytes: Vec<u8> =
        (0..hex.len()).step_by(2).map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex")).collect();
    let input = ProductInput::decode(bytes.as_slice()).expect("decode");
    let Some(Input::Mbs(mbs)) = &input.input else { panic!("not an mbs input") };
    assert!(mbs.clean_price.is_none() && mbs.model_yield.is_none());
    input
}

fn fields(result: Result<(), ProductInputError>) -> Vec<String> {
    match result {
        Err(ProductInputError::Validation(violations)) => violations.into_iter().map(|v| v.field).collect(),
        other => panic!("expected a validation error, got {other:?}"),
    }
}

#[test]
fn wal_only_passes_without_a_price() {
    check_product_input_for(&mbs_without_price(), &[MeasureProto::WeightedAverageLife]).unwrap();
}

#[test]
fn no_measures_still_needs_a_price() {
    assert_eq!(fields(check_product_input(&mbs_without_price())), ["mbs.model_yield"]);
}

#[test]
fn any_price_measure_still_needs_a_price() {
    let cases: [&[MeasureProto]; 3] =
        [&[MeasureProto::WeightedAverageLife, MeasureProto::MarketValue], &[MeasureProto::Dv01], &[]];
    for measures in cases {
        assert_eq!(fields(check_product_input_for(&mbs_without_price(), measures)), ["mbs.model_yield"], "{measures:?}");
    }
}

#[test]
fn typed_request_for_wal_only_needs_no_price() {
    let request = typed(
        LocalTimestampProto::default(),
        mbs_without_price(),
        PositionProto::default(),
        &[MeasureProto::WeightedAverageLife],
    )
    .unwrap();
    assert_eq!(request.measures, vec![MeasureProto::WeightedAverageLife as i32]);
}

#[test]
fn typed_request_for_a_price_measure_still_needs_a_price() {
    let result = typed(
        LocalTimestampProto::default(),
        mbs_without_price(),
        PositionProto::default(),
        &[MeasureProto::WeightedAverageLife, MeasureProto::MarketValue],
    );
    assert!(matches!(result, Err(ProductInputError::Validation(_))), "{result:?}");
}
