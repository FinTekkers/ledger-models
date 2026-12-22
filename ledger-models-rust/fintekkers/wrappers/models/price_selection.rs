//! LM-532: which stored price a reader gets, by source and kind. Pure rules
//! shared by [`PriceService`](crate::fintekkers::wrappers::services::price::PriceService)
//! and anyone filtering prices on the client. See
//! docs/adr/price_kind_and_trade_reports.md and the shared cases in
//! test-fixtures/price/lm-532-cases.json.
//!
//! - [`matches_sources`]: no sources named means every source except
//!   TRADE_REPORT; UNKNOWN_PRICE_SOURCE and MARKET are the same source.
//! - [`latest`]: greatest as_of, ties broken by the smallest UUID.
//! - [`select_close`]: the day's latest CLOSE, else the day's latest price
//!   with a warning; a TRADE_REPORT is never returned.
//!
//! Until PSR-60 the price server ignores `price_sources` and `price_kinds`,
//! so these rules run on the client.

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::fmt;

use chrono::{DateTime, NaiveDate, NaiveTime, TimeZone, Utc};
use prost::Message;
use prost_types::Any;
use uuid::Uuid;

use crate::fintekkers::models::position::{field_map_entry, FieldMapEntry, FieldProto, PositionFilterOperator, PositionFilterProto};
use crate::fintekkers::models::price::{PriceKindProto, PriceProto, PriceSourceProto};
use crate::fintekkers::models::util::{DateRangeProto, LocalTimestampProto, UuidProto};
use crate::fintekkers::requests::price::query_price_request_proto::TimeRange;
use crate::fintekkers::requests::price::{PriceHorizonProto, QueryPriceRequestProto};
use crate::fintekkers::wrappers::models::price::PriceWrapper;
use crate::fintekkers::wrappers::util::object_types::stamp_own;

/// The page size [`build_price_query`] and [`build_close_query`] ask for.
pub const PAGE_LIMIT: i32 = 1000;

/// How far back [`build_price_query`] looks: PRICE_HORIZON_1_WEEK, 7 x 24h.
pub const PRICE_WINDOW_SECONDS: i64 = 7 * 24 * 60 * 60;

const SECONDS_PER_DAY: i64 = 24 * 60 * 60;

/// What [`select_close`] returns: the price, and a warning when it is not a
/// CLOSE. Both `None` when the day has no usable price.
#[derive(Debug, Clone, Default)]
pub struct ClosePrice {
    pub price: Option<PriceWrapper>,
    pub warning: Option<String>,
}

/// The source as a reader sees it: unset (0) reads as MARKET.
fn canonical_source(source: i32) -> i32 {
    if source == PriceSourceProto::UnknownPriceSource as i32 {
        PriceSourceProto::Market as i32
    } else {
        source
    }
}

/// True when `p` passes the source filter `sources`. Empty: every source
/// except TRADE_REPORT. Otherwise only the named sources, with
/// UNKNOWN_PRICE_SOURCE and MARKET matching each other on both sides.
/// Compared as numbers, so an unrecognised source matches only itself (and
/// passes the empty filter).
pub fn matches_sources(p: &PriceProto, sources: &[PriceSourceProto]) -> bool {
    let source = canonical_source(p.price_source);
    if sources.is_empty() {
        return source != PriceSourceProto::TradeReport as i32;
    }
    sources.iter().any(|s| canonical_source(*s as i32) == source)
}

/// [`matches_sources`] with the sources as numbers, as a request's
/// `price_sources` holds them (LM-661); an unrecognised number matches only
/// itself.
pub fn matches_source_values(p: &PriceProto, sources: &[i32]) -> bool {
    let source = canonical_source(p.price_source);
    if sources.is_empty() {
        return source != PriceSourceProto::TradeReport as i32;
    }
    sources.iter().any(|s| canonical_source(*s) == source)
}

/// `p`'s as_of as (seconds, nanos) since the epoch; `None` when unset.
pub fn as_of_instant(p: &PriceProto) -> Option<(i64, i32)> {
    p.as_of.as_ref().and_then(|a| a.timestamp.as_ref()).map(|t| (t.seconds, t.nanos))
}

