"""LM-637: SecurityService.get_price_series sends the given security, bases
and dates on the unary GetPriceSeries RPC."""
from datetime import date, datetime
from uuid import UUID

import pytest

from api_key_fake import RecordingServer, reset_wrappers
from fintekkers.models.price.price_series_pb2 import PriceSeriesBasisProto
from fintekkers.requests.price.price_series_request_pb2 import PriceSeriesRequestProto
from fintekkers.requests.price.price_series_response_pb2 import PriceSeriesResponseProto
from fintekkers.wrappers.services.security import SecurityService

SECURITY = UUID("3f2b8c1e-6d4a-4f0b-9a7e-2c5d8e1f4a6b")
BASES = [PriceSeriesBasisProto.PRICE_RETURN, PriceSeriesBasisProto.TOTAL_RETURN]


@pytest.fixture
def server(monkeypatch):
    fake = RecordingServer()
    monkeypatch.setenv("BROKER_HOST", fake.target)
    reset_wrappers()
    yield fake
    reset_wrappers()
    fake.stop()


def _received(server) -> PriceSeriesRequestProto:
    [request] = server.requests("Security/GetPriceSeries", PriceSeriesRequestProto)
    return request


def test_get_price_series_request(server):
    response = SecurityService().get_price_series(SECURITY, BASES, date(2026, 1, 2), date(2026, 3, 31))

    assert isinstance(response, PriceSeriesResponseProto)
    request = _received(server)
    assert request.security_id.raw_uuid == SECURITY.bytes
    assert list(request.bases) == BASES
    assert (request.start_date.year, request.start_date.month, request.start_date.day) == (2026, 1, 2)
    assert (request.end_date.year, request.end_date.month, request.end_date.day) == (2026, 3, 31)
    assert not request.HasField("as_of")


def test_as_of_is_sent_when_given(server):
    SecurityService().get_price_series(SECURITY, BASES, date(2026, 1, 2), date(2026, 1, 2),
                                       as_of=datetime(2026, 4, 1, 9, 30))
    assert _received(server).HasField("as_of")


def test_empty_bases_raises_and_sends_nothing(server):
    with pytest.raises(ValueError) as raised:
        SecurityService().get_price_series(SECURITY, [], date(2026, 1, 2), date(2026, 3, 31))
    assert str(raised.value) == "bases must name at least one PriceSeriesBasisProto"
    assert server.calls == []


def test_start_after_end_raises_and_sends_nothing(server):
    with pytest.raises(ValueError) as raised:
        SecurityService().get_price_series(SECURITY, BASES, date(2026, 3, 31), date(2026, 1, 2))
    assert str(raised.value) == "start_date must be on or before end_date"
    assert server.calls == []
