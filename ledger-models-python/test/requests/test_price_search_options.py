"""LM-661: QueryPriceRequest.create_search_request's optional limit,
date_range and horizon, and the request PriceService.search sends for it
(through the recording stub of test_services_stamp.py: search's
`_is_complete()` loop is not driven through a real gRPC stream here). With no options
the request is the one recorded from the wrapper before LM-661 in
test-fixtures/wire/lm-661-search-no-options.hex, which the Java, Rust and JS
suites share."""
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

import pytest
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.position_util_pb2 import PositionFilterOperator
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.util.date_range_pb2 import DateRangeProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.price.query_price_request_pb2 import PRICE_HORIZON_MAX, QueryPriceRequestProto
from fintekkers.requests.price.query_price_response_pb2 import QueryPriceResponseProto
from fintekkers.wrappers.models.position_filter import PositionFilter
from fintekkers.wrappers.requests.price import PriceSearchInputError, QueryPriceRequest
from fintekkers.wrappers.services.price import PriceService

from wrappers.services.test_services_stamp import _stream, calls  # noqa: F401 (calls is a fixture)

REPO_ROOT = Path(__file__).resolve().parents[3]
NO_OPTIONS = QueryPriceRequestProto.FromString(
    bytes.fromhex((REPO_ROOT / "test-fixtures" / "wire" / "lm-661-search-no-options.hex").read_text().strip()))


def _utc(text: str) -> LocalTimestampProto:
    seconds = int(datetime.fromisoformat(text).replace(tzinfo=timezone.utc).timestamp())
    return LocalTimestampProto(timestamp=Timestamp(seconds=seconds), time_zone="UTC")


# The fixture's inputs.
AS_OF = _utc("2026-01-02T15:04:05")


def _filter() -> PositionFilter:
    return PositionFilter().add_filter(
        FieldProto.SECURITY_ID, PositionFilterOperator.EQUALS, UUID("00000000-0000-0000-0000-000000000661"))


def _open_start() -> DateRangeProto:
    """End set, start unset."""
    return DateRangeProto(end=_utc("2026-12-01T00:00:00"))


def _search_request(**options) -> QueryPriceRequestProto:
    return QueryPriceRequest.create_search_request(AS_OF, _filter(), (), **options).proto


def _without(request: QueryPriceRequestProto, field: str) -> QueryPriceRequestProto:
    rest = QueryPriceRequestProto()
    rest.CopyFrom(request)
    rest.ClearField(field)
    return rest


def test_no_options_is_the_recorded_request():
    assert _search_request() == NO_OPTIONS
    # The filter as a proto: the same request.
    assert QueryPriceRequest.create_search_request(AS_OF, _filter().to_proto()).proto == NO_OPTIONS


def test_limit_only_sets_limit_and_no_time_range():
    request = _search_request(limit=10)
    assert request.limit == 10
    assert request.WhichOneof("time_range") is None
    assert not request.HasField("date_range")
    assert _without(request, "limit") == NO_OPTIONS


def test_open_start_date_range_only_sets_date_range_and_no_limit():
    date_range = _open_start()
    before = date_range.SerializeToString()
    request = _search_request(date_range=date_range)
    assert request.WhichOneof("time_range") == "date_range"
    assert request.limit == 0
    assert not request.date_range.HasField("start")
    assert request.date_range.end == date_range.end
    assert request.date_range.object_type == ObjectTypeProto.OBJECT_TYPE_DATE_RANGE
    # The caller's range is copied, not stamped in place.
    assert date_range.SerializeToString() == before
    assert _without(request, "date_range") == NO_OPTIONS


def test_horizon_max_only_sets_horizon_and_no_date_range_or_limit():
    request = _search_request(horizon=PRICE_HORIZON_MAX)
    assert request.WhichOneof("time_range") == "horizon"
    assert request.horizon == PRICE_HORIZON_MAX
    assert not request.HasField("date_range")
    assert request.limit == 0
    assert _without(request, "horizon") == NO_OPTIONS


@pytest.mark.parametrize("options", [
    {"date_range": DateRangeProto(), "horizon": PRICE_HORIZON_MAX},
    {"limit": 0},
    {"limit": -1},
    {"limit": True},
    {"limit": 1.5},
])
def test_bad_options_raise_the_input_error(options):
    with pytest.raises(PriceSearchInputError):
        _search_request(**options)


def _three_rows_and_a_next_page():
    """One Search message: 3 rows and a non-empty next_page_token."""
    return QueryPriceResponseProto(
        price_response=[
            PriceProto(uuid=UUIDProto(raw_uuid=UUID(int=i + 1).bytes), as_of=_utc(f"2026-12-0{i + 1}T17:00:00"))
            for i in range(3)
        ],
        next_page_token="page-3",
    )


def test_search_sends_the_built_request(calls):
    request = QueryPriceRequest.create_search_request(AS_OF, _filter(), limit=10)
    list(PriceService().search(request))
    assert calls.rpcs() == [("PriceService", "Search")]
    assert calls.calls[0][2] == request.proto


@pytest.mark.parametrize("options", [{"limit": 2}, {}])
def test_search_reads_one_page_and_trims_nothing(calls, options):
    calls.responses[("PriceService", "Search")] = _stream(_three_rows_and_a_next_page())
    prices = list(PriceService().search(QueryPriceRequest.create_search_request(AS_OF, _filter(), **options)))
    # One request, next_page_token not followed; the stub ignores limit and
    # sends 3 rows: all 3 come back.
    assert calls.rpcs() == [("PriceService", "Search")]
    assert calls.calls[0][2].page_token == ""
    assert len(prices) == 3
