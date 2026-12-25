//! Whether the catalog supports a measure for a leaf product type (LM-521).
//! Read from the embedded catalog/measures.json alone: each entry's
//! `applies_to`, `implemented` and `not_implemented_for` fields. There is no
//! measure list in code. Same rule in Java / Rust / Python / JS-TS. See
//! docs/adr/measure_support.md.
//!
//! - `applies_to` names neither the product type nor one of its ancestors in
//!   hierarchy.json: [`MeasureSupport::NotApplicable`], even when the entry is
//!   also `implemented: false`.
//! - Otherwise `implemented: false`: [`MeasureSupport::NotImplemented`].
//! - Otherwise `not_implemented_for` names the product type or one of its
//!   ancestors: [`MeasureSupport::NotImplemented`] (LM-595). `applies_to` alone
//!   does not mean supported.
//! - Otherwise [`MeasureSupport::Supported`].
//!
//! `computed_by` is ignored: an input measure such as `DIRECTED_QUANTITY` is
//! `Supported`. `Supported` means the catalog lists the measure as implemented
//! for the product type, not that valuation-service computes it.

use crate::fintekkers::models::position::MeasureProto;
use crate::fintekkers::models::security::ProductTypeProto;
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::product_hierarchy;
use crate::fintekkers::wrappers::models::product_inputs::{
    applies_to_any, lineage, not_implemented_for_any, shipped_measures, ProductInputError,
};
use serde_json::Value;
use std::fmt;

/// Reason text for [`MeasureSupport::NotImplemented`]. Report it as-is.
pub const REASON_NOT_IMPLEMENTED: &str = "not implemented";
/// Reason text for [`MeasureSupport::NotApplicable`]. Report it as-is.
pub const REASON_NOT_APPLICABLE: &str = "not applicable";

/// What the catalog says about a measure for a leaf product type.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum MeasureSupport {
    /// `applies_to` covers the product type and the entry is `implemented: true`.
    Supported,
    /// `applies_to` covers the product type but the entry is `implemented: false`.
    NotImplemented,
    /// `applies_to` names neither the product type nor one of its ancestors.
    NotApplicable,
}

impl MeasureSupport {
    /// [`REASON_NOT_IMPLEMENTED`] or [`REASON_NOT_APPLICABLE`]; `None` for `Supported`.
    pub fn reason(&self) -> Option<&'static str> {
        match self {
            MeasureSupport::Supported => None,
            MeasureSupport::NotImplemented => Some(REASON_NOT_IMPLEMENTED),
            MeasureSupport::NotApplicable => Some(REASON_NOT_APPLICABLE),
        }
    }
}

impl fmt::Display for MeasureSupport {
    /// The reason text, or `supported` for `Supported`.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.reason().unwrap_or("supported"))
    }
}

/// The catalog's status of `measure` for the leaf `product_type`.
///
/// `Err(Validation)` with one violation on `product_type` when the product
/// type is not a leaf of hierarchy.json. `Err(InvalidRegistry)` when the
/// measure has no catalog entry or the entry is malformed: a catalog gap,
/// never a guessed status.
pub fn measure_support(measure: MeasureProto, product_type: ProductTypeProto) -> Result<MeasureSupport, ProductInputError> {
    measure_support_in(shipped_measures()?, measure, product_type)
}

/// [`measure_support`] over a given `measures` list.
fn measure_support_in(
    measures: &[Value],
    measure: MeasureProto,
    product_type: ProductTypeProto,
) -> Result<MeasureSupport, ProductInputError> {
    let leaf = product_type.as_str_name();
    if !product_hierarchy::all_product_types().iter().any(|n| n == leaf) || !product_hierarchy::descendants_of(leaf).is_empty() {
        return Err(ProductInputError::Validation(vec![FieldViolationProto {
            field: "product_type".to_string(),
            object_id: None,
            message: format!("{leaf} is not a leaf product type in hierarchy.json"),
            code: String::new(),
        }]));
    }
    let name = measure.as_str_name();
    let entry = measures
        .iter()
        .find(|m| m.get("name").and_then(Value::as_str) == Some(name))
        .ok_or_else(|| ProductInputError::InvalidRegistry(format!("catalog/measures.json has no entry for {name}")))?;
    let lineage = lineage(leaf);
    // Checked before applies_to, so a malformed not_implemented_for always fails.
    let not_implemented = not_implemented_for_any(entry, &lineage)?;
    if !applies_to_any(entry, &lineage)? {
        return Ok(MeasureSupport::NotApplicable);
    }
    match entry.get("implemented").and_then(Value::as_bool) {
        Some(true) if not_implemented => Ok(MeasureSupport::NotImplemented),
        Some(true) => Ok(MeasureSupport::Supported),
        Some(false) => Ok(MeasureSupport::NotImplemented),
        None => Err(ProductInputError::InvalidRegistry(format!(
            "catalog/measures.json: 'implemented' must be a boolean in {name}"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // R1: precedence does not rest on the UNKNOWN_MEASURE sentinel alone.
    #[test]
    fn not_applicable_wins_over_not_implemented() {
        let mut measures = shipped_measures().expect("catalog").to_vec();
        let edited = measures
            .iter_mut()
            .find(|m| {
                m["implemented"] == Value::Bool(true)
                    && measure_support(MeasureProto::from_str_name(m["name"].as_str().unwrap_or_default()).expect("enum"), ProductTypeProto::CorpBond)
                        == Ok(MeasureSupport::Supported)
            })
            .expect("a supported CORP_BOND measure");
        edited["implemented"] = Value::Bool(false);
        edited["applies_to"] = serde_json::json!(["EQUITY"]);
        let measure = MeasureProto::from_str_name(edited["name"].as_str().unwrap_or_default()).expect("enum");
        assert_eq!(measure_support_in(&measures, measure, ProductTypeProto::CorpBond), Ok(MeasureSupport::NotApplicable));
        assert_eq!(measure_support(measure, ProductTypeProto::CorpBond), Ok(MeasureSupport::Supported));
    }

    fn with_not_implemented_for(name: &str, value: Value) -> Vec<Value> {
        let mut measures = shipped_measures().expect("catalog").to_vec();
        let entry = measures.iter_mut().find(|m| m["name"] == name).expect("entry");
        entry["not_implemented_for"] = value;
        measures
    }

    // LM-595: a malformed not_implemented_for is a registry error, never a
    // silent status.
    #[test]
    fn malformed_not_implemented_for_is_a_registry_error() {
        let cases = [
            (MeasureProto::Dv01, with_not_implemented_for("DV01", serde_json::json!("MORTGAGE_BACKED"))),
            (
                MeasureProto::WeightedAverageLife,
                with_not_implemented_for("WEIGHTED_AVERAGE_LIFE", serde_json::json!(["TREASURY_NOTE"])),
            ),
        ];
        for (measure, measures) in &cases {
            for product in [ProductTypeProto::MortgageBacked, ProductTypeProto::TreasuryNote] {
                assert!(
                    matches!(measure_support_in(measures, *measure, product), Err(ProductInputError::InvalidRegistry(_))),
                    "{measure:?} {product:?}"
                );
            }
        }
    }
}
