"""LM-637 golden case: the PriceSeriesRequestProto SecurityService.get_price_series
sends. LM-637 adds no calculation, so the golden case is the request itself:
one security, PRICE_RETURN and TOTAL_RETURN, 2026-01-02 to 2026-03-31
inclusive, no as_of. It is written out below in proto text format and compared
with the request the mock server received as parsed protos, so field order on
the wire cannot change the result. A failure is escalated, never tuned.
"""
from datetime import date
from uuid import UUID

import pytest
from google.protobuf import text_format

from api_key_fake import RecordingServer, reset_wrappers
from fintekkers.models.price.price_series_pb2 import PriceSeriesBasisProto
from fintekkers.requests.price.price_series_request_pb2 import PriceSeriesRequestProto
from fintekkers.wrappers.services.security import SecurityService

SECURITY = UUID("3f2b8c1e-6d4a-4f0b-9a7e-2c5d8e1f4a6b")

GOLDEN = r"""
object_type: OBJECT_TYPE_PRICE_SERIES_REQUEST
version { major: 0 minor: 0 patch: 1 }
security_id { raw_uuid: "?+\214\036mJO\013\232~,]\216\037Jk" }
start_date { year: 2026 month: 1 day: 2 }
end_date { year: 2026 month: 3 day: 31 }
bases: PRICE_RETURN
bases: TOTAL_RETURN
"""


@pytest.fixture
def server(monkeypatch):
    for var in ("BROKER_HOST", "API_URL", "FINTEKKERS_API_KEY"):
        monkeypatch.delenv(var, raising=False)
    fake = RecordingServer()
    monkeypatch.setenv("BROKER_HOST", fake.target)
    reset_wrappers()
    yield fake
    reset_wrappers()
    fake.stop()


def test_golden_uuid_is_the_case_security():
    assert text_format.Parse(GOLDEN, PriceSeriesRequestProto()).security_id.raw_uuid == SECURITY.bytes


def test_get_price_series_sends_the_golden_request(server):
    SecurityService().get_price_series(
        SECURITY,
        [PriceSeriesBasisProto.PRICE_RETURN, PriceSeriesBasisProto.TOTAL_RETURN],
        date(2026, 1, 2),
        date(2026, 3, 31),
    )

    [received] = server.requests("Security/GetPriceSeries", PriceSeriesRequestProto)
    assert received == text_format.Parse(GOLDEN, PriceSeriesRequestProto())
