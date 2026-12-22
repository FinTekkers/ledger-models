//! The product class of a security (LM-634): the Java model class name for
//! its product type, e.g. `BondSecurity` or `EquitySecurity`. Backed by the
//! `product_class_by_product_type` map on the `PRODUCT_CLASS` entry of
//! catalog/fields.json; there is no mapping table in code. Same map in
//! Java / Rust / Python / JS-TS. See docs/adr/product_class_mapping.md.
//!
//! A product type with no row (`PRODUCT_TYPE_UNKNOWN`, an out-of-range
//! number) is [`ProductClassError::Unmapped`] naming the type. There is no
//! default label. A broken catalog entry is [`ProductClassError::InvalidCatalog`],
//! never a panic.

use crate::fintekkers::models::security::ProductTypeProto;
use serde_json::Value;
use std::collections::HashMap;
use std::fmt;
use std::sync::OnceLock;

const FIELDS_JSON: &str = include_str!("../../../catalog/fields.json");

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProductClassError {
    /// The product type has no row in the map. `product_type` is the
    /// `ProductTypeProto` name, or the raw number when it has no name.
    Unmapped { product_type: String },
    /// catalog/fields.json has no usable `PRODUCT_CLASS` map.
    InvalidCatalog(String),
}

impl fmt::Display for ProductClassError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ProductClassError::Unmapped { product_type } => {
                write!(f, "No product class for product_type {product_type}")
            }
            ProductClassError::InvalidCatalog(detail) => write!(f, "catalog/fields.json: {detail}"),
        }
    }
}

impl std::error::Error for ProductClassError {}

fn bad(detail: &str) -> ProductClassError {
    ProductClassError::InvalidCatalog(detail.to_string())
}

/// Parses the `PRODUCT_CLASS` entry's `product_class_by_product_type` map from
/// a whole fields.json (as JSON text).
pub fn parse_product_class_map(json: &str) -> Result<HashMap<String, String>, ProductClassError> {
    let root: Value = serde_json::from_str(json)
        .map_err(|e| ProductClassError::InvalidCatalog(format!("not valid JSON: {e}")))?;
    let entry = root
        .get("fields")
        .and_then(Value::as_array)
        .and_then(|fields| fields.iter().find(|f| f.get("name").and_then(Value::as_str) == Some("PRODUCT_CLASS")))
        .ok_or_else(|| bad("no PRODUCT_CLASS entry"))?;
    let rows = entry
        .get("product_class_by_product_type")
        .and_then(Value::as_object)
        .ok_or_else(|| bad("PRODUCT_CLASS product_class_by_product_type must be an object"))?;
    let mut map = HashMap::with_capacity(rows.len());
    for (product_type, product_class) in rows {
        let product_class = product_class
            .as_str()
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                ProductClassError::InvalidCatalog(format!(
                    "product class for {product_type} must be a non-empty string"
                ))
            })?;
        map.insert(product_type.clone(), product_class.to_string());
    }
    Ok(map)
}

/// `ProductTypeProto` name -> product class, from the embedded catalog,
/// parsed on first use.
pub fn product_class_map() -> Result<&'static HashMap<String, String>, ProductClassError> {
    static SHIPPED: OnceLock<Result<HashMap<String, String>, ProductClassError>> = OnceLock::new();
    SHIPPED
        .get_or_init(|| parse_product_class_map(FIELDS_JSON))
        .as_ref()
        .map_err(Clone::clone)
}

/// The product class for the `ProductTypeProto` value `product_type`.
pub fn product_class_for(product_type: i32) -> Result<&'static str, ProductClassError> {
    let name = ProductTypeProto::from_i32(product_type)
        .map(|t| t.as_str_name().to_string())
        .unwrap_or_else(|| product_type.to_string());
    product_class_map()?
        .get(&name)
        .map(String::as_str)
        .ok_or(ProductClassError::Unmapped { product_type: name })
}
