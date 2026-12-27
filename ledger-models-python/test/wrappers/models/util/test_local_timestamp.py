"""LM-707: the LocalTimestampProto helpers, driven by the shared cases in
test-fixtures/golden/lm-707.json (also read by Java LocalTimestampsGoldenTest,
JS localTimestamp.test.ts and Rust tests/local_timestamp_test.rs). A missing
fixture fails collection; it is never skipped. Each moment case also runs as
an aware datetime in python_other_tzinfo with TZ set to it.

LM-713: the stamp cases and the naive serialize nanos case in
test-fixtures/golden/lm-713.json, and the deprecated legacy decoder's
DeprecationWarning.
"""
import json
import re
import time
import warnings
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
import pytz
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.util import local_timestamp
from fintekkers.wrappers.models.util.local_timestamp import (
    date_in,
    decode_legacy_utc_midnight,
    end_of_day,
    from_instant,
    to_instant,
)
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil

FIXTURE_PATH = Path(__file__).resolve().parents[5] / "test-fixtures" / "golden" / "lm-707.json"
FIXTURE = json.loads(FIXTURE_PATH.read_text())
MOMENTS = FIXTURE["moments"]
LEGACY = FIXTURE["legacy"]
END_OF_DAY = FIXTURE["end_of_day"]
ERRORS = FIXTURE["errors"]
OTHER_TZINFO = FIXTURE["python_other_tzinfo"]

LM713_PATH = FIXTURE_PATH.with_name("lm-713.json")
if not LM713_PATH.is_file():
    pytest.fail(f"LM-713 golden fixture missing: {LM713_PATH}", pytrace=False)
LM713 = json.loads(LM713_PATH.read_text())
STAMPS = LM713["stamps"]
PYTHON_NANOS = LM713["python_serialize_nanos"]


def _instant(text: str) -> datetime:
    moment = datetime.fromisoformat(text.replace("Z", "+00:00"))
    assert moment.utcoffset() == timedelta(0)
    return moment


def _proto(case: dict) -> LocalTimestampProto:
    proto = LocalTimestampProto(time_zone=case["time_zone"])
    if case.get("timestamp") is not None:
        delta = _instant(case["timestamp"]) - datetime(1970, 1, 1, tzinfo=timezone.utc)
        proto.timestamp.CopyFrom(Timestamp(seconds=delta.days * 86400 + delta.seconds,
                                           nanos=delta.microseconds * 1000))
    return proto


def _ids(cases):
    return [c["id"] for c in cases]


def test_fixture_has_every_case_and_required_id():
    assert len(MOMENTS) == FIXTURE["moment_case_count"]
    assert len(LEGACY) == FIXTURE["legacy_case_count"]
    assert len(END_OF_DAY) == FIXTURE["end_of_day_case_count"]
    assert len(ERRORS) == FIXTURE["error_case_count"]
    assert set(FIXTURE["required_moment_ids"]) <= set(_ids(MOMENTS))


@pytest.mark.parametrize("case", MOMENTS, ids=_ids(MOMENTS))
def test_moment_instant_date_and_round_trip(case):
    proto = _proto(case)
    moment = to_instant(proto)
    assert moment == _instant(case["expected_instant"])
    assert moment.utcoffset() == timedelta(0)
    assert date_in(proto) == date.fromisoformat(case["expected_date"])
    back = from_instant(moment, proto.time_zone)
    assert back.timestamp.seconds == proto.timestamp.seconds
    assert back.timestamp.nanos == proto.timestamp.nanos
    assert back.time_zone == proto.time_zone
    assert back == proto


@pytest.fixture
def tokyo_host(monkeypatch):
    monkeypatch.setenv("TZ", OTHER_TZINFO)
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


@pytest.mark.parametrize("case", MOMENTS, ids=_ids(MOMENTS))
def test_moment_as_aware_datetime_in_another_tzinfo(case, tokyo_host):
    assert time.localtime().tm_gmtoff == 32400
    moment = _instant(case["expected_instant"]).astimezone(ZoneInfo(OTHER_TZINFO))
    assert moment.utcoffset() == timedelta(hours=9)

    proto = from_instant(moment, case["time_zone"])

    assert proto.time_zone == case["time_zone"]
    assert proto.time_zone != OTHER_TZINFO
    assert proto == _proto(case)
    assert to_instant(proto) == _instant(case["expected_instant"])
    assert date_in(proto) == date.fromisoformat(case["expected_date"])


@pytest.mark.parametrize("case", LEGACY, ids=_ids(LEGACY))
def test_legacy_decoder_reads_the_utc_wall_clock_in_the_zone(case):
    with pytest.warns(DeprecationWarning):
        got = decode_legacy_utc_midnight(_proto(case))
    assert got == _instant(case["expected_instant"])
    assert got.utcoffset() == timedelta(0)


@pytest.mark.parametrize("case", END_OF_DAY, ids=_ids(END_OF_DAY))
def test_end_of_day_is_the_next_local_midnight_minus_one_millisecond(case):
    got = end_of_day(date.fromisoformat(case["date"]), case["time_zone"])
    assert got == _instant(case["expected"])
    assert got.microsecond == 999000
    assert got.utcoffset() == timedelta(0)