/// The UUID in canonical lowercase form; raw hex when it is not 16 bytes.
fn uuid_key(p: &PriceProto) -> String {
    let raw = p.uuid.as_ref().map_or(&[][..], |u| u.raw_uuid.as_slice());
    match Uuid::from_slice(raw) {
        Ok(u) => u.to_string(),
        Err(_) => raw.iter().map(|b| format!("{:02x}", b)).collect(),
    }
}

/// The price with the greatest as_of (seconds, then nanos); on an exact tie,
/// the one with the smallest UUID string. A price with no as_of sorts first.
/// `None` for no prices.
pub fn latest(prices: &[PriceProto]) -> Option<&PriceProto> {
    latest_of(prices.iter())
}

fn latest_of<'a>(prices: impl Iterator<Item = &'a PriceProto>) -> Option<&'a PriceProto> {
    prices
        .map(|p| (as_of_instant(p).unwrap_or((i64::MIN, 0)), uuid_key(p), p))
        // Greatest as_of, then smallest uuid: reverse the uuid order.
        .max_by(|(a_time, a_uuid, _), (b_time, b_uuid, _)| a_time.cmp(b_time).then_with(|| b_uuid.cmp(a_uuid)))
        .map(|(_, _, p)| p)
}

/// The close for `date` from `prices`, which the caller has already
/// restricted to that UTC day: TRADE_REPORT rows are dropped, then the
/// latest CLOSE is returned with no warning; else the latest remaining price
/// with the [`close_warning`]; else no price and no warning.
pub fn select_close(prices: &[PriceProto], date: NaiveDate) -> ClosePrice {
    let usable = || prices.iter().filter(|p| matches_sources(p, &[]));
    if let Some(close) = latest_of(usable().filter(|p| p.price_kind == PriceKindProto::Close as i32)) {
        return ClosePrice { price: Some(PriceWrapper::new(close.clone())), warning: None };
    }
    match latest_of(usable()) {
        Some(fallback) => ClosePrice {
            price: Some(PriceWrapper::new(fallback.clone())),
            warning: Some(close_warning(fallback, date)),
        },
        None => ClosePrice::default(),
    }
}

/// `No CLOSE price on <date>; returned the latest <KIND> <SOURCE> price at
/// <as_of>`: KIND and SOURCE as enum names (source 0 written MARKET; an
/// unrecognised number as the number), as_of in UTC to the second.
pub fn close_warning(p: &PriceProto, date: NaiveDate) -> String {
    let kind = PriceKindProto::from_i32(p.price_kind)
        .map(|k| k.as_str_name().to_string())
        .unwrap_or_else(|| p.price_kind.to_string());
    let source = canonical_source(p.price_source);
    let source = PriceSourceProto::from_i32(source)
        .map(|s| s.as_str_name().to_string())
        .unwrap_or_else(|| source.to_string());
    let as_of = match as_of_instant(p) {
        Some((seconds, _)) => match Utc.timestamp_opt(seconds, 0).single() {
            Some(t) => t.format("%Y-%m-%dT%H:%M:%SZ").to_string(),
            None => seconds.to_string(),
        },
        None => "an unset as_of".to_string(),
    };
    format!(
        "No CLOSE price on {}; returned the latest {} {} price at {}",
        date.format("%Y-%m-%d"),
        kind,
        source,
        as_of
    )
}

/// Seconds since the epoch of `date` 00:00:00 UTC.
pub fn day_start_seconds(date: NaiveDate) -> i64 {
    date.and_time(NaiveTime::default()).timestamp()
}

/// True when `p`'s as_of is in `[as_of - 7 x 24h, as_of]`.
pub fn in_price_window(p: &PriceProto, as_of: DateTime<Utc>) -> bool {
    let end = (as_of.timestamp(), as_of.timestamp_subsec_nanos() as i32);
    let start = (end.0 - PRICE_WINDOW_SECONDS, end.1);
    as_of_instant(p).is_some_and(|t| start <= t && t <= end)
}

/// True when `p`'s as_of is in `[date 00:00Z, date+1 00:00Z)`.
pub fn on_day(p: &PriceProto, date: NaiveDate) -> bool {
    let start = day_start_seconds(date);
    as_of_instant(p).is_some_and(|(seconds, _)| start <= seconds && seconds < start + SECONDS_PER_DAY)
}

