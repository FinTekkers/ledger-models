//! Option expiry rule (LM-687, docs/adr/option_contract.md "Expiry states"):
//! Rust counterpart of Java's `OptionExpiry`, the same in all four languages
//! (test-fixtures/golden/lm-687.json). What happened to an option lot on its
//! `expiry_date`, checked in this order:
//!
//! 1. `event_recorded`: an expiry, exercise or assignment is already booked,
//!    so [`OptionExpiryState::EventRecorded`] whatever the close.
//! 2. No close: [`OptionExpiryState::CloseMissing`]. Never a result computed
//!    from 0 or from an earlier close.
//! 3. A CALL with close > strike, or a PUT with close < strike:
//!    [`OptionExpiryState::InTheMoney`].
//! 4. Anything else, including close = strike (at the money):
//!    [`OptionExpiryState::OutOfTheMoney`].
//!
//! Close and strike are compared as exact decimals (BigInt maths on the
//! unscaled values, so 100 equals 100.00). Every result carries the option's
//! `expiry_date`.
//!
//! Pure: it reads no store, calls no service and reads no clock. LM-684
//! reuses it for short lots.

use crate::fintekkers::models::security::option_details_proto::OptionType;
use crate::fintekkers::models::security::OptionDetailsProto;
use crate::fintekkers::wrappers::models::option_rules::{EXPIRY_DATE, OPTION_TYPE, STRIKE};
use crate::fintekkers::wrappers::models::utils::decimal::{self, CompactDecimal};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use std::cmp::Ordering;
use std::fmt;

/// The direction of the lot being expired.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LotDirection {
    Long,
    Short,
}

/// What happened to the lot at expiry.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OptionExpiryState {
    EventRecorded,
    OutOfTheMoney,
    InTheMoney,
    CloseMissing,
}

impl OptionExpiryState {
    /// The state's name, the same in every language, e.g. `OUT_OF_THE_MONEY`.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            OptionExpiryState::EventRecorded => "EVENT_RECORDED",
            OptionExpiryState::OutOfTheMoney => "OUT_OF_THE_MONEY",
            OptionExpiryState::InTheMoney => "IN_THE_MONEY",
            OptionExpiryState::CloseMissing => "CLOSE_MISSING",
        }
    }

    /// The state with this name, or None for a name no language defines.
    pub fn from_str_name(name: &str) -> Option<Self> {
        [Self::EventRecorded, Self::OutOfTheMoney, Self::InTheMoney, Self::CloseMissing]
            .into_iter()
            .find(|s| s.as_str_name() == name)
    }
}

/// The state and the option's expiry_date.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OptionExpiryResult {
    pub state: OptionExpiryState,
    pub expiry_date: NaiveDate,
}

/// Typed input error from [`classify`] (docs/adr/typed-input-errors.md),
/// naming the field. Non-exhaustive: match it with a wildcard pattern.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub enum OptionExpiryError {
    /// The field is unset (an option_type that is not CALL or PUT counts as unset).
    MissingField(&'static str),
    /// The field is set but is not a valid decimal or date.
    InvalidField(&'static str),
}

impl OptionExpiryError {
    /// The field path the error is about, e.g. `option_details.strike`.
    pub fn field(&self) -> &'static str {
        match self {
            OptionExpiryError::MissingField(field) | OptionExpiryError::InvalidField(field) => field,
        }
    }
}

impl fmt::Display for OptionExpiryError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            OptionExpiryError::MissingField(field) => write!(f, "{field}: is required"),
            OptionExpiryError::InvalidField(field) => write!(f, "{field}: is not valid"),
        }
    }
}

impl std::error::Error for OptionExpiryError {}

/// Classifies an option lot at expiry.
///
/// `direction` does not change the state today; it is required so LM-684
/// calls this same rule for short lots. `raw_close` is the underlier's raw
/// traded close on expiry_date (never an adjusted close), or None when there
/// is none. `event_recorded` is true when an expiry, exercise or assignment
/// is recorded for the lot; the caller decides it from stored transactions.
///
/// Returns [`OptionExpiryError`] naming the field when option_type, strike or
/// expiry_date is missing or invalid.
pub fn classify(
    details: &OptionDetailsProto,
    direction: LotDirection,
    raw_close: Option<Decimal>,
    event_recorded: bool,
) -> Result<OptionExpiryResult, OptionExpiryError> {
    let _ = direction;
    let is_call = match OptionType::from_i32(details.option_type) {
        Some(OptionType::Call) => true,
        Some(OptionType::Put) => false,
        _ => return Err(OptionExpiryError::MissingField(OPTION_TYPE)),
    };
    let strike = strike(details)?;
    let expiry_date = expiry_date(details)?;
    let result = |state| Ok(OptionExpiryResult { state, expiry_date });

    if event_recorded {
        return result(OptionExpiryState::EventRecorded);
    }
    let Some(close) = raw_close else {
        return result(OptionExpiryState::CloseMissing);
    };
    let cmp = decimal::compare(&CompactDecimal::from(&close), &strike);
    let in_the_money = if is_call { cmp == Ordering::Greater } else { cmp == Ordering::Less };
    result(if in_the_money { OptionExpiryState::InTheMoney } else { OptionExpiryState::OutOfTheMoney })
}

fn strike(details: &OptionDetailsProto) -> Result<CompactDecimal, OptionExpiryError> {
    match details.strike.as_ref().filter(|d| !decimal::is_unset_decimal(d)) {
        None => Err(OptionExpiryError::MissingField(STRIKE)),
        Some(raw) => decimal::decode_decimal(raw).map_err(|_| OptionExpiryError::InvalidField(STRIKE)),
    }
}

fn expiry_date(details: &OptionDetailsProto) -> Result<NaiveDate, OptionExpiryError> {
    let d = details.expiry_date.as_ref().ok_or(OptionExpiryError::MissingField(EXPIRY_DATE))?;
    if !(1..=9999).contains(&d.year) {
        return Err(OptionExpiryError::InvalidField(EXPIRY_DATE));
    }
    NaiveDate::from_ymd_opt(d.year as i32, d.month, d.day).ok_or(OptionExpiryError::InvalidField(EXPIRY_DATE))
}
