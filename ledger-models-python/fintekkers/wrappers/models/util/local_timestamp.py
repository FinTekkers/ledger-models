"""Helpers for the meaning of LocalTimestampProto (LM-707,
docs/adr/local_timestamp_meaning.md): `timestamp` is the true moment in UTC
and `time_zone` is the IANA zone to show it in and take its date from. "Z" is
read as "UTC"; any other fixed offset is rejected.

ProtoSerializationUtil.serialize stamps an aware datetime with from_instant
(LM-712); a naive one keeps its legacy stamp. Errors are
ModelValidationError naming `local_timestamp.timestamp` or
`local_timestamp.time_zone`. Precision is microseconds: finer nanos are
truncated. Uses stdlib zoneinfo (Python 3.9 or later).
"""
import warnings
from datetime import date, datetime, time, timedelta, timezone, tzinfo
from functools import lru_cache
from typing import Optional, Union
from zoneinfo import ZoneInfo, available_timezones

from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation

TIMESTAMP_FIELD = "local_timestamp.timestamp"
TIME_ZONE_FIELD = "local_timestamp.time_zone"

_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


def to_instant(proto: LocalTimestampProto) -> datetime:
    """The true moment `proto.timestamp` stands for, as an aware UTC datetime."""
    _zone(proto.time_zone)
    return _timestamp_of(proto)


def from_instant(moment: datetime, zone: Union[str, tzinfo, None] = None) -> LocalTimestampProto:
    """A stamp for the aware datetime `moment`, whatever its tzinfo. The label
    is `zone` when given (a name or a tzinfo), else the name of
    `moment.tzinfo`. A naive datetime raises, and so does a tzinfo with no
    IANA name when no `zone` is given."""
    if not isinstance(moment, datetime) or moment.tzinfo is None or moment.utcoffset() is None:
        raise _error(TIMESTAMP_FIELD, f"{TIMESTAMP_FIELD} needs an aware datetime (with a tzinfo), got {moment!r}")
    label = _label(zone if zone is not None else moment.tzinfo)
    _zone(label)
    delta = moment - _EPOCH
    seconds = delta.days * 86400 + delta.seconds
    return LocalTimestampProto(
        timestamp=Timestamp(seconds=seconds, nanos=delta.microseconds * 1000),
        time_zone=label,
    )


def date_in(proto: LocalTimestampProto) -> date:
    """The local date of the moment in `proto.time_zone`."""
    zone = _zone(proto.time_zone)
    return _timestamp_of(proto).astimezone(zone).date()


def end_of_day(day: date, zone: Union[str, tzinfo]) -> datetime:
    """The last millisecond of `day` in `zone`, as an aware UTC datetime: the
    start of the next local day minus 1 ms. If local midnight falls in a gap,
    the day starts at the first valid instant after it."""
    zone_info = _zone(_label(zone))
    if not isinstance(day, date) or isinstance(day, datetime):
        raise _error("date", f"date needs a datetime.date, got {day!r}")
    return _start_of_day(day + timedelta(days=1), zone_info) - timedelta(milliseconds=1)


def decode_legacy_utc_midnight(proto: LocalTimestampProto) -> datetime:
    """Reads a legacy row, where the UTC wall clock of `timestamp` stood for the
    same wall clock in `time_zone`: 2026-12-24T00:00:00Z labelled
    America/New_York is 2026-12-24T05:00:00Z. In an overlap the earlier
    offset is used (fold=0); in a gap the wall clock moves forward by the gap,
    as Java's ZonedDateTime.of does.

    Deprecated since LM-713: kept only to read rows written before the
    true-moment rule; use to_instant for every other stamp. Every call warns
    with DeprecationWarning, before the zone is checked."""
    warnings.warn("decode_legacy_utc_midnight is deprecated since LM-713: it reads legacy rows only; "
                  "use to_instant", DeprecationWarning, stacklevel=2)
    zone = _zone(proto.time_zone)
    wall_clock = _timestamp_of(proto).replace(tzinfo=None)
    return wall_clock.replace(tzinfo=zone, fold=0).astimezone(timezone.utc)


def _start_of_day(day: date, zone: ZoneInfo) -> datetime:
    midnight = datetime.combine(day, time(0, 0))
    wall = midnight
    # A wall clock in a gap does not survive the trip through UTC; step to the
    # first one that does (the end of the gap).
    for _ in range(24 * 60):
        moment = wall.replace(tzinfo=zone, fold=0).astimezone(timezone.utc)
        if moment.astimezone(zone).replace(tzinfo=None) == wall:
            return moment
        wall += timedelta(minutes=1)
    raise _error(TIME_ZONE_FIELD, f"{TIME_ZONE_FIELD} {zone.key} has no valid time on {day.isoformat()}")


def _timestamp_of(proto: LocalTimestampProto) -> datetime:
    if proto is None or not proto.HasField("timestamp"):
        raise _error(TIMESTAMP_FIELD, f"{TIMESTAMP_FIELD} is required but unset")
    ts = proto.timestamp
    return _EPOCH + timedelta(seconds=ts.seconds, microseconds=ts.nanos // 1000)


def _label(zone: Union[str, tzinfo, None]) -> str:
    """The IANA name of a zone given by name or tzinfo."""
    if isinstance(zone, str) or zone is None:
        return zone or ""
    if zone is timezone.utc:
        return "UTC"
    for attribute in ("key", "zone"):  # zoneinfo, pytz
        name = getattr(zone, attribute, None)
        if isinstance(name, str) and name:
            return name
    raise _error(TIME_ZONE_FIELD, f"{TIME_ZONE_FIELD} cannot be taken from {zone!r}: it has no IANA name")


@lru_cache(maxsize=1)
def _iana_names() -> frozenset:
    return frozenset(available_timezones())


def _zone(name: Optional[str]) -> ZoneInfo:
    if name is None or not name.strip():
        raise _error(TIME_ZONE_FIELD, f"{TIME_ZONE_FIELD} is required but was empty. "
                     "Use an IANA zone name, e.g. \"UTC\" or \"America/New_York\".")
    if name == "Z":
        return ZoneInfo("UTC")
    if name not in _iana_names():
        raise _error(TIME_ZONE_FIELD, f"{TIME_ZONE_FIELD} \"{name}\" is not an IANA zone name "
                     "(fixed offsets other than Z are not accepted)")
    return ZoneInfo(name)


def _error(field: str, message: str) -> ModelValidationError:
    return ModelValidationError([violation(field, None, message)])
