//! Agency MBS program conventions (LM-588): payment delay, record-date rule
//! and day count per `MbsProgramProto`, read from the
//! `mbs_program_conventions` section of ledger-models-protos/hierarchy.json.
//! Same rules in Java / Rust / Python / JS-TS. See
//! docs/adr/mbs_program_conventions.md.
//!
//! A broken section is [`ProductInputError::InvalidRegistry`] on first use,
//! like `day_count`. A lookup for an unset, unknown or unlisted program is
//! [`ProductInputError::Validation`] on `mbs_extension.program`; nothing falls
//! back to `agency`, bond conventions or `default_day_count`.

use crate::fintekkers::models::security::{DayCountConventionProto, MbsProgramProto, ProductTypeProto, SecurityProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::product_inputs::ProductInputError;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

const HIERARCHY_JSON: &str = include_str!("../../../hierarchy.json");

const SECTION: &str = "mbs_program_conventions";

/// The record-date rule codes a row may use.
pub const RECORD_DATE_RULES: &[&str] = &["LAST_BUSINESS_DAY_PRIOR_MONTH"];

const FIELDS: &[&str] = &["day_count", "payment_delay_days", "record_date_rule"];

/// One program's conventions.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MbsProgramConvention {
    /// Days from the first day of the pool month to the payment date.
    pub payment_delay_days: u32,
    /// A record-date rule code, e.g. `LAST_BUSINESS_DAY_PRIOR_MONTH`.
    pub record_date_rule: String,
    /// The accrual day count.
    pub day_count: DayCountConventionProto,
}

/// A parsed, checked `mbs_program_conventions` section: program -> convention.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MbsProgramConventions {
    entries: BTreeMap<MbsProgramProto, MbsProgramConvention>,
}

impl MbsProgramConventions {
    /// program -> convention, as written in the section.
    pub fn entries(&self) -> &BTreeMap<MbsProgramProto, MbsProgramConvention> {
        &self.entries
    }

    /// The conventions for an `MbsProgramProto` value (prost stores it as
    /// `i32`). `Err(Validation)` on `mbs_extension.program` when it is
    /// `UNKNOWN_MBS_PROGRAM` (unset), a number this build does not know, or has
    /// no row.
    pub fn convention_for(&self, program: i32) -> Result<MbsProgramConvention, ProductInputError> {
        let known = MbsProgramProto::from_i32(program)
            .ok_or_else(|| invalid("mbs_extension.program", format!("program {program} is a value this build does not know")))?;
        if known == MbsProgramProto::UnknownMbsProgram {
            return Err(invalid("mbs_extension.program", "program is required (got UNKNOWN_MBS_PROGRAM)".to_string()));
        }
        self.entries.get(&known).cloned().ok_or_else(|| {
            invalid(
                "mbs_extension.program",
                format!("program {} has no row in hierarchy.json {SECTION}", known.as_str_name()),
            )
        })
    }

    /// The conventions for the security's `mbs_extension.program`.
    /// `Err(Validation)` on `mbs_extension` when the security is not
    /// `MORTGAGE_BACKED` or has no `mbs_extension`, else as
    /// [`Self::convention_for`].
    pub fn convention_for_security(&self, security: &SecurityProto) -> Result<MbsProgramConvention, ProductInputError> {
        if security.product_type != ProductTypeProto::MortgageBacked as i32 {
            return Err(invalid(
                "mbs_extension",
                format!("product_type {} is not MORTGAGE_BACKED", security.product_type),
            ));
        }
        let ext = security
            .mbs_extension
            .as_ref()
            .ok_or_else(|| invalid("mbs_extension", "mbs_extension is required".to_string()))?;
        self.convention_for(ext.program)
    }
}

fn bad(detail: String) -> ProductInputError {
    ProductInputError::InvalidRegistry(format!("{SECTION}: {detail}"))
}

fn invalid(field: &str, message: String) -> ProductInputError {
    ProductInputError::Validation(vec![FieldViolationProto { field: field.to_string(), object_id: None, message, code: String::new() }])
}