@pytest.mark.parametrize("case", ERRORS, ids=_ids(ERRORS))
def test_error_cases_raise_the_typed_error_naming_the_field(case):
    proto = _proto(case)
    zone = case["time_zone"]
    calls = {
        "toInstant": lambda: to_instant(proto),
        "fromInstant": lambda: from_instant(_instant("2026-12-24T15:00:00Z"), zone),
        "dateIn": lambda: date_in(proto),
        "endOfDay": lambda: end_of_day(date(2026, 12, 24), zone),
        "decodeLegacyUtcMidnight": lambda: decode_legacy_utc_midnight(proto),
    }
    assert case["calls"]
    for name in case["calls"]:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", DeprecationWarning)
            with pytest.raises(ModelValidationError) as raised:
                calls[name]()
        assert raised.value.field == case["field"], name


def test_naive_datetime_raises():
    with pytest.raises(ModelValidationError) as raised:
        from_instant(datetime(2026, 12, 24, 15, 0), "America/New_York")
    assert raised.value.field == "local_timestamp.timestamp"


def test_fixed_offset_tzinfo_with_no_zone_raises():
    with pytest.raises(ModelValidationError) as raised:
        from_instant(datetime(2026, 12, 24, 15, 0, tzinfo=timezone(timedelta(hours=5))))
    assert raised.value.field == "local_timestamp.time_zone"


def test_explicit_zone_wins_over_the_tzinfo():
    moment = datetime(2026, 12, 25, 0, 0, tzinfo=ZoneInfo("Asia/Tokyo"))
    proto = from_instant(moment, "America/New_York")
    assert proto.time_zone == "America/New_York"
    assert date_in(proto) == date(2026, 12, 24)


def test_zone_from_the_tzinfo_when_no_zone_is_given():
    moment = datetime(2026, 12, 24, 10, 0, tzinfo=ZoneInfo("America/New_York"))
    assert from_instant(moment).time_zone == "America/New_York"
    assert from_instant(moment.astimezone(timezone.utc)).time_zone == "UTC"
    assert from_instant(pytz.timezone("Europe/London").localize(datetime(2026, 7, 15, 12, 0))).time_zone \
        == "Europe/London"


def test_end_of_day_takes_a_tzinfo():
    assert end_of_day(date(2026, 12, 24), ZoneInfo("America/New_York")) == _instant("2026-12-25T04:59:59.999Z")


def _code(source: str) -> str:
    """The source without comments or docstrings."""
    source = re.sub(r'"""[\s\S]*?"""', "", source)
    return re.sub(r"#[^\n]*", "", source)


def test_helper_never_reads_the_host_zone():
    code = _code(Path(local_timestamp.__file__).read_text())
    for banned in ("mktime", "localtime", "time.timezone", "tzlocal", "datetime.now()", "astimezone()",
                   "utcfromtimestamp", "today()"):
        assert banned not in code, banned
    assert not re.search(r"fromtimestamp\((?![^)]*tz)", code), "fromtimestamp without tz"
    assert not re.search(r"^import time|^from time import", code, re.M)


def test_legacy_decoder_warns_deprecated():
    proto = _proto(LEGACY[0])
    with pytest.warns(DeprecationWarning, match="decode_legacy_utc_midnight is deprecated"):
        decode_legacy_utc_midnight(proto)


def test_legacy_decoder_warns_before_a_bad_zone_raises():
    proto = _proto({"time_zone": " ", "timestamp": "2026-12-24T00:00:00.000Z"})
    with pytest.warns(DeprecationWarning):
        with pytest.raises(ModelValidationError) as raised:
            decode_legacy_utc_midnight(proto)
    assert raised.value.field == "local_timestamp.time_zone"


def test_lm713_fixture_has_every_case():
    assert len(STAMPS) == LM713["stamp_case_count"]
    assert len(PYTHON_NANOS) == LM713["python_nanos_case_count"]


def _stamp_proto(case: dict) -> LocalTimestampProto:
    return LocalTimestampProto(timestamp=Timestamp(seconds=case["seconds"], nanos=case["nanos"]),
                               time_zone=case["time_zone"])


def _zone_info(label: str) -> ZoneInfo:
    return ZoneInfo("UTC" if label == "Z" else label)


@pytest.mark.parametrize("case", STAMPS, ids=_ids(STAMPS))
def test_lm713_stamp_reads_as_its_local_wall_clock_and_writes_back(case):
    proto = _stamp_proto(case)
    assert proto == _proto(case)
    zone = _zone_info(case["time_zone"])

    local = to_instant(proto).astimezone(zone)
    assert local.replace(tzinfo=None) == datetime.fromisoformat(case["local"])
    assert local.isoformat().endswith(case["offset"])
    assert date_in(proto) == date.fromisoformat(case["expected_date"])

    wall = datetime.fromisoformat(case["local"]).replace(tzinfo=zone)
    assert from_instant(wall, case["time_zone"]) == proto


@pytest.mark.parametrize("case", PYTHON_NANOS, ids=_ids(PYTHON_NANOS))
def test_lm713_naive_serialize_writes_microseconds_times_1000(case):
    naive = datetime.fromisoformat(case["naive"])
    assert naive.tzinfo is None
    assert naive.microsecond == 123456

    stamp = ProtoSerializationUtil.serialize(naive)

    assert stamp.timestamp.nanos == case["expected_nanos"]
    assert stamp.timestamp.nanos == naive.microsecond * 1000
    # Seconds are unchanged: the host clock, as before LM-713.
    assert stamp.timestamp.seconds == int(time.mktime(naive.timetuple()))
    assert stamp.time_zone == case["expected_zone"]
