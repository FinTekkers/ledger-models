"""LM-532: PriceService.get_price and get_close_price against a stub Price gRPC
server, through the real gRPC client. Driven by
test-fixtures/price/lm-532-cases.json, which the Java, Rust and JS tests share.
The stub ignores every request filter, so the client-side rules decide."""
import json
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import grpc
import pytest
from google.protobuf.timestamp_pb2 import Timestamp
from price_fake import FakePriceServer
from security_metric_fake import closed_port

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.price.price_kind_pb2 import PriceKindProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_source_pb2 import PriceSourceProto
from fintekkers.models.price.price_type_pb2 import PriceTypeProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.price.query_price_request_pb2 import PriceFrequencyProto, PriceHorizonProto
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.util.decimal import encode_decimal
from fintekkers.wrappers.services.price import PriceService
from fintekkers.wrappers.services.util.service_address import Endpoint
from fintekkers.wrappers.util.object_types import stamp_own

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE = json.loads((REPO_ROOT / "test-fixtures" / "price" / "lm-532-cases.json").read_text())
CASES = {case["id"]: case for case in FIXTURE["cases"]}
SECURITY = UUID(FIXTURE["security_uuid"])

# Every case id this suite handles: a new id in the fixture fails until added.
KNOWN_IDS = {
    "close_exists",
    "close_latest_of_two",
    "no_price_that_day_earlier_day_exists",
    "no_close_fallback",
    "trade_report_close_never_returned",
    "legacy_unset_fallback",
    "getprice_default_vs_trade_report",
    "two_pages",
    "market_filter_matches_unset",
    "unknown_filter_matches_market",
}


def _instant(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def _seconds(text: str) -> int:
    return int(_instant(text).timestamp())


def _row(uuid: str, spec: dict) -> PriceProto:
    proto = stamp_own(PriceProto(
        uuid=UUIDProto(raw_uuid=UUID(uuid).bytes),
        as_of=LocalTimestampProto(timestamp=Timestamp(seconds=_seconds(spec["as_of"])), time_zone="UTC"),
        security=Security.link_of_latest(SECURITY),
        price_type=PriceTypeProto.PERCENTAGE,
        price=encode_decimal(Decimal(spec["price"])),
    ))
    if "source" in spec:
        proto.price_source = PriceSourceProto.Value(spec["source"])
    if "kind" in spec:
        proto.price_kind = PriceKindProto.Value(spec["kind"])
    return proto


def _rows(case: dict) -> list[PriceProto]:
    rows = []
    filler = case.get("filler")
    if filler is not None:
        rows.extend(_row(f"{filler['uuid_prefix']}{i:012d}", filler) for i in range(filler["count"]))
    rows.extend(_row(spec["uuid"], spec) for spec in case["rows"])
    return rows


def _assert_request(request, expected: dict) -> None:
    assert [PriceSourceProto.Name(s) for s in request.price_sources] == expected["price_sources"]
    assert [PriceKindProto.Name(k) for k in request.price_kinds] == expected["price_kinds"]
    assert request.frequency == PriceFrequencyProto.PRICE_FREQUENCY_UNSPECIFIED
    assert request.limit == 1000
    assert request.page_token == ""
    [entry] = request.search_price_input.filters
    assert entry.field == FieldProto.SECURITY_ID
    security_id = UUIDProto()
    assert entry.field_value_packed.Unpack(security_id)
    assert security_id.raw_uuid == SECURITY.bytes
    if "date_range" in expected:
        expected_range = expected["date_range"]
        start, end = request.date_range.start, request.date_range.end
        assert (start.timestamp.seconds, start.timestamp.nanos) == (
            _seconds(expected_range["start"]), expected_range["start_nanos"])
        assert (end.timestamp.seconds, end.timestamp.nanos) == (
            _seconds(expected_range["end"]), expected_range["end_nanos"])
        assert start.time_zone == end.time_zone == "UTC"
    if "horizon" in expected:
        assert PriceHorizonProto.Name(request.horizon) == expected["horizon"]
    if "as_of" in expected:
        assert request.as_of.timestamp.seconds == _seconds(expected["as_of"])


def _uuid_of(price) -> "str | None":
    return None if price is None else str(price.get_uuid())


def test_fixture_ids_are_the_known_ids():
    assert set(CASES) == KNOWN_IDS


@pytest.mark.parametrize("case_id", sorted(KNOWN_IDS))
def test_case(case_id):
    case = CASES[case_id]
    server = FakePriceServer(_rows(case), case.get("page_size"))
    try:
        service = PriceService(server.endpoint)
        for index, call in enumerate(case["calls"]):
            expect = call["expect"]
            before = len(server.requests)
            if call["call"] == "close":
                result = service.get_close_price(SECURITY, date.fromisoformat(call["date"]))
                assert _uuid_of(result.price) == expect["uuid"], f"call {index}"
                assert result.warning == expect["warning"], f"call {index}"
            elif call["call"] == "price":
                sources = [PriceSourceProto.Value(name) for name in call["sources"]]
                price = service.get_price(SECURITY, _instant(call["as_of"]), sources)
                assert _uuid_of(price) == expect["uuid"], f"call {index}"
            else:
                pytest.fail(f"unknown call {call['call']!r} in case {case_id}")
            assert len(server.requests) > before, f"call {index} sent no request"
            _assert_request(server.requests[before], expect["request"])
            if "pages" in expect:
                assert len(server.requests) - before == expect["pages"], f"call {index}"
    finally:
        server.stop()


def test_explicit_endpoint_does_not_replace_the_singleton():
    server = FakePriceServer([])
    try:
        PriceService._reset_for_tests()
        assert PriceService(server.endpoint) is not PriceService(server.endpoint)
        assert PriceService._instance is None
    finally:
        server.stop()
        PriceService._reset_for_tests()


@pytest.mark.parametrize("call", [
    lambda service: service.get_price(SECURITY, datetime(2026, 12, 1, 17)),
    lambda service: service.get_close_price(SECURITY, date(2026, 12, 1)),
], ids=["get_price", "get_close_price"])
def test_grpc_error_raises_not_no_price(call):
    service = PriceService(Endpoint("127.0.0.1", closed_port(), True))
    with pytest.raises(grpc.RpcError) as e:
        call(service)
    assert e.value.code() == grpc.StatusCode.UNAVAILABLE
