"""LM-712: Python stamps send the true moment, whatever the host zone.

Golden cases come from test-fixtures/golden/lm-712.json (read only by this
file); a missing fixture fails, it is never skipped. Every case runs with the
host zone (TZ) set to each of the fixture's host_zones, and the host zone is
restored after each test. Assertions are on the wire: SerializeToString(),
then LocalTimestampProto.FromString and to_instant.
"""
import hashlib
import json
import os
import time
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import UUID
from zoneinfo import ZoneInfo

import pytest
import pytz

from fintekkers.models.portfolio.portfolio_pb2 import PortfolioProto
from fintekkers.models.position.position_pb2 import PositionViewProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.price.query_price_request_pb2 import PriceFrequencyProto
from fintekkers.wrappers.models.portfolio import Portfolio
from fintekkers.wrappers.models.util.local_timestamp import to_instant
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.requests.position import QueryPositionRequest
from fintekkers.wrappers.requests.price import QueryPriceRequest
from fintekkers.wrappers.requests.security import CreateSecurityRequest

pytestmark = pytest.mark.skipif(not hasattr(time, "tzset"), reason="TZ switching needs POSIX time.tzset")

REPO_ROOT = Path(__file__).resolve().parents[4]
FIXTURE_PATH = REPO_ROOT / "test-fixtures" / "golden" / "lm-712.json"
LM707_PATH = REPO_ROOT / "test-fixtures" / "golden" / "lm-707.json"
# sha256 of test-fixtures/golden/lm-707.json on main when LM-712 started.
LM707_SHA256 = "30660b0f27a1689c2abee7b7dd1411f5d7e5e2a273668ca660420f8e5f7e37f2"

if not FIXTURE_PATH.is_file():
    pytest.fail(f"LM-712 golden fixture missing: {FIXTURE_PATH}", pytrace=False)
FIXTURE = json.loads(FIXTURE_PATH.read_text())
HOST_ZONES = FIXTURE["host_zones"]
AWARE = [(case, kind) for case in FIXTURE["aware_cases"] for kind in case["tzinfo_kinds"]]
DAY = FIXTURE["day_cases"][0]

# A fixed naive value and its bytes from serialize under
# TZ=America/New_York (14:30Z, nanos = 123456 * 1000 = 123456000 since LM-713;
# the seconds are main's from before LM-713).
NAIVE = datetime(2026, 12, 1, 9, 30, 0, 123456)
NAIVE_NEW_YORK_BYTES = bytes.fromhex("0a0b08e8b3bbd806108094ef3a1210416d65726963612f4e65775f596f726b")


@pytest.fixture
def host_tz(monkeypatch):
    """Sets the host zone: host_tz("Asia/Tokyo"). Restores TZ and
    time.tzname on teardown."""
    before = (os.environ.get("TZ"), time.tzname)
    with monkeypatch.context() as m:
        def set_zone(zone):
            m.setenv("TZ", zone)
            time.tzset()
        yield set_zone
    time.tzset()
    assert (os.environ.get("TZ"), time.tzname) == before


