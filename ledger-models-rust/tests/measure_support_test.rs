//! LM-521 — `measure_support::measure_support` follows catalog/measures.json
//! `applies_to` and `implemented` for every measure, through the public crate
//! path. The expected status is derived here from ledger-models-protos'
//! catalog and hierarchy.json, never from a list in code.

use ledger_models::fintekkers::models::position::MeasureProto;
use ledger_models::fintekkers::models::security::ProductTypeProto;
use ledger_models::fintekkers::wrappers::models::measure_support::{
    measure_support, MeasureSupport, REASON_NOT_APPLICABLE, REASON_NOT_IMPLEMENTED,
};
use ledger_models::fintekkers::wrappers::models::product_inputs::{measures_for_input_type, ProductInputError};
use serde_json::Value;
use std::collections::HashSet;

fn read_json(relative: &str) -> Value {
    let path = format!("{}/{relative}", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

/// `leaf` and its ancestors, walked from hierarchy.json parent links.
fn lineage(leaf: &str) -> HashSet<String> {
    let types = read_json("../ledger-models-protos/hierarchy.json")["product_types"].clone();
    let mut out = HashSet::new();
    let mut node = Some(leaf.to_string());
    while let Some(n) = node {
        node = types[&n]["parent"].as_str().map(str::to_string);
        out.insert(n);
    }
    out
}

// Metric line 1 (R1, R2): every catalog entry, CORP_BOND.
#[test]
fn corp_bond_status_follows_the_catalog() {
    let covering = lineage("CORP_BOND");
    let measures = read_json("../ledger-models-protos/catalog/measures.json")["measures"].clone();
    let measures = measures.as_array().expect("measures list");
    let mut seen = HashSet::new();
    let mut precedence = false;
    for m in measures {
        let name = m["name"].as_str().expect("name");
        let measure = MeasureProto::from_str_name(name).unwrap_or_else(|| panic!("{name} is not a MeasureProto name"));
        let covered = m["applies_to"].as_array().expect("applies_to").iter().any(|n| covering.contains(n.as_str().unwrap_or_default()));
        // LM-595: not_implemented_for covering the product type also means NotImplemented.
        let blocked = m.get("not_implemented_for").and_then(Value::as_array).is_some_and(|listed| {
            listed.iter().any(|n| covering.contains(n.as_str().unwrap_or_default()))
        });
        let implemented = m["implemented"].as_bool().expect("implemented") && !blocked;
        let expected = if !covered {
            MeasureSupport::NotApplicable
        } else if !implemented {
            MeasureSupport::NotImplemented
        } else {
            MeasureSupport::Supported
        };
        assert_eq!(measure_support(measure, ProductTypeProto::CorpBond), Ok(expected), "{name}");
        precedence |= !covered && !implemented;
        seen.insert(expected);
    }
    assert!(precedence, "no entry is both implemented: false and not applicable to CORP_BOND");
    for status in [MeasureSupport::Supported, MeasureSupport::NotImplemented, MeasureSupport::NotApplicable] {
        assert!(seen.contains(&status), "no CORP_BOND measure is {status:?}");
    }
}

// Metric line 2 (R5): one literal per reason, used by reason() and Display.
#[test]
fn reason_constants_and_display() {
    assert_eq!(REASON_NOT_IMPLEMENTED, "not implemented");
    assert_eq!(REASON_NOT_APPLICABLE, "not applicable");
    assert_eq!(MeasureSupport::NotImplemented.to_string(), REASON_NOT_IMPLEMENTED);
    assert_eq!(MeasureSupport::NotApplicable.to_string(), REASON_NOT_APPLICABLE);
    assert_eq!(MeasureSupport::NotImplemented.reason(), Some(REASON_NOT_IMPLEMENTED));
    assert_eq!(MeasureSupport::NotApplicable.reason(), Some(REASON_NOT_APPLICABLE));
    assert_eq!(MeasureSupport::Supported.reason(), None);
    assert_eq!(MeasureSupport::Supported.to_string(), "supported");
}

#[test]
fn product_type_outside_the_hierarchy_is_an_error() {
    match measure_support(MeasureProto::Dv01, ProductTypeProto::ProductTypeUnknown) {
        Err(ProductInputError::Validation(v)) => {
            assert_eq!(v.len(), 1);
            assert_eq!(v[0].field, "product_type");
        }
        other => panic!("expected Validation, got {other:?}"),
    }
}

// ---------- LM-529: AGENCY answers exactly as CORP_BOND ----------

/// Every MeasureProto value prost knows, from the generated enum (0..=127
/// covers it), never from catalog keys.
fn all_measures() -> Vec<MeasureProto> {
    (0..=127).filter_map(MeasureProto::from_i32).collect()
}

#[test]
fn agency_matches_corp_bond_for_every_measure() {
    let measures = all_measures();
    assert!(measures.len() >= 30, "too few MeasureProto values: {}", measures.len());
    for measure in measures {
        assert_eq!(
            measure_support(measure, ProductTypeProto::Agency),
            measure_support(measure, ProductTypeProto::CorpBond),
            "{}",
            measure.as_str_name()
        );
    }
}

#[test]
fn agency_parity_is_not_vacuous() {
    assert!(
        all_measures().into_iter().any(|m| measure_support(m, ProductTypeProto::CorpBond) == Ok(MeasureSupport::Supported)),
        "no measure is Supported for CORP_BOND"
    );
    // The one catalog row that lists leaves, edited by hand in LM-529.
    assert_eq!(measure_support(MeasureProto::AdjustedCostBasis, ProductTypeProto::Agency), Ok(MeasureSupport::Supported));
    assert_eq!(measure_support(MeasureProto::AdjustedCostBasis, ProductTypeProto::CorpBond), Ok(MeasureSupport::Supported));
}

// LM-536 adds these leaves to ADJUSTED_COST_BASIS applies_to; every other
// answer stays as it was before LM-529.
const LM536_ACB_LEAVES: [&str; 6] = ["TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF"];

#[test]
fn lm536_leaves_now_support_adjusted_cost_basis() {
    for product in LM536_ACB_LEAVES {
        let product_type = ProductTypeProto::from_str_name(product).unwrap_or_else(|| panic!("{product}"));
        assert_eq!(measure_support(MeasureProto::AdjustedCostBasis, product_type), Ok(MeasureSupport::Supported), "{product}");
    }
}

// VS-232: valuation-service computes the LM-596 MBS cost basis.
#[test]
fn mbs_supports_adjusted_cost_basis() {
    assert_eq!(measure_support(MeasureProto::AdjustedCostBasis, ProductTypeProto::MortgageBacked), Ok(MeasureSupport::Supported));
}

// LM-686: MARKET_VALUE applies to OPTION, so an EQUITY_VANILLA option is
// Supported (valuation-service VS-258).
#[test]
fn option_supports_market_value_only() {
    assert_eq!(measure_support(MeasureProto::MarketValue, ProductTypeProto::EquityVanilla), Ok(MeasureSupport::Supported));
    assert_eq!(
        measure_support(MeasureProto::YieldToMaturity, ProductTypeProto::EquityVanilla),
        Ok(MeasureSupport::NotApplicable)
    );
}

// LM-691: the catalog marks the LM-689 option measures implemented
// (valuation-service VS-262), so EQUITY_VANILLA is Supported; stock stays
// NotApplicable.
#[test]
fn lm689_option_measures_supported_on_equity_vanilla() {
    for (name, _) in LM689_OPTION_MEASURES {
        let measure = MeasureProto::from_str_name(name).expect(name);
        assert_eq!(measure_support(measure, ProductTypeProto::EquityVanilla), Ok(MeasureSupport::Supported), "{name}");
        assert_eq!(measure_support(measure, ProductTypeProto::CommonStock), Ok(MeasureSupport::NotApplicable), "{name}");
    }
}

// LM-635: valuation-service VS-251 returns the MBS pool schedule.
#[test]
fn mbs_supports_present_value_cashflows() {
    assert_eq!(
        measure_support(MeasureProto::PresentValueCashflows, ProductTypeProto::MortgageBacked),
        Ok(MeasureSupport::Supported)
    );
}

// LM-604 narrows mbs to MARKET_VALUE and YIELD_TO_MATURITY: these 9 no longer
// reach MORTGAGE_BACKED. Listed by name, never derived from the catalog.
const LM604_NOT_APPLICABLE_FOR_MBS: [&str; 9] = [
    "CURRENT_YIELD",
    "MACAULAY_DURATION",
    "PRESENT_VALUE",
    "PRESENT_VALUE_CASHFLOWS",
    "ACCRUED_INTEREST",
    "CONVEXITY",
    "DIRTY_PRICE",
    "MODIFIED_DURATION",
    "DV01",
];

// LM-595 lists MBS on these 3 again, with not_implemented_for MORTGAGE_BACKED:
// they answered NotImplemented for MBS until LM-586 (owner ruling, 21 Dec)
// switched them on.
const LM595_NOT_IMPLEMENTED_FOR_MBS: [&str; 3] = ["MODIFIED_DURATION", "CONVEXITY", "DV01"];

// LM-635 lists MBS on PRESENT_VALUE_CASHFLOWS again: valuation-service VS-251
// returns the projected pool schedule, so it answers Supported.
const LM635_SUPPORTED_FOR_MBS: [&str; 1] = ["PRESENT_VALUE_CASHFLOWS"];

#[test]
fn lm604_mbs_answers_are_not_applicable() {
    let before = read_json("../test-fixtures/catalog/lm-529-before.json")["measure_support"]["MORTGAGE_BACKED"].clone();
    for name in LM604_NOT_APPLICABLE_FOR_MBS {
        assert_eq!(before[name].as_str(), Some("SUPPORTED"), "{name}");
        let measure = MeasureProto::from_str_name(name).unwrap_or_else(|| panic!("{name}"));
        // LM-595 flips its 3 from NotApplicable to NotImplemented, and LM-586 to Supported.
        // LM-635 flips PRESENT_VALUE_CASHFLOWS to Supported (mbs_supports_present_value_cashflows).
        let expected = if LM595_NOT_IMPLEMENTED_FOR_MBS.contains(&name) || LM635_SUPPORTED_FOR_MBS.contains(&name) {
            MeasureSupport::Supported
        } else {
            MeasureSupport::NotApplicable
        };
        assert_eq!(measure_support(measure, ProductTypeProto::MortgageBacked), Ok(expected), "{name}");
    }
    for measure in [MeasureProto::MarketValue, MeasureProto::YieldToMaturity] {
        assert_eq!(measure_support(measure, ProductTypeProto::MortgageBacked), Ok(MeasureSupport::Supported), "{measure:?}");
    }
}

// Guardrail 2: every pre-LM-529 product type x measure answer is unchanged,
// except the LM-604 MBS answers.
#[test]
fn pre_lm529_answers_are_unchanged() {
    let before = read_json("../test-fixtures/catalog/lm-529-before.json")["measure_support"].clone();
    let before = before.as_object().expect("measure_support");
    assert_eq!(before.len(), 28);
    assert!(!before.contains_key("AGENCY"));
    for (product, row) in before {
        let product_type = ProductTypeProto::from_str_name(product).unwrap_or_else(|| panic!("{product}"));
        let row = row.as_object().expect("row");
        // LM-540 adds TAX_PROFIT_LOSS after the snapshot; see tax_profit_loss_matches_adjusted_cost_basis.
        // LM-551 adds YIELD_TO_WORST and YIELD_TO_NEXT_CALL; see call_yield_measures_supported_for_credit_bond.
        // LM-585 adds REALIZED_PROFIT_LOSS; see realized_profit_loss_supported_where_profit_loss_applies.
        // LM-584 adds Z_SPREAD, G_SPREAD and CS01; see credit_spreads_supported_on_the_three_leaves.
        // LM-590 adds WEIGHTED_AVERAGE_LIFE; see weighted_average_life_supported_for_mbs_only.
        // LM-668 adds MATURITY_PROFIT_LOSS and COUPON_INCOME; see lm668_measures_not_implemented_on_bonds.
        // LM-676 adds DIVIDEND_INCOME; see lm676_dividend_income_not_implemented_on_stock.
        // LM-689 adds the eight option measures; see lm689_option_measures_resolve_by_name_above_42.
        let added = [
            MeasureProto::TaxProfitLoss,
            MeasureProto::YieldToWorst,
            MeasureProto::YieldToNextCall,
            MeasureProto::RealizedProfitLoss,
            MeasureProto::ZSpread,
            MeasureProto::GSpread,
            MeasureProto::Cs01,
            MeasureProto::WeightedAverageLife,
            MeasureProto::MaturityProfitLoss,
            MeasureProto::CouponIncome,
            MeasureProto::DividendIncome,
            MeasureProto::ModelPrice,
            MeasureProto::ImpliedVolatility,
            MeasureProto::Delta,
            MeasureProto::Gamma,
            MeasureProto::Vega,
            MeasureProto::Theta,
            MeasureProto::Rho,
            MeasureProto::DeltaShares,
        ];
        let measures = all_measures().into_iter().filter(|m| !added.contains(m)).count();
        assert_eq!(row.len(), measures, "{product}");
        for (name, expected) in row {
            if name == "ADJUSTED_COST_BASIS" && LM536_ACB_LEAVES.contains(&product.as_str()) {
                continue;
            }
            // VS-232: ADJUSTED_COST_BASIS applies to MBS (mbs_supports_adjusted_cost_basis).
            if name == "ADJUSTED_COST_BASIS" && product == "MORTGAGE_BACKED" {
                continue;
            }
            if product == "MORTGAGE_BACKED" && LM604_NOT_APPLICABLE_FOR_MBS.contains(&name.as_str()) {
                continue;
            }
            // 20 Dec P&L revert: MBS dropped from PROFIT_LOSS and PROFIT_LOSS_PERCENT, as LM-604 did.
            if product == "MORTGAGE_BACKED" && (name == "PROFIT_LOSS" || name == "PROFIT_LOSS_PERCENT") {
                continue;
            }
            let measure = MeasureProto::from_str_name(name).unwrap_or_else(|| panic!("{name}"));
            let expected = match expected.as_str() {
                Some("SUPPORTED") => MeasureSupport::Supported,
                Some("NOT_IMPLEMENTED") => MeasureSupport::NotImplemented,
                Some("NOT_APPLICABLE") => MeasureSupport::NotApplicable,
                other => panic!("{product} {name}: {other:?}"),
            };
            assert_eq!(measure_support(measure, product_type), Ok(expected), "{product} {name}");
        }
    }
}

// ---------- LM-540 / LM-543: TAX_PROFIT_LOSS follows ADJUSTED_COST_BASIS ----------

#[test]
fn tax_profit_loss_is_measure_proto_32() {
    assert_eq!(MeasureProto::TaxProfitLoss as i32, 32);
}

/// LM-543: the outcome's product types, written out (never read from
/// ADJUSTED_COST_BASIS applies_to): fixed coupon bonds, TIPS, TREASURY_FRN,
/// TBILL, STRIPS and equities. SOFR and FED_FUNDS FRNs are CORP_BOND or AGENCY.
const TAX_PROFIT_LOSS_LEAVES: [&str; 14] = [
    "TREASURY_NOTE", "TREASURY_BOND", "SOVEREIGN_BOND", "CORP_BOND", "AGENCY", "MUNI_BOND", "TIPS",
    "TREASURY_FRN", "TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF",
];

/// Every ProductTypeProto value prost knows (0..=255 covers it).
fn all_product_types() -> Vec<ProductTypeProto> {
    (0..=255).filter_map(ProductTypeProto::from_i32).collect()
}

/// Names of the hierarchy.json leaves that are ProductTypeProto values.
fn leaves() -> HashSet<String> {
    let types = read_json("../ledger-models-protos/hierarchy.json")["product_types"].clone();
    let types = types.as_object().expect("product_types");
    let parents: HashSet<&str> = types.values().filter_map(|t| t["parent"].as_str()).collect();
    all_product_types()
        .into_iter()
        .map(|p| p.as_str_name().to_string())
        .filter(|n| types.contains_key(n) && !parents.contains(n.as_str()))
        .collect()
}

fn assert_product_type_error(actual: Result<MeasureSupport, ProductInputError>, name: &str) {
    match actual {
        Err(ProductInputError::Validation(v)) => {
            assert_eq!(v.iter().map(|x| x.field.as_str()).collect::<Vec<_>>(), ["product_type"], "{name}");
        }
        other => panic!("{name}: expected Validation, got {other:?}"),
    }
}

/// LM-543 metric 1: over every ProductTypeProto, TAX_PROFIT_LOSS is Supported
/// exactly where ADJUSTED_COST_BASIS is; a non-leaf gives the same
/// product_type error for both. VS-232 added MORTGAGE_BACKED to
/// ADJUSTED_COST_BASIS only, so MBS is the one exception.
#[test]
fn tax_profit_loss_matches_adjusted_cost_basis() {
    let leaves = leaves();
    let products = all_product_types();
    let mut supported = HashSet::new();
    for product in &products {
        let name = product.as_str_name();
        let acb = measure_support(MeasureProto::AdjustedCostBasis, *product);
        let actual = measure_support(MeasureProto::TaxProfitLoss, *product);
        if name == "MORTGAGE_BACKED" {
            assert_eq!((acb, actual), (Ok(MeasureSupport::Supported), Ok(MeasureSupport::NotApplicable)));
        } else if leaves.contains(name) {
            let actual = actual.unwrap_or_else(|e| panic!("{name}: {e:?}"));
            let acb = acb.unwrap_or_else(|e| panic!("{name}: {e:?}"));
            assert_eq!(actual == MeasureSupport::Supported, acb == MeasureSupport::Supported, "{name}");
            if actual == MeasureSupport::Supported {
                supported.insert(name);
            }
        } else {
            assert_product_type_error(acb, name);
            assert_product_type_error(actual, name);
        }
    }
    assert!(products.len() > leaves.len() && !leaves.is_empty());
    assert!(!supported.is_empty());
}

/// LM-543 metric 2: Supported on exactly the listed leaves, NotApplicable on
/// every other leaf, a product_type error on every non-leaf.
#[test]
fn tax_profit_loss_supported_on_listed_types_only() {
    let leaves = leaves();
    for name in TAX_PROFIT_LOSS_LEAVES {
        assert!(leaves.contains(name), "{name} is not a leaf");
    }
    let mut supported = HashSet::new();
    for product in all_product_types() {
        let name = product.as_str_name();
        let actual = measure_support(MeasureProto::TaxProfitLoss, product);
        if !leaves.contains(name) {
            assert_product_type_error(actual, name);
        } else if TAX_PROFIT_LOSS_LEAVES.contains(&name) {
            assert_eq!(actual, Ok(MeasureSupport::Supported), "{name}");
            supported.insert(name);
        } else {
            assert_eq!(actual, Ok(MeasureSupport::NotApplicable), "{name}");
        }
    }
    assert_eq!(supported, TAX_PROFIT_LOSS_LEAVES.into_iter().collect::<HashSet<_>>());
}

// ---------- LM-551: YIELD_TO_WORST (33) and YIELD_TO_NEXT_CALL (34) ----------

const CREDIT_BOND_LEAVES: [&str; 3] = ["CORP_BOND", "MUNI_BOND", "AGENCY"];

/// LM-551 metric 1: the catalog lists both measures for CREDIT_BOND,
/// implemented; measure_support answers Supported on every CREDIT_BOND leaf and
/// NotApplicable on every other leaf.
#[test]
fn call_yield_measures_supported_for_credit_bond() {
    assert_eq!(MeasureProto::YieldToWorst as i32, 33);
    assert_eq!(MeasureProto::YieldToNextCall as i32, 34);
    let catalog = read_json("../ledger-models-protos/catalog/measures.json");
    for measure in [MeasureProto::YieldToWorst, MeasureProto::YieldToNextCall] {
        let name = measure.as_str_name();
        let entries: Vec<&Value> =
            catalog["measures"].as_array().expect("measures").iter().filter(|m| m["name"] == name).collect();
        assert_eq!(entries.len(), 1, "{name}");
        assert_eq!(entries[0]["enum_value"], measure as i32, "{name}");
        assert_eq!(entries[0]["applies_to"], serde_json::json!(["CREDIT_BOND"]), "{name}");
        assert_eq!(entries[0]["implemented"], true, "{name}");
    }
    let leaves = leaves();
    let credit: HashSet<String> = leaves.iter().filter(|l| lineage(l).contains("CREDIT_BOND")).cloned().collect();
    assert_eq!(credit, CREDIT_BOND_LEAVES.iter().map(|s| s.to_string()).collect::<HashSet<_>>());
    for measure in [MeasureProto::YieldToWorst, MeasureProto::YieldToNextCall] {
        for leaf in &leaves {
            let product = ProductTypeProto::from_str_name(leaf).unwrap_or_else(|| panic!("{leaf}"));
            let expected =
                if credit.contains(leaf) { MeasureSupport::Supported } else { MeasureSupport::NotApplicable };
            assert_eq!(measure_support(measure, product), Ok(expected), "{} {leaf}", measure.as_str_name());
        }
    }
}

// ---------- LM-585, LM-622: REALIZED_PROFIT_LOSS, implemented by ledger-service ----------

/// Supported on every leaf PROFIT_LOSS applies to (LM-622: implemented,
/// computed by ledger-service), NotApplicable on every other leaf, a
/// product_type error on every non-leaf.
#[test]
fn realized_profit_loss_supported_where_profit_loss_applies() {
    let leaves = leaves();
    let mut supported = HashSet::new();
    for product in all_product_types() {
        let name = product.as_str_name();
        let actual = measure_support(MeasureProto::RealizedProfitLoss, product);
        if !leaves.contains(name) {
            assert_product_type_error(actual, name);
        } else if measure_support(MeasureProto::ProfitLoss, product) == Ok(MeasureSupport::Supported) {
            assert_eq!(actual, Ok(MeasureSupport::Supported), "{name}");
            supported.insert(name);
        } else {
            assert_eq!(actual, Ok(MeasureSupport::NotApplicable), "{name}");
        }
    }
    assert!(!supported.is_empty(), "no product type is Supported");
}

// ---------- LM-584: Z_SPREAD (36), G_SPREAD (37) and CS01 (38) ----------

const CREDIT_SPREADS: [(MeasureProto, i32); 3] =
    [(MeasureProto::ZSpread, 36), (MeasureProto::GSpread, 37), (MeasureProto::Cs01, 38)];
const CREDIT_SPREAD_LEAVES: [&str; 3] = ["CORP_BOND", "MUNI_BOND", "AGENCY"];

/// Every MeasureProto value before LM-584, by number (31 is reserved; LM-585
/// merged first and took 35).
const PRE_LM584: [(i32, &str); 34] = [
    (0, "UNKNOWN_MEASURE"), (1, "DIRECTED_QUANTITY"), (2, "MARKET_VALUE"), (3, "UNADJUSTED_COST_BASIS"),
    (4, "ADJUSTED_COST_BASIS"), (5, "CURRENT_YIELD"), (7, "YIELD_TO_MATURITY"), (8, "MACAULAY_DURATION"),
    (9, "PRESENT_VALUE"), (10, "REAL_YIELD"), (11, "INFLATION_ADJUSTED_PRINCIPAL"), (12, "PRESENT_VALUE_CASHFLOWS"),
    (13, "DISCOUNT_MARGIN"), (14, "SPREAD_DURATION"), (15, "PAR_YIELD"), (16, "SPOT_YIELD"), (17, "FORWARD_YIELD"),
    (18, "PROFIT_LOSS"), (19, "PROFIT_LOSS_PERCENT"), (20, "ACCRUED_INTEREST"), (21, "CONVEXITY"),
    (22, "DIRTY_PRICE"), (23, "CLEAN_PRICE"), (24, "MODIFIED_DURATION"), (25, "DV01"), (26, "DISCOUNT_YIELD"),
    (27, "BOND_EQUIVALENT_YIELD"), (28, "REFERENCE_CPI"), (29, "INDEX_RATIO"), (30, "INFLATION_COMPENSATION"),
    (32, "TAX_PROFIT_LOSS"), (33, "YIELD_TO_WORST"), (34, "YIELD_TO_NEXT_CALL"),
    (35, "REALIZED_PROFIT_LOSS"),
];

/// LM-584 metric 1: Z_SPREAD = 36, G_SPREAD = 37 and CS01 = 38; every value
/// before them keeps its number and name, and 31 maps to no value.
#[test]
fn credit_spread_numbers_leave_existing_values_and_31_alone() {
    for (measure, number) in CREDIT_SPREADS {
        assert_eq!(measure as i32, number, "{}", measure.as_str_name());
        assert_eq!(MeasureProto::from_i32(number), Some(measure));
    }
    for (number, name) in PRE_LM584 {
        let measure = MeasureProto::from_i32(number).unwrap_or_else(|| panic!("{number} has no value"));
        assert_eq!(measure.as_str_name(), name, "{number}");
    }
    assert_eq!(MeasureProto::from_i32(31), None);
    // LM-590 adds WEIGHTED_AVERAGE_LIFE = 39 after them, LM-668
    // MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41, LM-676
    // DIVIDEND_INCOME = 42, and LM-689 the eight option measures 43-50.
    assert_eq!(all_measures().len(), PRE_LM584.len() + CREDIT_SPREADS.len() + 4 + LM689_OPTION_MEASURES.len());
}

/// LM-584 metric 3: no catalog entry covers CONVERTIBLE_BOND or COCO through
/// the parent chain. Each lineage holds CREDIT_BOND and BOND, so
/// applies_to: ["CREDIT_BOND"] would fail here.
#[test]
fn credit_spreads_skip_convertibles_and_cocos() {
    let catalog = read_json("../ledger-models-protos/catalog/measures.json");
    for (measure, number) in CREDIT_SPREADS {
        let name = measure.as_str_name();
        let entries: Vec<&Value> =
            catalog["measures"].as_array().expect("measures").iter().filter(|m| m["name"] == name).collect();
        assert_eq!(entries.len(), 1, "{name}");
        assert_eq!(entries[0]["enum_value"], number, "{name}");
        let applies_to: HashSet<String> = entries[0]["applies_to"]
            .as_array()
            .expect("applies_to")
            .iter()
            .map(|n| n.as_str().expect("name").to_string())
            .collect();
        for leaf in ["CONVERTIBLE_BOND", "COCO"] {
            let chain = lineage(leaf);
            for node in [leaf, "CREDIT_BOND", "BOND"] {
                assert!(chain.contains(node), "{leaf} lineage lacks {node}");
            }
            assert!(applies_to.is_disjoint(&chain), "{name} covers {leaf}");
        }
    }
}

/// LM-584 listed them for CORP_BOND, MUNI_BOND and AGENCY with implemented
/// false; LM-586 switches them on, so measure_support answers Supported there
/// and NotApplicable on every other leaf.
#[test]
fn credit_spreads_supported_on_the_three_leaves() {
    for (measure, _) in CREDIT_SPREADS {
        for leaf in leaves() {
            let product = ProductTypeProto::from_str_name(&leaf).unwrap_or_else(|| panic!("{leaf}"));
            let expected = if CREDIT_SPREAD_LEAVES.contains(&leaf.as_str()) {
                MeasureSupport::Supported
            } else {
                MeasureSupport::NotApplicable
            };
            assert_eq!(measure_support(measure, product), Ok(expected), "{} {leaf}", measure.as_str_name());
        }
    }
}

/// LM-590 listed it for MORTGAGE_BACKED only, with implemented false; LM-586
/// switches it on.
#[test]
fn weighted_average_life_supported_for_mbs_only() {
    assert_eq!(MeasureProto::WeightedAverageLife as i32, 39);
    for leaf in leaves() {
        let product = ProductTypeProto::from_str_name(&leaf).unwrap_or_else(|| panic!("{leaf}"));
        let expected = if leaf == "MORTGAGE_BACKED" {
            MeasureSupport::Supported
        } else {
            MeasureSupport::NotApplicable
        };
        assert_eq!(measure_support(MeasureProto::WeightedAverageLife, product), Ok(expected), "{leaf}");
    }
}

/// LM-668 metric 5: MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41 resolve
/// by name from the generated bindings.
#[test]
fn lm668_measures_resolve_by_name() {
    assert_eq!(MeasureProto::from_str_name("MATURITY_PROFIT_LOSS"), Some(MeasureProto::MaturityProfitLoss));
    assert_eq!(MeasureProto::from_str_name("COUPON_INCOME"), Some(MeasureProto::CouponIncome));
    assert_eq!(MeasureProto::MaturityProfitLoss as i32, 40);
    assert_eq!(MeasureProto::CouponIncome as i32, 41);
}

/// LM-668: both are listed for GOV_BOND and CREDIT_BOND with implemented
/// false until ledger-service computes them (LS-306), so a service that asks
/// for them on a bond gets NotImplemented, and NotApplicable elsewhere.
#[test]
fn lm668_measures_not_implemented_on_bonds() {
    for measure in [MeasureProto::MaturityProfitLoss, MeasureProto::CouponIncome] {
        for bond in [
            ProductTypeProto::Tbill,
            ProductTypeProto::TreasuryNote,
            ProductTypeProto::Tips,
            ProductTypeProto::CorpBond,
        ] {
            assert_eq!(
                measure_support(measure, bond),
                Ok(MeasureSupport::NotImplemented),
                "{} {:?}",
                measure.as_str_name(),
                bond
            );
        }
        assert_eq!(
            measure_support(measure, ProductTypeProto::CommonStock),
            Ok(MeasureSupport::NotApplicable),
            "{}",
            measure.as_str_name()
        );
    }
}

// LM-595: WEIGHTED_AVERAGE_LIFE and the MBS risk measures, switched on for
// MBS by LM-586 (owner ruling, 21 Dec).
#[test]
fn lm595_wal_and_mbs_risk_statuses() {
    let wal = MeasureProto::WeightedAverageLife;
    assert_eq!(measure_support(wal, ProductTypeProto::MortgageBacked), Ok(MeasureSupport::Supported));
    assert_eq!(measure_support(wal, ProductTypeProto::TreasuryNote), Ok(MeasureSupport::NotApplicable));
    for name in LM595_NOT_IMPLEMENTED_FOR_MBS {
        let measure = MeasureProto::from_str_name(name).unwrap_or_else(|| panic!("{name}"));
        assert_eq!(measure_support(measure, ProductTypeProto::MortgageBacked), Ok(MeasureSupport::Supported), "{name}");
        assert_eq!(measure_support(measure, ProductTypeProto::TreasuryNote), Ok(MeasureSupport::Supported), "{name}");
    }
}

#[test]
fn lm595_mbs_input_type_measures_unchanged() {
    let expected: Vec<MeasureProto> = read_json("../test-fixtures/catalog/measures-for-input-type.json")["input_types"]["mbs"]
        .as_array()
        .expect("mbs list")
        .iter()
        .map(|n| MeasureProto::from_str_name(n.as_str().unwrap_or_default()).expect("measure"))
        .collect();
    assert_eq!(measures_for_input_type("mbs"), Ok(expected));
}

/// LM-676 metric 3: DIVIDEND_INCOME = 42 resolves by name and is in the
/// catalog for STOCK with implemented false (ledger-service computes it), so
/// a service that asks for it on a stock gets NotImplemented, and
/// NotApplicable on a bond.
#[test]
fn lm676_dividend_income_not_implemented_on_stock() {
    assert_eq!(MeasureProto::from_str_name("DIVIDEND_INCOME"), Some(MeasureProto::DividendIncome));
    assert_eq!(MeasureProto::DividendIncome as i32, 42);
    for stock in [
        ProductTypeProto::CommonStock,
        ProductTypeProto::PreferredStock,
        ProductTypeProto::Adr,
        ProductTypeProto::Etf,
    ] {
        assert_eq!(measure_support(MeasureProto::DividendIncome, stock), Ok(MeasureSupport::NotImplemented), "{stock:?}");
    }
    assert_eq!(measure_support(MeasureProto::DividendIncome, ProductTypeProto::Tbill), Ok(MeasureSupport::NotApplicable));
}

/// LM-689: the option measures, in measure.proto order, written out (never
/// read from the bindings).
const LM689_OPTION_MEASURES: [(&str, i32); 8] = [
    ("MODEL_PRICE", 43),
    ("IMPLIED_VOLATILITY", 44),
    ("DELTA", 45),
    ("GAMMA", 46),
    ("VEGA", 47),
    ("THETA", 48),
    ("RHO", 49),
    ("DELTA_SHARES", 50),
];

/// LM-689 metric 1: each option measure resolves by name to its number in
/// measure.proto, after DIVIDEND_INCOME = 42.
#[test]
fn lm689_option_measures_resolve_by_name_above_42() {
    for (name, number) in LM689_OPTION_MEASURES {
        let measure = MeasureProto::from_str_name(name).unwrap_or_else(|| panic!("{name} has no value"));
        assert_eq!(measure as i32, number, "{name}");
        assert!(number > 42, "{name}");
    }
}
