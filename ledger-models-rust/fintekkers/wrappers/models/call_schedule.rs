//! Typed value for one `CallScheduleEntryProto` (LM-550): a bond's call
//! provision as native Rust types (`NaiveDate`, `Decimal`, `CallTypeProto`).
//!
//! Store and return only: no sorting, validation or pricing. The street
//! convention for pricing a call is in the proto comments
//! (`bond/call_schedule.proto`). Read and write a bond's schedule with
//! `SecurityWrapper::call_schedule` / `set_call_schedule`.

use chrono::{Datelike, NaiveDate};
use rust_decimal::Decimal;

use crate::fintekkers::models::security::bond::{CallScheduleEntryProto, CallTypeProto};
use crate::fintekkers::models::util::LocalDateProto;
use crate::fintekkers::wrappers::models::utils::decimal::decimal_proto;
use crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil;

/// One call provision. `None` means the proto field is unset; an unset
/// `make_whole_spread_bps` stays `None`, never zero.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CallScheduleEntry {
    pub start_date: Option<NaiveDate>,
    /// Clean call price per 100 face.
    pub price: Option<Decimal>,
    pub call_type: CallTypeProto,
    /// MAKE_WHOLE only: spread over the reference Treasury, in basis points.
    pub make_whole_spread_bps: Option<Decimal>,
}

impl CallScheduleEntry {
    pub fn new(
        start_date: Option<NaiveDate>,
        price: Option<Decimal>,
        call_type: CallTypeProto,
        make_whole_spread_bps: Option<Decimal>,
    ) -> Self {
        CallScheduleEntry { start_date, price, call_type, make_whole_spread_bps }
    }

    pub fn to_proto(&self) -> CallScheduleEntryProto {
        CallScheduleEntryProto {
            start_date: self.start_date.map(|d| LocalDateProto {
                year: d.year() as u32,
                month: d.month(),
                day: d.day(),
            }),
            price: self.price.as_ref().map(decimal_proto),
            r#type: self.call_type as i32,
            make_whole_spread_bps: self.make_whole_spread_bps.as_ref().map(decimal_proto),
        }
    }
}

/// Unset fields read back as `None`. An invalid stored date or decimal also
/// reads as `None`, the same rule as `SecurityWrapper::call_date`; an
/// unknown type number reads as `UnknownCallType`.
impl From<&CallScheduleEntryProto> for CallScheduleEntry {
    fn from(p: &CallScheduleEntryProto) -> Self {
        CallScheduleEntry {
            start_date: p.start_date.as_ref().and_then(|d| ProtoSerializationUtil::deserialize_date(d).ok()),
            price: p.price.as_ref().and_then(|d| ProtoSerializationUtil::deserialize_decimal(d).ok()),
            call_type: CallTypeProto::from_i32(p.r#type).unwrap_or(CallTypeProto::UnknownCallType),
            make_whole_spread_bps: p
                .make_whole_spread_bps
                .as_ref()
                .and_then(|d| ProtoSerializationUtil::deserialize_decimal(d).ok()),
        }
    }
}
