//! LM-521 — `measure_support::measure_support` follows catalog/measures.json
//! `applies_to` and `implemented` for every measure, through the public crate
//! path. The expected status is derived here from ledger-models-protos'
//! catalog and hierarchy.json, never from a list in code.

use ledger_models::fintekkers::models::position::MeasureProto;
use ledger_models::fintekkers::models::security::ProductTypeProto;
use ledger_models::fintekkers::wrappers::models::measure_support::{
    measure_support, MeasureSupport, REASON_NOT_APPLICABLE, REASON_NOT_IMPLEMENTED,
};
use ledger_models::fintekkers::wrappers::models::product_inputs::ProductInputError;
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
        let implemented = m["implemented"].as_bool().expect("implemented");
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

// Guardrail 2: every pre-LM-529 product type x measure answer is unchanged.
#[test]
fn pre_lm529_answers_are_unchanged() {
    let before = read_json("../test-fixtures/catalog/lm-529-before.json")["measure_support"].clone();
    let before = before.as_object().expect("measure_support");
    assert_eq!(before.len(), 28);
    assert!(!before.contains_key("AGENCY"));
    for (product, row) in before {
        let product_type = ProductTypeProto::from_str_name(product).unwrap_or_else(|| panic!("{product}"));
        let row = row.as_object().expect("row");
        // LM-540 adds TAX_PROFIT_LOSS after the snapshot; see tax_profit_loss_is_never_supported.
        let measures = all_measures().into_iter().filter(|m| *m != MeasureProto::TaxProfitLoss).count();
        assert_eq!(row.len(), measures, "{product}");
        for (name, expected) in row {
            if name == "ADJUSTED_COST_BASIS" && LM536_ACB_LEAVES.contains(&product.as_str()) {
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

// ---------- LM-540: TAX_PROFIT_LOSS is never Supported ----------

#[test]
fn tax_profit_loss_is_measure_proto_32() {
    assert_eq!(MeasureProto::TaxProfitLoss as i32, 32);
}

/// NotImplemented on every leaf ADJUSTED_COST_BASIS applies to, NotApplicable
/// on every other leaf, Supported on none (applies_to is checked before
/// implemented).
#[test]
fn tax_profit_loss_is_never_supported() {
    let types = read_json("../ledger-models-protos/hierarchy.json")["product_types"].clone();
    let types = types.as_object().expect("product_types");
    let parents: HashSet<&str> = types.values().filter_map(|t| t["parent"].as_str()).collect();
    let leaves: Vec<ProductTypeProto> = (0..=255)
        .filter_map(ProductTypeProto::from_i32)
        .filter(|p| types.contains_key(p.as_str_name()) && !parents.contains(p.as_str_name()))
        .collect();
    let mut looped = 0;
    let mut not_implemented = HashSet::new();
    for product in &leaves {
        let name = product.as_str_name();
        let acb = measure_support(MeasureProto::AdjustedCostBasis, *product);
        let actual = measure_support(MeasureProto::TaxProfitLoss, *product);
        assert_ne!(actual, Ok(MeasureSupport::Supported), "{name}");
        if acb == Ok(MeasureSupport::NotApplicable) {
            assert_eq!(actual, Ok(MeasureSupport::NotApplicable), "{name}");
        } else {
            assert_eq!(actual, Ok(MeasureSupport::NotImplemented), "{name}");
            not_implemented.insert(name);
        }
        looped += 1;
    }
    assert!(looped > 0);
    assert_eq!(looped, leaves.len());
    let expected: HashSet<&str> = [
        "TREASURY_NOTE", "TREASURY_BOND", "SOVEREIGN_BOND", "CORP_BOND", "AGENCY", "MUNI_BOND", "TIPS",
        "TREASURY_FRN", "TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF",
    ]
    .into_iter()
    .collect();
    assert_eq!(not_implemented, expected);
}
