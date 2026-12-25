use rust_decimal::{Decimal, RoundingStrategy};

use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::utils::errors::Error;

/// Decimal places of the result. Same in Java, Python and JS; see
/// docs/adr/principal_paydown_pattern.md.
const SCALE: u32 = 12;

pub const CURRENT_FACE: &str = "current_face";
pub const OLD_FACTOR: &str = "old_factor";
pub const NEW_FACTOR: &str = "new_factor";

/// Face returned when a security's factor drops from `old_factor` to `new_factor`.
///
/// amount = current_face × (old_factor − new_factor) / old_factor, i.e.
/// current_face × (1 − new_factor / old_factor). The product is exact; the one
/// division is rounded to 12 decimal places half-even with trailing zeros
/// removed. The one place this formula lives; services call it.
///
/// Returns `Error::Validation` naming `current_face`, `old_factor` or
/// `new_factor` when an input is `None`, old_factor <= 0, new_factor < 0 or
/// new_factor > old_factor, or when the product overflows `Decimal`. Nothing
/// is defaulted.
pub fn principal_paydown_amount(
    current_face: Option<Decimal>,
    old_factor: Option<Decimal>,
    new_factor: Option<Decimal>,
) -> Result<Decimal, Error> {
    let current_face = current_face.ok_or_else(|| unset(CURRENT_FACE))?;
    let old_factor = old_factor.ok_or_else(|| unset(OLD_FACTOR))?;
    let new_factor = new_factor.ok_or_else(|| unset(NEW_FACTOR))?;
    if old_factor <= Decimal::ZERO {
        return Err(invalid(OLD_FACTOR, format!("old_factor must be greater than 0, got {old_factor}")));
    }
    if new_factor < Decimal::ZERO {
        return Err(invalid(NEW_FACTOR, format!("new_factor must not be negative, got {new_factor}")));
    }
    if new_factor > old_factor {
        return Err(invalid(
            NEW_FACTOR,
            format!("new_factor {new_factor} is greater than old_factor {old_factor}"),
        ));
    }

    let returned = current_face
        .checked_mul(old_factor - new_factor)
        .ok_or_else(|| invalid(CURRENT_FACE, format!("current_face {current_face} is too large")))?;
    Ok((returned / old_factor)
        .round_dp_with_strategy(SCALE, RoundingStrategy::MidpointNearestEven)
        .normalize())
}

fn unset(field: &str) -> Error {
    invalid(field, format!("{field} is required but unset"))
}

fn invalid(field: &str, message: String) -> Error {
    Error::Validation(vec![FieldViolationProto { field: field.to_string(), object_id: None, message, code: String::new() }])
}
