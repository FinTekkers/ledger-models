//! The contract multiplier (LM-686, docs/adr/option_contract.md): Rust
//! counterpart of Java's `ContractMultiplier`, the same in all four languages.
//!
//! [`contract_multiplier`] is the only code that reads
//! `OptionDetailsProto.multiplier` for maths; callers (the cash leg, realised
//! P&L and valuation-service, VS-258) multiply by what it returns, and no
//! other code multiplies by the multiplier.
//!
//! - Not an option ([`is_option`] false): exactly `Decimal::ONE`.
//! - An option: `option_details.multiplier`, shares per contract, e.g. 100.
//! - An option whose multiplier is unset: `Error::Validation` with one
//!   violation on `option_details.multiplier`, code
//!   `OPTION_MULTIPLIER_MISSING`. Zero, negative or undecodable: the same,
//!   with code `OPTION_MULTIPLIER_INVALID`. Never a guessed 100.

use crate::fintekkers::models::security::security_proto::NonBondDetails;
use crate::fintekkers::models::security::SecurityProto;
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::option_rules::{is_option, MULTIPLIER, OPTION_MULTIPLIER_MISSING};
use crate::fintekkers::wrappers::models::utils::decimal;
use crate::fintekkers::wrappers::models::utils::errors::Error;
use crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil;
use rust_decimal::Decimal;

pub const OPTION_MULTIPLIER_INVALID: &str = "OPTION_MULTIPLIER_INVALID";

/// The multiplier for `security`: 1 for a non-option, the option's
/// multiplier for an option.
pub fn contract_multiplier(security: &SecurityProto) -> Result<Decimal, Error> {
    if !is_option(security) {
        return Ok(Decimal::ONE);
    }
    let raw = match security.non_bond_details.as_ref() {
        Some(NonBondDetails::OptionDetails(option)) => option.multiplier.as_ref(),
        _ => None,
    };
    let Some(raw) = raw.filter(|m| !decimal::is_unset_decimal(m)) else {
        return Err(invalid(
            security,
            "multiplier is required for an option: shares per contract, e.g. 100".to_string(),
            OPTION_MULTIPLIER_MISSING,
        ));
    };
    let multiplier = ProtoSerializationUtil::deserialize_decimal(raw).map_err(|e| {
        invalid(security, format!("multiplier is not a valid decimal: {e}"), OPTION_MULTIPLIER_INVALID)
    })?;
    if multiplier <= Decimal::ZERO {
        return Err(invalid(
            security,
            format!("multiplier must be positive: multiplier={multiplier}"),
            OPTION_MULTIPLIER_INVALID,
        ));
    }
    Ok(multiplier)
}

fn invalid(security: &SecurityProto, message: String, code: &str) -> Error {
    Error::Validation(vec![FieldViolationProto {
        field: MULTIPLIER.to_string(),
        object_id: security.uuid.as_ref().filter(|u| u.raw_uuid.len() == 16).cloned(),
        message,
        code: code.to_string(),
    }])
}
