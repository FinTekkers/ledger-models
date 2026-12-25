//! Dividend and Split wrappers (LM-591): plain records for `DividendProto`
//! and `SplitProto`, with getters and serialization only.
//!
//! No maths here: a split restates lot quantity and per-share cost in the
//! ledger, and price series come only from `Valuation.RunPriceSeries`, served
//! by `Security.GetPriceSeries`. See docs/adr/dividend.md and
//! docs/adr/split.md.
//!
//! Absent means unknown, never 0 or a default date: an unset optional field
//! reads as `None`. An unset required field is `Error::Validation` naming it.
//!
//! LM-676: [`validate_dividend`] checks a dividend's tax split, as Java's
//! `DividendRules`: field-level violations, never an error.

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use chrono::{DateTime, NaiveDate};
use chrono_tz::Tz;
use rust_decimal::Decimal;
use uuid::Uuid;

use crate::fintekkers::models::security::corporate_action::{DividendProto, DividendTypeProto, SplitProto};
use crate::fintekkers::models::security::SecurityProto;
use crate::fintekkers::models::util::{DecimalValueProto, LocalDateProto, LocalTimestampProto, UuidProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::utils::decimal::{self as compact, decode_decimal, is_unset_decimal, CompactDecimal};
use crate::fintekkers::wrappers::models::utils::errors::{object_id_of, Error};
use crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil;
use crate::fintekkers::wrappers::util::object_types::stamp_own;

fn unset(uuid: Option<&UuidProto>, field: &str) -> Error {
    Error::Validation(vec![FieldViolationProto {
        field: field.to_string(),
        object_id: object_id_of(uuid),
        message: format!("{} is required but unset", field),
        code: String::new(),
    }])
}

fn uuid_field(owner: Option<&UuidProto>, value: Option<&UuidProto>, field: &str) -> Result<Option<Uuid>, Error> {
    match value {
        None => Ok(None),
        Some(p) => ProtoSerializationUtil::try_deserialize_uuid(p)
            .map_err(|e| e.in_field(field))
            .map_err(|e| with_owner(e, owner)),
    }
}

/// An unset or all-zero date is unset, as Java's `isUnsetLocalDate`.
fn date_field(value: Option<&LocalDateProto>, field: &str) -> Result<Option<NaiveDate>, Error> {
    match value {
        None => Ok(None),
        Some(p) if *p == LocalDateProto::default() => Ok(None),
        Some(p) => ProtoSerializationUtil::deserialize_date(p)
            .map(Some)
            .map_err(|_| Error::Validation(vec![FieldViolationProto {
                field: field.to_string(),
                object_id: None,
                message: format!("invalid date {}-{}-{}", p.year, p.month, p.day),
                code: String::new(),
            }])),
    }
}

fn decimal_field(value: Option<&DecimalValueProto>, field: &str) -> Result<Option<Decimal>, Error> {
    match value {
        Some(p) if !is_unset_decimal(p) => ProtoSerializationUtil::deserialize_decimal(p)
            .map(Some)
            .map_err(|e| e.in_field(field)),
        _ => Ok(None),
    }
}

fn as_of_field(value: Option<&LocalTimestampProto>) -> Result<Option<DateTime<Tz>>, Error> {
    value
        .map(|ts| ProtoSerializationUtil::deserialize_required_timestamp(Some(ts), "as_of"))
        .transpose()
}

fn with_owner(error: Error, owner: Option<&UuidProto>) -> Error {
    match error {
        Error::Validation(violations) => Error::Validation(
            violations
                .into_iter()
                .map(|mut v| {
                    if v.object_id.is_none() {
                        v.object_id = object_id_of(owner);
                    }
                    v
                })
                .collect(),
        ),
        other => other,
    }
}

fn required<T>(value: Result<Option<T>, Error>, owner: Option<&UuidProto>, field: &str) -> Result<T, Error> {
    value.map_err(|e| with_owner(e, owner))?.ok_or_else(|| unset(owner, field))
}

/// One cash dividend. `amount` is gross per pre-split share as of `ex_date`,
/// in `settlement_currency`.
#[derive(Debug, Clone, PartialEq)]
pub struct Dividend {
    proto: DividendProto,
}

impl Dividend {
    pub fn from_proto(proto: DividendProto) -> Self {
        Dividend { proto }
    }

    /// A copy of the proto, stamped with its own object_type and version.
    pub fn to_proto(&self) -> DividendProto {
        stamp_own(self.proto.clone())
    }

    pub fn proto(&self) -> &DividendProto {
        &self.proto
    }

    pub fn uuid(&self) -> Result<Option<Uuid>, Error> {
        uuid_field(self.proto.uuid.as_ref(), self.proto.uuid.as_ref(), "uuid")
    }

    /// Knowledge time; `None` when unset (the request's as_of applies).
    pub fn as_of(&self) -> Result<Option<DateTime<Tz>>, Error> {
        as_of_field(self.proto.as_of.as_ref())
    }

    pub fn security_id(&self) -> Result<Uuid, Error> {
        let owner = self.proto.uuid.as_ref();
        required(uuid_field(owner, self.proto.security_id.as_ref(), "security_id"), owner, "security_id")
    }

    pub fn ex_date(&self) -> Result<NaiveDate, Error> {
        let owner = self.proto.uuid.as_ref();
        required(date_field(self.proto.ex_date.as_ref(), "ex_date"), owner, "ex_date")
    }

    pub fn record_date(&self) -> Result<Option<NaiveDate>, Error> {
        date_field(self.proto.record_date.as_ref(), "record_date").map_err(|e| with_owner(e, self.proto.uuid.as_ref()))
    }

    /// `None` when unknown: never a default date.
    pub fn pay_date(&self) -> Result<Option<NaiveDate>, Error> {
        date_field(self.proto.pay_date.as_ref(), "pay_date").map_err(|e| with_owner(e, self.proto.uuid.as_ref()))
    }

    pub fn amount(&self) -> Result<Decimal, Error> {
        let owner = self.proto.uuid.as_ref();
        required(decimal_field(self.proto.amount.as_ref(), "amount"), owner, "amount")
    }

    pub fn settlement_currency(&self) -> Result<&SecurityProto, Error> {
        self.proto
            .settlement_currency
            .as_ref()
            .ok_or_else(|| unset(self.proto.uuid.as_ref(), "settlement_currency"))
    }

    /// The stored value; a number this library does not know reads as
    /// `UnknownDividendType`.
    pub fn dividend_type(&self) -> DividendTypeProto {
        DividendTypeProto::from_i32(self.proto.dividend_type).unwrap_or(DividendTypeProto::UnknownDividendType)
    }
}

/// One split: `from_quantity` old shares become `to_quantity` new shares.
#[derive(Debug, Clone, PartialEq)]
pub struct Split {
    proto: SplitProto,
}

impl Split {
    pub fn from_proto(proto: SplitProto) -> Self {
        Split { proto }
    }

    /// A copy of the proto, stamped with its own object_type and version.
    pub fn to_proto(&self) -> SplitProto {
        stamp_own(self.proto.clone())
    }

    pub fn proto(&self) -> &SplitProto {
        &self.proto
    }

    pub fn uuid(&self) -> Result<Option<Uuid>, Error> {
        uuid_field(self.proto.uuid.as_ref(), self.proto.uuid.as_ref(), "uuid")
    }

    /// Knowledge time; `None` when unset (the request's as_of applies).
    pub fn as_of(&self) -> Result<Option<DateTime<Tz>>, Error> {
        as_of_field(self.proto.as_of.as_ref())
    }

    pub fn security_id(&self) -> Result<Uuid, Error> {
        let owner = self.proto.uuid.as_ref();
        required(uuid_field(owner, self.proto.security_id.as_ref(), "security_id"), owner, "security_id")
    }

    pub fn ex_date(&self) -> Result<NaiveDate, Error> {
        let owner = self.proto.uuid.as_ref();
        required(date_field(self.proto.ex_date.as_ref(), "ex_date"), owner, "ex_date")
    }

    pub fn from_quantity(&self) -> Result<Decimal, Error> {
        let owner = self.proto.uuid.as_ref();
        required(decimal_field(self.proto.from_quantity.as_ref(), "from_quantity"), owner, "from_quantity")
    }

    pub fn to_quantity(&self) -> Result<Decimal, Error> {
        let owner = self.proto.uuid.as_ref();
        required(decimal_field(self.proto.to_quantity.as_ref(), "to_quantity"), owner, "to_quantity")
    }

    /// `None` when no cash in lieu was paid: never 0.
    pub fn cash_in_lieu(&self) -> Result<Option<Decimal>, Error> {
        decimal_field(self.proto.cash_in_lieu.as_ref(), "cash_in_lieu").map_err(|e| with_owner(e, self.proto.uuid.as_ref()))
    }
}

/// LM-676: the field paths [`validate_dividend`] names.
pub const AMOUNT_FIELD: &str = "amount";
pub const TAX_SPLITS_FIELD: &str = "tax_splits";

/// The field path of split `index`'s amount_per_share, e.g.
/// `tax_splits[1].amount_per_share`.
pub fn amount_per_share_field(index: usize) -> String {
    format!("{}[{}].amount_per_share", TAX_SPLITS_FIELD, index)
}

/// LM-676: every field-level violation on a dividend's tax split, or an
/// empty `Vec` when it is valid. Rust counterpart of Java's `DividendRules`;
/// the cases in ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json
/// pin the same answers in every language.
///
/// Rules, checked in this order, only when `tax_splits` is not empty (empty
/// means unknown and is valid): `amount` is a set, readable decimal, else a
/// violation on `amount`; each split's `amount_per_share` is a set, readable
/// decimal, else a violation on `tax_splits[i].amount_per_share`; and, when
/// all of those hold, the splits sum exactly to `amount`, else one violation
/// on `tax_splits`. "Exactly" is numeric equality with exact maths: scale is
/// ignored, so 0.3 + 0.20 equals 0.50.
///
/// The sum uses `CompactDecimal` (BigInt), not the `rust_decimal::Decimal`
/// that [`Dividend::amount`] returns: `rust_decimal` holds at most 28
/// digits, and the split check must give the same answer as the other
/// languages for any decimal the codec accepts.
pub fn validate_dividend(proto: &DividendProto) -> Vec<FieldViolationProto> {
    let mut out = Vec::new();
    if proto.tax_splits.is_empty() {
        return out;
    }
    let id = object_id_of(proto.uuid.as_ref());
    let violation = |field: String, message: &str| FieldViolationProto {
        field,
        object_id: id.clone(),
        message: message.to_string(),
        code: String::new(),
    };
    let amount = readable(proto.amount.as_ref());
    if amount.is_none() {
        out.push(violation(AMOUNT_FIELD.to_string(), "amount is required when tax_splits is set"));
    }
    let mut parts = Vec::with_capacity(proto.tax_splits.len());
    for (i, split) in proto.tax_splits.iter().enumerate() {
        match readable(split.amount_per_share.as_ref()) {
            Some(part) => parts.push(part),
            None => out.push(violation(amount_per_share_field(i), "amount_per_share is required on every tax split")),
        }
    }
    if let Some(amount) = amount {
        if parts.len() == proto.tax_splits.len() && compact::compare(&compact::sum(&parts), &amount).is_ne() {
            out.push(violation(TAX_SPLITS_FIELD.to_string(), "tax_splits must sum exactly to amount"));
        }
    }
    out
}

/// `Err(Error::Validation(..))` carrying every violation if
/// [`validate_dividend`] finds any.
pub fn require_valid_dividend(proto: &DividendProto) -> Result<(), Error> {
    let violations = validate_dividend(proto);
    if violations.is_empty() {
        Ok(())
    } else {
        Err(Error::Validation(violations))
    }
}

/// The exact value, or `None` when the decimal is unset or unreadable, so
/// validation never fails on it.
fn readable(value: Option<&DecimalValueProto>) -> Option<CompactDecimal> {
    value.filter(|p| !is_unset_decimal(p)).and_then(|p| decode_decimal(p).ok())
}