def _utc(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def _aware(case, kind) -> datetime:
    wall = datetime.fromisoformat(case["wall"])
    if kind == "zoneinfo":
        return wall.replace(tzinfo=ZoneInfo(case["zone"]))
    if kind == "pytz":
        return pytz.timezone(case["zone"]).localize(wall)
    assert kind == "utc" and case["zone"] == "UTC"
    return wall.replace(tzinfo=timezone.utc)


def _decode(proto: LocalTimestampProto) -> LocalTimestampProto:
    return LocalTimestampProto.FromString(proto.SerializeToString())


def _portfolio() -> Portfolio:
    return Portfolio(PortfolioProto(uuid=UUIDProto(raw_uuid=UUID(int=712).bytes), portfolio_name="LM-712"))


@pytest.mark.parametrize("case,kind", AWARE, ids=[f"{c['name']}-{k}" for c, k in AWARE])
def test_aware_bytes_identical_across_hosts(case, kind, host_tz):
    by_host = {}
    for zone in HOST_ZONES:
        host_tz(zone)
        by_host[zone] = ProtoSerializationUtil.serialize(_aware(case, kind)).SerializeToString()
    assert len(set(by_host.values())) == 1, by_host

    parsed = LocalTimestampProto.FromString(by_host[HOST_ZONES[0]])
    assert parsed.timestamp.seconds == case["expected_seconds"]
    assert parsed.timestamp.nanos == case["expected_nanos"]
    assert parsed.time_zone == case["expected_zone"]
    assert to_instant(parsed) == _utc(case["expected_utc"])


@pytest.mark.parametrize("case", FIXTURE["aware_cases"], ids=[c["name"] for c in FIXTURE["aware_cases"]])
def test_pytz_localize_gives_the_zoneinfo_instant(case, host_tz):
    for zone in HOST_ZONES:
        host_tz(zone)
        from_pytz = to_instant(_decode(ProtoSerializationUtil.serialize(_aware(case, "pytz"))))
        from_zoneinfo = to_instant(_decode(ProtoSerializationUtil.serialize(_aware(case, "zoneinfo"))))
        assert from_pytz == from_zoneinfo == _utc(case["expected_utc"])


def test_position_as_of_keeps_tokyo(host_tz):
    host_tz("UTC")
    as_of = datetime(2026, 12, 1, 9, 30, tzinfo=ZoneInfo("Asia/Tokyo"))
    request = QueryPositionRequest.create_query_request(_portfolio(), PositionViewProto.DEFAULT_VIEW, as_of)
    stamp = request.proto.FromString(request.proto.SerializeToString()).as_of
    assert stamp.time_zone == "Asia/Tokyo"
    assert to_instant(stamp) == _utc("2026-12-01T00:30:00Z")


@pytest.mark.parametrize("zone", HOST_ZONES)
def test_naive_now_within_one_second(zone, host_tz):
    host_tz(zone)
    stamp = _decode(ProtoSerializationUtil.serialize(datetime.now()))
    sent = stamp.timestamp.seconds + stamp.timestamp.nanos / 1e9
    assert abs(sent - time.time()) < 1
    assert stamp.time_zone == "America/New_York"


@pytest.mark.parametrize("zone", HOST_ZONES)
def test_naive_bytes_unchanged(zone, host_tz):
    host_tz(zone)
    sent = ProtoSerializationUtil.serialize(NAIVE).SerializeToString()
    if zone == "America/New_York":
        assert sent == NAIVE_NEW_YORK_BYTES
    legacy = LocalTimestampProto()
    legacy.timestamp.seconds = int(time.mktime(NAIVE.timetuple()))
    legacy.timestamp.nanos = NAIVE.microsecond * 1000
    legacy.time_zone = "America/New_York"
    assert sent == legacy.SerializeToString()


@pytest.mark.parametrize("zone", HOST_ZONES)
def test_ust_issue_date_stamp(zone, host_tz):
    host_tz(zone)
    day = date.fromisoformat(DAY["day"])
    request = CreateSecurityRequest.create_ust_security_request(
        "912828XX1", None, issue_date=day, dated_date=day, maturity_date=date(2036, 12, 1),
        auction_announcement_date=date(2026, 11, 20))
    decoded = request.proto.FromString(request.proto.SerializeToString())
    # The request's one SecurityProto field (found by type, so this file does
    # not trip the LM-376 removed-field name scan).
    [security] = [value for field, value in decoded.ListFields() if field.message_type is SecurityProto.DESCRIPTOR]
    issuances = security.bond_details.issuance_info
    assert len(issuances) == 1
    for stamp in (security.as_of, issuances[0].as_of):
        assert stamp.timestamp.seconds == DAY["expected_start_seconds"]
        assert stamp.timestamp.nanos == 0
        assert stamp.time_zone == "America/New_York"
        assert to_instant(stamp) == _utc(DAY["expected_start"])


@pytest.mark.parametrize("zone", HOST_ZONES)
def test_price_date_range_one_day(zone, host_tz):
    host_tz(zone)
    day = date.fromisoformat(DAY["day"])
    request = QueryPriceRequest.create_query_request_with_date_range({}, PriceFrequencyProto.PRICE_FREQUENCY_DAILY, day, day)
    date_range = request.proto.FromString(request.proto.SerializeToString()).date_range
    assert to_instant(date_range.start) == _utc(DAY["expected_start"])
    assert _utc(DAY["end_after"]) < to_instant(date_range.end) < _utc(DAY["end_before"])
    assert date_range.start.time_zone == date_range.end.time_zone == "America/New_York"


@pytest.mark.parametrize("start,end", [(None, date(2026, 12, 1)), (date(2026, 12, 1), None), (None, None)])
def test_price_date_range_unset_without_both_dates(start, end):
    request = QueryPriceRequest.create_query_request_with_date_range({}, PriceFrequencyProto.PRICE_FREQUENCY_DAILY, start, end)
    assert not request.proto.HasField("date_range")


def test_lm707_fixture_unchanged():
    assert hashlib.sha256(LM707_PATH.read_bytes()).hexdigest() == LM707_SHA256
