//! Helpers for the meaning of `LocalTimestampProto` (LM-707,
//! docs/adr/local_timestamp_meaning.md): `timestamp` is the true moment in
//! UTC and `time_zone` is the IANA zone to show it in and take its date from.
//! `"Z"` is read as `"UTC"`; any other fixed offset is rejected.
//!
//! `from_instant` is the new writer; `LocalTimestampWrapper::from_datetime` is
//! unchanged. The legacy decoder is deprecated (LM-713). Errors are
//! `Error::Validation` naming `local_timestamp.timestamp` or
//! `local_timestamp.time_zone`; relabel with `Error::in_field`. Precision is
//! nanoseconds.

use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};
use chrono_tz::Tz;
use prost_types::Timestamp;

use crate::fintekkers::models::util::LocalTimestampProto;
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::utils::errors::Error;

pub const TIMESTAMP_FIELD: &str = "local_timestamp.timestamp";
pub const TIME_ZONE_FIELD: &str = "local_timestamp.time_zone";

/// The true moment `proto.timestamp` stands for.
pub fn to_instant(proto: &LocalTimestampProto) -> Result<DateTime<Utc>, Error> {
    zone(&proto.time_zone)?;
    timestamp_of(proto)
}

/// A stamp for `moment`, labelled `time_zone` as given.
pub fn from_instant(moment: DateTime<Utc>, time_zone: &str) -> Result<LocalTimestampProto, Error> {
    zone(time_zone)?;
    Ok(LocalTimestampProto {
        timestamp: Some(Timestamp {
            seconds: moment.timestamp(),
            nanos: moment.timestamp_subsec_nanos() as i32,
        }),
        time_zone: time_zone.to_string(),
    })
}

/// The local date of the moment in `proto.time_zone`.
pub fn date_in(proto: &LocalTimestampProto) -> Result<NaiveDate, Error> {
    let tz = zone(&proto.time_zone)?;
    Ok(timestamp_of(proto)?.with_timezone(&tz).date_naive())
}

/// The last millisecond of `date` in `time_zone`: the start of the next local
/// day minus 1 ms. If local midnight falls in a gap, the day starts at the
/// first valid instant after it.
pub fn end_of_day(date: NaiveDate, time_zone: &str) -> Result<DateTime<Utc>, Error> {
    let tz = zone(time_zone)?;
    let next = date
        .succ_opt()
        .ok_or_else(|| error("date", format!("date {date} has no next day")))?;
    Ok(start_of_day(next, tz)? - Duration::milliseconds(1))
}

/// Reads a legacy row, where the UTC wall clock of `timestamp` stood for the
/// same wall clock in `time_zone`: `2026-12-24T00:00:00Z` labelled
/// `America/New_York` is `2026-12-24T05:00:00Z`. In an overlap the earlier
/// offset is used (`.earliest()`); in a gap the wall clock moves forward by
/// the gap, as Java's `ZonedDateTime.of` does.
///
/// Deprecated since LM-713: kept only to read rows written before the
/// true-moment rule. Use [`to_instant`] for every other stamp.
#[deprecated(note = "LM-713: reads legacy rows only; use to_instant")]
pub fn decode_legacy_utc_midnight(proto: &LocalTimestampProto) -> Result<DateTime<Utc>, Error> {
    let tz = zone(&proto.time_zone)?;
    let wall_clock = timestamp_of(proto)?.naive_utc();
    if let Some(local) = tz.from_local_datetime(&wall_clock).earliest() {
        return Ok(local.with_timezone(&Utc));
    }
    // A gap: read the wall clock with the offset in force before it.
    let before = tz.offset_from_utc_datetime(&(wall_clock - Duration::days(1)));
    Ok(Utc.from_utc_datetime(&(wall_clock - offset_of(&before))))
}

fn offset_of(offset: &<Tz as TimeZone>::Offset) -> Duration {
    use chrono::Offset;
    Duration::seconds(offset.fix().local_minus_utc() as i64)
}

fn start_of_day(date: NaiveDate, tz: Tz) -> Result<DateTime<Utc>, Error> {
    let midnight: NaiveDateTime = date
        .and_hms_opt(0, 0, 0)
        .ok_or_else(|| error("date", format!("date {date} has no midnight")))?;
    // A wall clock in a gap has no instant; step to the first one that does
    // (the end of the gap).
    for minutes in 0..(24 * 60) {
        if let Some(local) = tz.from_local_datetime(&(midnight + Duration::minutes(minutes))).earliest() {
            return Ok(local.with_timezone(&Utc));
        }
    }
    Err(error(TIME_ZONE_FIELD, format!("{TIME_ZONE_FIELD} {tz} has no valid time on {date}")))
}

fn timestamp_of(proto: &LocalTimestampProto) -> Result<DateTime<Utc>, Error> {
    let ts = proto
        .timestamp
        .as_ref()
        .ok_or_else(|| error(TIMESTAMP_FIELD, format!("{TIMESTAMP_FIELD} is required but unset")))?;
    let nanos = u32::try_from(ts.nanos)
        .ok()
        .filter(|n| *n < 1_000_000_000)
        .ok_or_else(|| error(TIMESTAMP_FIELD, format!("{TIMESTAMP_FIELD} nanos {} is out of range", ts.nanos)))?;
    Utc.timestamp_opt(ts.seconds, nanos)
        .single()
        .ok_or_else(|| error(TIMESTAMP_FIELD, format!("{TIMESTAMP_FIELD} seconds {} is out of range", ts.seconds)))
}

/// The zone a `time_zone` label names: an IANA name, or `"Z"` for UTC.
fn zone(time_zone: &str) -> Result<Tz, Error> {
    if time_zone.trim().is_empty() {
        return Err(error(
            TIME_ZONE_FIELD,
            format!(
                "{TIME_ZONE_FIELD} is required but was empty. \
                 Use an IANA zone name, e.g. \"UTC\" or \"America/New_York\"."
            ),
        ));
    }
    let name = if time_zone == "Z" { "UTC" } else { time_zone };
    name.parse::<Tz>().map_err(|_| {
        error(
            TIME_ZONE_FIELD,
            format!(
                "{TIME_ZONE_FIELD} \"{time_zone}\" is not an IANA zone name \
                 (fixed offsets other than Z are not accepted)"
            ),
        )
    })
}

fn error(field: &str, message: String) -> Error {
    Error::Validation(vec![FieldViolationProto {
        field: field.to_string(),
        object_id: None,
        message,
        code: String::new(),
    }])
}
