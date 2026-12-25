//! Option contract rules (LM-685, docs/adr/option_contract.md): Rust
//! counterpart of Java's `OptionRules`. Pure: proto in, violations out, no
//! calls.
//!
//! [`option_violations`] runs only for an option: option_details set, or
//! product_type a descendant of OPTION in hierarchy.json. Every other security
//! gets an empty Vec. Each violation carries a stable `code`, the same in all
//! four languages (test-fixtures/golden/lm-685.json). `validate_security`
//! calls it.
//!
//! [`build_osi_symbol`] builds the OCC OSI symbol from the contract fields:
//! root_symbol padded to 6, expiry YYMMDD, C or P, strike x 1000 in 8 digits,
//! e.g. `AMZN  261016C00265000`. BigInt maths only, never a float.

use crate::fintekkers::models::security::option_details_proto::OptionType;
use crate::fintekkers::models::security::security_proto::NonBondDetails;
use crate::fintekkers::models::security::{IdentifierTypeProto, OptionDetailsProto, ProductTypeProto, SecurityProto};
use crate::fintekkers::models::util::{DecimalValueProto, UuidProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::product_hierarchy::is_descendant_of;
use crate::fintekkers::wrappers::models::utils::decimal::{self, CompactDecimal};
use chrono::{Datelike, NaiveDate};
use num_bigint::BigInt;

pub const PRODUCT_TYPE: &str = "product_type";
pub const OPTION_DETAILS: &str = "option_details";
pub const OPTION_TYPE: &str = "option_details.option_type";
pub const STRIKE: &str = "option_details.strike";
pub const EXPIRY_DATE: &str = "option_details.expiry_date";
pub const MULTIPLIER: &str = "option_details.multiplier";
pub const ROOT_SYMBOL: &str = "option_details.root_symbol";
pub const UNDERLIER: &str = "option_details.underlier";
pub const UNDERLIER_PRODUCT_TYPE: &str = "option_details.underlier_product_type";

pub const OPTION_DETAILS_MISSING: &str = "OPTION_DETAILS_MISSING";
pub const OPTION_PRODUCT_TYPE_MISMATCH: &str = "OPTION_PRODUCT_TYPE_MISMATCH";
pub const OPTION_TYPE_MISSING: &str = "OPTION_TYPE_MISSING";
pub const OPTION_STRIKE_INVALID: &str = "OPTION_STRIKE_INVALID";
pub const OPTION_EXPIRY_MISSING: &str = "OPTION_EXPIRY_MISSING";
pub const OPTION_MULTIPLIER_MISSING: &str = "OPTION_MULTIPLIER_MISSING";
pub const OPTION_MULTIPLIER_NOT_100: &str = "OPTION_MULTIPLIER_NOT_100";
pub const OPTION_ROOT_INVALID: &str = "OPTION_ROOT_INVALID";
pub const OPTION_ROOT_ADJUSTED: &str = "OPTION_ROOT_ADJUSTED";
pub const OPTION_UNDERLIER_MISSING: &str = "OPTION_UNDERLIER_MISSING";
pub const OPTION_UNDERLIER_TYPE_MISSING: &str = "OPTION_UNDERLIER_TYPE_MISSING";
pub const OPTION_UNDERLIER_INDEX: &str = "OPTION_UNDERLIER_INDEX";
pub const OPTION_UNDERLIER_FX: &str = "OPTION_UNDERLIER_FX";
pub const OPTION_UNDERLIER_UNSUPPORTED: &str = "OPTION_UNDERLIER_UNSUPPORTED";
pub const OPTION_OSI_MISMATCH: &str = "OPTION_OSI_MISMATCH";

/// Every code above, for parity tests.
pub const ALL_CODES: [&str; 15] = [
    OPTION_DETAILS_MISSING,
    OPTION_PRODUCT_TYPE_MISMATCH,
    OPTION_TYPE_MISSING,
    OPTION_STRIKE_INVALID,
    OPTION_EXPIRY_MISSING,
    OPTION_MULTIPLIER_MISSING,
    OPTION_MULTIPLIER_NOT_100,
    OPTION_ROOT_INVALID,
    OPTION_ROOT_ADJUSTED,
    OPTION_UNDERLIER_MISSING,
    OPTION_UNDERLIER_TYPE_MISSING,
    OPTION_UNDERLIER_INDEX,
    OPTION_UNDERLIER_FX,
    OPTION_UNDERLIER_UNSUPPORTED,
    OPTION_OSI_MISMATCH,
];

const SUPPORTED_UNDERLIERS: [ProductTypeProto; 3] =
    [ProductTypeProto::CommonStock, ProductTypeProto::Adr, ProductTypeProto::Etf];
const FX_UNDERLIERS: [ProductTypeProto; 2] = [ProductTypeProto::Currency, ProductTypeProto::FxSpot];
const ROOT_MAX: usize = 6;
/// strike x 1000 fills 8 OSI digits.
const STRIKE_MILLI_MAX: u64 = 99_999_999;

/// The path of one identifier's value, e.g. `identifiers[0].identifier_value`.
pub fn identifier_field(index: usize) -> String {
    format!("identifiers[{index}].identifier_value")
}

fn option_details(proto: &SecurityProto) -> Option<&OptionDetailsProto> {
    match proto.non_bond_details.as_ref() {
        Some(NonBondDetails::OptionDetails(option)) => Some(option),
        _ => None,
    }
}

/// True when option_details is set or product_type is under OPTION.
pub fn is_option(proto: &SecurityProto) -> bool {
    option_details(proto).is_some() || is_descendant_of(&name_of(proto.product_type), "OPTION")
}

/// Every option rule violation, in rule order; empty for a non-option.
pub fn option_violations(proto: &SecurityProto, id: Option<&UuidProto>) -> Vec<FieldViolationProto> {
    let violation = |field: &str, message: String, code: &str| FieldViolationProto {
        field: field.to_string(),
        object_id: id.cloned(),
        message,
        code: code.to_string(),
    };
    let mut out = Vec::new();
    if !is_option(proto) {
        return out;
    }
    let product_type = name_of(proto.product_type);
    let Some(option) = option_details(proto) else {
        out.push(violation(
            OPTION_DETAILS,
            format!("option_details is required for product_type {product_type}"),
            OPTION_DETAILS_MISSING,
        ));
        return out;
    };

    if proto.product_type != ProductTypeProto::ProductTypeUnknown as i32 && !is_descendant_of(&product_type, "OPTION") {
        out.push(violation(
            PRODUCT_TYPE,
            format!(
                "product_type must be an option type such as EQUITY_VANILLA when option_details is set: product_type={product_type}"
            ),
            OPTION_PRODUCT_TYPE_MISMATCH,
        ));
    }

    let mut osi_inputs_valid = true;
    if option_type_letter(option).is_none() {
        osi_inputs_valid = false;
        out.push(violation(OPTION_TYPE, "option_type must be CALL or PUT".to_string(), OPTION_TYPE_MISSING));
    }
    if strike_milli(option).is_none() {
        osi_inputs_valid = false;
        out.push(violation(
            STRIKE,
            format!(
                "strike must be a price per share above 0 and below 100000 with at most 3 decimal places: strike={}",
                decimal_text(option.strike.as_ref())
            ),
            OPTION_STRIKE_INVALID,
        ));
    }
    if expiry(option).is_none() {
        osi_inputs_valid = false;
        out.push(violation(
            EXPIRY_DATE,
            "expiry_date is required and must be a valid date".to_string(),
            OPTION_EXPIRY_MISSING,
        ));
    }

    match option.multiplier.as_ref().filter(|m| !decimal::is_unset_decimal(m)) {
        None => out.push(violation(
            MULTIPLIER,
            "multiplier is required: shares per contract, 100 for a listed US equity option".to_string(),
            OPTION_MULTIPLIER_MISSING,
        )),
        Some(raw) => {
            let hundred = CompactDecimal { unscaled: BigInt::from(100), scale: 0 };
            let is_100 = decimal::decode_decimal(raw).map(|m| decimal::compare(&m, &hundred).is_eq()).unwrap_or(false);
            if !is_100 {
                out.push(violation(
                    MULTIPLIER,
                    format!("multiplier must be 100 shares per contract: multiplier={}", decimal_text(Some(raw))),
                    OPTION_MULTIPLIER_NOT_100,
                ));
            }
        }
    }

    let root = option.root_symbol.as_str();
    if !root_is_valid(root) {
        osi_inputs_valid = false;
        out.push(violation(
            ROOT_SYMBOL,
            format!("root_symbol must be 1 to 6 characters, A-Z then optional digits: root_symbol='{root}'"),
            OPTION_ROOT_INVALID,
        ));
    } else if root.ends_with(|c: char| c.is_ascii_digit()) {
        osi_inputs_valid = false;
        out.push(violation(
            ROOT_SYMBOL,
            format!(
                "root_symbol ends in a digit, which marks an adjusted contract; adjusted options are not supported: root_symbol={root}"
            ),
            OPTION_ROOT_ADJUSTED,
        ));
    }

    let has_underlier = option
        .underlier
        .as_ref()
        .and_then(|u| u.uuid.as_ref())
        .map(|u| u.raw_uuid.len() == 16)
        .unwrap_or(false);
    if !has_underlier {
        out.push(violation(
            UNDERLIER,
            "underlier is required: a link with a 16-byte uuid".to_string(),
            OPTION_UNDERLIER_MISSING,
        ));
    }
    if let Some((message, code)) = underlier_type_problem(option.underlier_product_type) {
        out.push(violation(UNDERLIER_PRODUCT_TYPE, message, code));
    }

    // The OSI check runs only when every OSI input passed its own rule.
    let symbol = if osi_inputs_valid { build_osi_symbol(option) } else { None };
    if let Some(symbol) = symbol {
        for (i, identifier) in proto.identifiers.iter().enumerate() {
            if identifier.identifier_type == IdentifierTypeProto::Osi as i32 && identifier.identifier_value != symbol {
                out.push(violation(
                    &identifier_field(i),
                    format!(
                        "OSI identifier must equal the symbol built from option_details: identifier='{}', built='{}'",
                        identifier.identifier_value, symbol
                    ),
                    OPTION_OSI_MISMATCH,
                ));
            }
        }
    }
    out
}

/// The OSI symbol, e.g. `AMZN  261016C00265000`, or None when an input is
/// missing or invalid (option_type, strike, expiry_date, root_symbol). An
/// adjusted root (AMZN1) still builds. Never panics.
pub fn build_osi_symbol(option: &OptionDetailsProto) -> Option<String> {
    let letter = option_type_letter(option)?;
    let milli = strike_milli(option)?;
    let date = expiry(option)?;
    let root = option.root_symbol.as_str();
    if !root_is_valid(root) {
        return None;
    }
    Some(format!(
        "{root:<6}{:02}{:02}{:02}{letter}{milli:08}",
        date.year() % 100,
        date.month(),
        date.day()
    ))
}

fn underlier_type_problem(value: i32) -> Option<(String, &'static str)> {
    if value == ProductTypeProto::ProductTypeUnknown as i32 {
        return Some((
            "underlier_product_type is required: COMMON_STOCK, ADR or ETF".to_string(),
            OPTION_UNDERLIER_TYPE_MISSING,
        ));
    }
    let known = ProductTypeProto::from_i32(value);
    if known.map(|t| SUPPORTED_UNDERLIERS.contains(&t)).unwrap_or(false) {
        return None;
    }
    let name = name_of(value);
    if is_descendant_of(&name, "INDEX") {
        return Some((format!("index options are not supported: underlier_product_type={name}"), OPTION_UNDERLIER_INDEX));
    }
    if known.map(|t| FX_UNDERLIERS.contains(&t)).unwrap_or(false) {
        return Some((format!("FX options are not supported: underlier_product_type={name}"), OPTION_UNDERLIER_FX));
    }
    Some((
        format!("underlier_product_type must be COMMON_STOCK, ADR or ETF: underlier_product_type={name}"),
        OPTION_UNDERLIER_UNSUPPORTED,
    ))
}

fn option_type_letter(option: &OptionDetailsProto) -> Option<char> {
    match OptionType::from_i32(option.option_type) {
        Some(OptionType::Call) => Some('C'),
        Some(OptionType::Put) => Some('P'),
        _ => None,
    }
}

/// strike x 1000 as an exact integer, or None when the strike is unset, not
/// a valid decimal, not above 0, has more than 3 decimal places of value, or
/// is 100000 or more.
fn strike_milli(option: &OptionDetailsProto) -> Option<u64> {
    let raw = option.strike.as_ref()?;
    let strike = decimal::decode_decimal(raw).ok()?;
    let zero = BigInt::from(0);
    if strike.unscaled <= zero {
        return None;
    }
    let milli = if strike.scale <= 3 {
        strike.unscaled * BigInt::from(10).pow(3 - strike.scale)
    } else {
        let divisor = BigInt::from(10).pow(strike.scale - 3);
        if &strike.unscaled % &divisor != zero {
            return None;
        }
        strike.unscaled / divisor
    };
    u64::try_from(milli).ok().filter(|m| *m <= STRIKE_MILLI_MAX)
}

/// The expiry date, or None when unset or invalid: a year outside 1-9999
/// (Python's date range, so all four languages agree), or no such day.
fn expiry(option: &OptionDetailsProto) -> Option<NaiveDate> {
    let d = option.expiry_date.as_ref()?;
    if !(1..=9999).contains(&d.year) {
        return None;
    }
    NaiveDate::from_ymd_opt(d.year as i32, d.month, d.day)
}

/// OCC root: 1 to 6 characters, letters then optional digits; a digit marks
/// an adjusted contract (AMZN1).
fn root_is_valid(root: &str) -> bool {
    let letters = root.chars().take_while(|c| c.is_ascii_uppercase()).count();
    (1..=ROOT_MAX).contains(&root.len())
        && letters >= 1
        && root.chars().skip(letters).all(|c| c.is_ascii_digit())
}

fn decimal_text(raw: Option<&DecimalValueProto>) -> String {
    match raw.filter(|d| !decimal::is_unset_decimal(d)) {
        None => "unset".to_string(),
        Some(d) => decimal::decode_decimal(d).map(|v| v.to_string()).unwrap_or_else(|_| "invalid".to_string()),
    }
}

/// The ProductTypeProto name, or the number as text when it has none.
fn name_of(value: i32) -> String {
    ProductTypeProto::from_i32(value)
        .map(|t| t.as_str_name().to_string())
        .unwrap_or_else(|| value.to_string())
}
