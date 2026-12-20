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

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use chrono::{DateTime, NaiveDate};
use chrono_tz::Tz;
use rust_decimal::Decimal;
use uuid::Uuid;

use crate::fintekkers::models::security::corporate_action::{DividendProto, DividendTypeProto, SplitProto};
use crate::fintekkers::models::security::SecurityProto;
use crate::fintekkers::models::util::{DecimalValueProto, LocalDateProto, LocalTimestampProto, UuidProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::utils::decimal::is_unset_decimal;
use crate::fintekkers::wrappers::models::utils::errors::{object_id_of, Error};
use crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil;
use crate::fintekkers::wrappers::util::object_types::stamp_own;

fn unset(uuid: Option<&UuidProto>, field: &str) -> Error {
    Error::Validation(vec![FieldViolationProto {
        field: field.to_string(),
        object_id: object_id_of(uuid),
        message: format!("{} is required but unset", field),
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
