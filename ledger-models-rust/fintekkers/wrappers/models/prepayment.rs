//! CPR to PSA for an agency MBS pool's history (LM-590). Same rule in Java /
//! Rust / Python / JS-TS, driven by one golden fixture
//! (test-fixtures/prepayment/cpr-to-psa.json). See
//! docs/adr/mbs_pool_history_and_prepayment.md and the
//! `PrepaymentAssumptionProto` comment in product_inputs.proto (the spec).
//!
//! ```text
//! PSA = 100 × avgCPR / (6 × min(WALA, 30) / 30)
//! ```
//!
//! avgCPR is the mean `cpr` (a percentage, 6 = 6% CPR) of the latest 3 months
//! by month; WALA is the latest month's `wala`. Only the latest WALA is used.
//! The result is rounded to 6 decimal places, half-even, from exact integer
//! arithmetic (500 × ΣCPR / (3 × min(WALA, 30))), so every language gives the
//! same digits; trailing zeros are dropped (100, not 100.000000).
//!
//! A pure helper: the builder ([`for_security_mbs`]) never calls it. Callers
//! derive the speed first and pass it in.
//!
//! [`for_security_mbs`]: crate::fintekkers::wrappers::models::product_inputs::for_security_mbs

use crate::fintekkers::models::util::{DecimalValueProto, LocalDateProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::requests::valuation::{
    PoolMonthProto, PrepaymentAssumptionProto, PrepaymentConventionProto, PrepaymentSourceProto,
};
use crate::fintekkers::wrappers::models::product_inputs::ProductInputError;
use crate::fintekkers::wrappers::models::utils::decimal::{
    decode_decimal, encode_decimal, is_unset_decimal, CompactDecimal,
};
use num_bigint::{BigInt, Sign};
use std::collections::HashSet;

/// The field every [`cpr_to_psa`] error names.
pub const FIELD: &str = "history";

const MONTHS: usize = 3;
const RAMP_MONTHS: i32 = 30;
const PLACES: u32 = 6;

/// The PSA speed (100 = 100% PSA) of the latest 3 months of `history`, in any
/// order. `Err(Validation)` on `history` for fewer than 3 months, a month with
/// no month, a duplicate month, a missing, malformed or negative cpr in the
/// latest 3, or a latest wala of 0 or less.
pub fn cpr_to_psa(history: &[PoolMonthProto]) -> Result<DecimalValueProto, ProductInputError> {
    if history.len() < MONTHS {
        return Err(bad(format!(
            "cprToPsa needs at least {MONTHS} months of history, got {}",
            history.len()
        )));
    }
    let mut keyed: Vec<((u32, u32, u32), &PoolMonthProto)> = Vec::with_capacity(history.len());
    let mut seen = HashSet::new();
    for month in history {
        let Some(d) = &month.month else {
            return Err(bad("every history month needs its month".to_string()));
        };
        let key = key(d);
        if !seen.insert(key) {
            return Err(bad(format!("duplicate history month {}", iso(key))));
        }
        keyed.push((key, month));
    }
    keyed.sort_by_key(|k| std::cmp::Reverse(k.0));
    let latest = &keyed[..MONTHS];
    let mut cprs = Vec::with_capacity(MONTHS);
    for (key, month) in latest {
        let when = iso(*key);
        let cpr = match &month.cpr {
            Some(c) if !is_unset_decimal(c) => {
                decode_decimal(c).map_err(|e| bad(format!("history month {when} has a malformed cpr: {e}")))?
            }
            _ => return Err(bad(format!("history month {when} has no cpr"))),
        };
        if cpr.unscaled.sign() == Sign::Minus {
            return Err(bad(format!("history month {when} has a negative cpr {}", cpr.to_canonical_string())));
        }
        cprs.push(cpr);
    }
    let wala = latest[0].1.wala;
    if wala <= 0 {
        return Err(bad(format!("the latest history month needs a wala above 0, got {wala}")));
    }
    Ok(encode_decimal(&psa(&cprs, wala.min(RAMP_MONTHS))))
}

/// `{PSA, cpr_to_psa(history), DERIVED}`: the prepayment assumption to pass
/// to [`for_security_mbs`]. Fails as [`cpr_to_psa`] does.
///
/// [`for_security_mbs`]: crate::fintekkers::wrappers::models::product_inputs::for_security_mbs
pub fn derived_psa(history: &[PoolMonthProto]) -> Result<PrepaymentAssumptionProto, ProductInputError> {
    Ok(PrepaymentAssumptionProto {
        convention: PrepaymentConventionProto::Psa as i32,
        speed: Some(cpr_to_psa(history)?),
        source: PrepaymentSourceProto::Derived as i32,
    })
}

/// 500 × Σcprs / (3 × ramp), rounded half-even to `PLACES`, exact.
fn psa(cprs: &[CompactDecimal], ramp: i32) -> CompactDecimal {
    let ten = BigInt::from(10);
    let scale = cprs.iter().map(|c| c.scale).max().unwrap_or(0);
    let total: BigInt = cprs.iter().map(|c| &c.unscaled * ten.pow(scale - c.scale)).sum();
    let numerator = BigInt::from(500) * total * ten.pow(PLACES);
    let denominator = BigInt::from(MONTHS as i64 * ramp as i64) * ten.pow(scale);
    let mut quotient = &numerator / &denominator;
    let remainder = &numerator % &denominator;
    let twice = remainder * 2;
    let odd = (&quotient % 2u32).sign() != Sign::NoSign;
    if twice > denominator || (twice == denominator && odd) {
        quotient += 1;
    }
    let mut places = PLACES;
    while places > 0 && (&quotient % 10u32).sign() == Sign::NoSign {
        quotient /= 10u32;
        places -= 1;
    }
    CompactDecimal { unscaled: quotient, scale: places }
}

fn key(d: &LocalDateProto) -> (u32, u32, u32) {
    (d.year, d.month, d.day)
}

fn iso(key: (u32, u32, u32)) -> String {
    format!("{:04}-{:02}-{:02}", key.0, key.1, key.2)
}

fn bad(message: String) -> ProductInputError {
    ProductInputError::Validation(vec![FieldViolationProto { field: FIELD.to_string(), object_id: None, message, code: String::new() }])
}