fn utc_timestamp(seconds: i64, nanos: i32) -> LocalTimestampProto {
    LocalTimestampProto {
        timestamp: Some(prost_types::Timestamp { seconds, nanos }),
        time_zone: "UTC".to_string(),
    }
}

/// A SECURITY_ID EQUALS `security_id` filter.
fn security_filter(security_id: Uuid) -> PositionFilterProto {
    let packed = Any {
        type_url: "type.googleapis.com/fintekkers.models.util.UUIDProto".to_string(),
        value: UuidProto { raw_uuid: security_id.as_bytes().to_vec() }.encode_to_vec(),
    };
    stamp_own(PositionFilterProto {
        filters: vec![FieldMapEntry {
            field: FieldProto::SecurityId as i32,
            operator: PositionFilterOperator::Equals as i32,
            field_map_value_one_of: Some(field_map_entry::FieldMapValueOneOf::FieldValuePacked(packed)),
        }],
        ..Default::default()
    })
}

/// The Search request behind `PriceService::get_price`: SECURITY_ID filter,
/// `as_of`, horizon PRICE_HORIZON_1_WEEK, no frequency, limit
/// [`PAGE_LIMIT`], `price_sources` as given. First page (no page_token).
pub fn build_price_query(security_id: Uuid, as_of: DateTime<Utc>, sources: &[PriceSourceProto]) -> QueryPriceRequestProto {
    stamp_own(QueryPriceRequestProto {
        search_price_input: Some(security_filter(security_id)),
        as_of: Some(utc_timestamp(as_of.timestamp(), as_of.timestamp_subsec_nanos() as i32)),
        limit: PAGE_LIMIT,
        price_sources: sources.iter().map(|s| *s as i32).collect(),
        time_range: Some(TimeRange::Horizon(PriceHorizonProto::PriceHorizon1Week as i32)),
        ..Default::default()
    })
}

/// The Search request behind `PriceService::get_close_price`: SECURITY_ID
/// filter, date_range from `date` 00:00:00Z to 23:59:59.999999999Z, as_of
/// `now`, no frequency, limit [`PAGE_LIMIT`], no source or kind filter. First
/// page (no page_token).
pub fn build_close_query(security_id: Uuid, date: NaiveDate, now: DateTime<Utc>) -> QueryPriceRequestProto {
    let start = day_start_seconds(date);
    let range = stamp_own(DateRangeProto {
        start: Some(utc_timestamp(start, 0)),
        end: Some(utc_timestamp(start + SECONDS_PER_DAY - 1, 999_999_999)),
        ..Default::default()
    });
    stamp_own(QueryPriceRequestProto {
        search_price_input: Some(security_filter(security_id)),
        as_of: Some(utc_timestamp(now.timestamp(), now.timestamp_subsec_nanos() as i32)),
        limit: PAGE_LIMIT,
        time_range: Some(TimeRange::DateRange(range)),
        ..Default::default()
    })
}

/// LM-661: the optional fields [`build_search_query`] sends. Each one, when
/// `Some`, is copied to the QueryPriceRequestProto field of the same name, as
/// its proto comment defines it; when `None`, the field is not written.
///
/// - `limit`: caps the total items across the Search stream; at least 1.
/// - `date_range`: sent as a stamped copy; leave `start` unset for an
///   open-start query.
/// - `horizon`: e.g. PRICE_HORIZON_MAX.
///
/// `date_range` and `horizon` share the `time_range` oneof: setting both is
/// [`PriceSearchInputError::BothDateRangeAndHorizon`].
#[derive(Debug, Clone, Default, PartialEq)]
pub struct PriceSearchOptions {
    pub limit: Option<i32>,
    pub date_range: Option<DateRangeProto>,
    pub horizon: Option<PriceHorizonProto>,
}

/// Bad [`PriceSearchOptions`] (an INVALID_ARGUMENT input error). Separate
/// from `PriceServiceError`, so matches on that enum keep compiling.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PriceSearchInputError {
    /// `limit` below 1.
    InvalidLimit(i32),
    /// Both `date_range` and `horizon` set.
    BothDateRangeAndHorizon,
}