/// Parses and checks an `mbs_program_conventions` section (as JSON text). A
/// key that is not an `MbsProgramProto` name or is `UNKNOWN_MBS_PROGRAM`, or a
/// row that is not exactly `payment_delay_days` (a positive integer),
/// `record_date_rule` (a known rule) and `day_count` (a
/// `DayCountConventionProto` name other than `UNKNOWN_DAY_COUNT`), is
/// `InvalidRegistry`. A missing row is not an error here: its lookup is.
pub fn parse_mbs_program_conventions(json: &str) -> Result<MbsProgramConventions, ProductInputError> {
    let section: Value = serde_json::from_str(json).map_err(|e| bad(format!("not valid JSON: {e}")))?;
    let section = section.as_object().ok_or_else(|| bad("section must be an object".to_string()))?;
    let mut entries = BTreeMap::new();
    for (name, row) in section {
        let program = MbsProgramProto::from_str_name(name)
            .filter(|p| *p != MbsProgramProto::UnknownMbsProgram)
            .ok_or_else(|| bad(format!("key '{name}' is not an MbsProgramProto program")))?;
        entries.insert(program, parse_row(name, row)?);
    }
    Ok(MbsProgramConventions { entries })
}

fn parse_row(name: &str, row: &Value) -> Result<MbsProgramConvention, ProductInputError> {
    let row = row.as_object().ok_or_else(|| bad(format!("row {name} must be an object")))?;
    let keys: BTreeSet<&str> = row.keys().map(String::as_str).collect();
    if keys != FIELDS.iter().copied().collect() {
        return Err(bad(format!("row {name} must have exactly the fields {FIELDS:?}, got {keys:?}")));
    }
    let delay = row.get("payment_delay_days").unwrap_or(&Value::Null);
    let payment_delay_days = delay
        .as_u64()
        .filter(|d| *d > 0)
        .and_then(|d| u32::try_from(d).ok())
        .ok_or_else(|| bad(format!("row {name} payment_delay_days {delay} is not a positive whole number")))?;
    let rule = row.get("record_date_rule").unwrap_or(&Value::Null);
    let record_date_rule = rule
        .as_str()
        .filter(|r| RECORD_DATE_RULES.contains(r))
        .ok_or_else(|| bad(format!("row {name} record_date_rule {rule} is not one of {RECORD_DATE_RULES:?}")))?
        .to_string();
    let day_count_value = row.get("day_count").unwrap_or(&Value::Null);
    let day_count = day_count_value
        .as_str()
        .and_then(DayCountConventionProto::from_str_name)
        .filter(|c| *c != DayCountConventionProto::UnknownDayCount)
        .ok_or_else(|| {
            bad(format!(
                "row {name} day_count {day_count_value} is not a DayCountConventionProto name other than UNKNOWN_DAY_COUNT"
            ))
        })?;
    Ok(MbsProgramConvention { payment_delay_days, record_date_rule, day_count })
}

/// Parses and checks the `mbs_program_conventions` section of a whole
/// hierarchy.json (as JSON text). A root without the section is `InvalidRegistry`.
pub fn mbs_program_conventions_from_hierarchy(json: &str) -> Result<MbsProgramConventions, ProductInputError> {
    let root: Value = serde_json::from_str(json).map_err(|e| bad(format!("hierarchy.json failed to parse: {e}")))?;
    let section = root.get(SECTION).ok_or_else(|| bad("section missing from hierarchy.json".to_string()))?;
    parse_mbs_program_conventions(&section.to_string())
}

/// The shipped `mbs_program_conventions` section, parsed and checked on first use.
pub fn shipped_mbs_program_conventions() -> Result<&'static MbsProgramConventions, ProductInputError> {
    static SHIPPED: OnceLock<Result<MbsProgramConventions, ProductInputError>> = OnceLock::new();
    SHIPPED
        .get_or_init(|| mbs_program_conventions_from_hierarchy(HIERARCHY_JSON))
        .as_ref()
        .map_err(Clone::clone)
}

/// The shipped conventions for an `MbsProgramProto` value. See
/// [`MbsProgramConventions::convention_for`].
pub fn convention_for(program: i32) -> Result<MbsProgramConvention, ProductInputError> {
    shipped_mbs_program_conventions()?.convention_for(program)
}

/// The shipped conventions for the security's `mbs_extension.program`. See
/// [`MbsProgramConventions::convention_for_security`].
pub fn convention_for_security(security: &SecurityProto) -> Result<MbsProgramConvention, ProductInputError> {
    shipped_mbs_program_conventions()?.convention_for_security(security)
}