impl fmt::Display for PriceSearchInputError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PriceSearchInputError::InvalidLimit(limit) => write!(f, "limit must be at least 1, got {}", limit),
            PriceSearchInputError::BothDateRangeAndHorizon => f.write_str("set date_range or horizon, not both"),
        }
    }
}

impl std::error::Error for PriceSearchInputError {}

/// The Search request for `PriceService::search` (LM-661), the same request
/// the JS, Python and Java wrappers build: `as_of` (UTC), `filter` as given,
/// `sources` as `price_sources`, and each option that is set. With
/// `PriceSearchOptions::default()` no limit, date_range or horizon is
/// written.
pub fn build_search_query(
    as_of: DateTime<Utc>,
    filter: PositionFilterProto,
    sources: &[PriceSourceProto],
    options: &PriceSearchOptions,
) -> Result<QueryPriceRequestProto, PriceSearchInputError> {
    if let Some(limit) = options.limit.filter(|l| *l < 1) {
        return Err(PriceSearchInputError::InvalidLimit(limit));
    }
    let time_range = match (&options.date_range, options.horizon) {
        (Some(_), Some(_)) => return Err(PriceSearchInputError::BothDateRangeAndHorizon),
        (Some(range), None) => Some(TimeRange::DateRange(stamp_own(range.clone()))),
        (None, Some(horizon)) => Some(TimeRange::Horizon(horizon as i32)),
        (None, None) => None,
    };
    Ok(stamp_own(QueryPriceRequestProto {
        search_price_input: Some(filter),
        as_of: Some(utc_timestamp(as_of.timestamp(), as_of.timestamp_subsec_nanos() as i32)),
        limit: options.limit.unwrap_or_default(),
        price_sources: sources.iter().map(|s| *s as i32).collect(),
        time_range,
        ..Default::default()
    }))
}

#[cfg(test)]
mod test {
    use super::*;

    fn price(uuid: u128, seconds: i64, source: PriceSourceProto, kind: PriceKindProto) -> PriceProto {
        PriceProto {
            uuid: Some(UuidProto { raw_uuid: Uuid::from_u128(uuid).as_bytes().to_vec() }),
            as_of: Some(utc_timestamp(seconds, 0)),
            price_source: source as i32,
            price_kind: kind as i32,
            ..Default::default()
        }
    }

    #[test]
    fn unknown_and_market_match_each_other_and_unrecognised_only_itself() {
        let unset = price(1, 0, PriceSourceProto::UnknownPriceSource, PriceKindProto::Close);
        assert!(matches_sources(&unset, &[PriceSourceProto::Market]));
        assert!(matches_sources(&unset, &[]));
        let mut odd = unset.clone();
        odd.price_source = 42;
        assert!(matches_sources(&odd, &[]));
        assert!(!matches_sources(&odd, &[PriceSourceProto::Market]));
        let report = price(2, 0, PriceSourceProto::TradeReport, PriceKindProto::Close);
        assert!(!matches_sources(&report, &[]));
        assert!(matches_sources(&report, &[PriceSourceProto::TradeReport]));
    }

    #[test]
    fn latest_breaks_a_tie_on_the_smallest_uuid() {
        let prices = [
            price(3, 10, PriceSourceProto::Quote, PriceKindProto::Close),
            price(2, 10, PriceSourceProto::Quote, PriceKindProto::Close),
            price(9, 5, PriceSourceProto::Quote, PriceKindProto::Close),
        ];
        assert_eq!(latest(&prices).map(uuid_key), Some(Uuid::from_u128(2).to_string()));
        assert!(latest(&[]).is_none());
    }

    #[test]
    fn warning_writes_unrecognised_numbers() {
        let mut p = price(1, 1_796_137_200, PriceSourceProto::Quote, PriceKindProto::Intraday);
        p.price_kind = 7;
        p.price_source = 9;
        let date = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap_or_default();
        assert_eq!(
            close_warning(&p, date),
            "No CLOSE price on 2026-12-01; returned the latest 7 9 price at 2026-12-01T15:00:00Z"
        );
    }
}
