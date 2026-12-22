"""LM-637: EnvConfig.api_key() reads $FINTEKKERS_API_KEY, and every service
wrapper sends it as x-api-key, or no key header when none is set. The key is
never printed or put in an error. All calls go to an in-process server."""
import json
import os
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import UUID

import grpc
import pytest

from api_key_fake import ABORT_DETAILS, RecordingServer, reset_wrappers
from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_pb2 import PositionProto, PositionViewProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_series_pb2 import PriceSeriesBasisProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.requests.security.query_security_request_pb2 import QuerySecurityRequestProto
from fintekkers.wrappers.models.portfolio import Portfolio
from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.models.price import Price
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.security.security_metric import SHARES_OUTSTANDING
from fintekkers.wrappers.requests.portfolio import QueryPortfolioRequest
from fintekkers.wrappers.requests.security import QuerySecurityRequest
from fintekkers.wrappers.services.index_composition import IndexCompositionService
from fintekkers.wrappers.services.portfolio import PortfolioService
from fintekkers.wrappers.services.position import PositionService
from fintekkers.wrappers.services.price import PriceService
from fintekkers.wrappers.services.security import SecurityService
from fintekkers.wrappers.services.security_metric import SecurityMetricService
from fintekkers.wrappers.services.transaction import TransactionService
from fintekkers.wrappers.services.util.Environment import EnvConfig, ServiceType
from fintekkers.wrappers.services.util.api_key import ApiKeyInterceptor
from fintekkers.wrappers.services.util.service_address import Endpoint
from fintekkers.wrappers.services.valuation import ValuationService

KEY = "lm637-test-key-5f1c9a"
UUID_1 = UUID(bytes=bytes([7] * 16))
AS_OF = datetime(2026, 12, 18, 16, 0)
FIXTURES = Path(__file__).resolve().parents[3] / "test-fixtures" / "product-inputs"


@pytest.fixture
def server(monkeypatch):
    fake = RecordingServer()
    monkeypatch.setenv("BROKER_HOST", fake.target)
    reset_wrappers()
    yield fake
    reset_wrappers()
    fake.stop()


# --- metric 1 ---------------------------------------------------------------

def test_api_key_env(monkeypatch):
    monkeypatch.setenv("FINTEKKERS_API_KEY", KEY)
    assert EnvConfig.api_key() == KEY

    monkeypatch.delenv("FINTEKKERS_API_KEY")
    assert EnvConfig.api_key() is None

    monkeypatch.setenv("FINTEKKERS_API_KEY", "")
    assert EnvConfig.api_key() is None


def test_empty_key_sends_no_header(server, monkeypatch):
    monkeypatch.setenv("FINTEKKERS_API_KEY", "")
    SecurityService().get_security_by_uuid(UUID_1)
    [call] = server.calls
    assert "x-api-key" not in call.metadata


# --- metric 2 ---------------------------------------------------------------

def _valuation_inputs():
    case = json.loads((FIXTURES / "equity.json").read_text())
    return (Security(SecurityProto.FromString(bytes.fromhex(case["security_hex"]))),
            Price(PriceProto.FromString(bytes.fromhex(case["price_hex"]))))


def _portfolio() -> Portfolio:
    return Portfolio.create_portfolio("Federal Reserve SOMA Holdings")


def _run_valuation():
    security, price = _valuation_inputs()
    ValuationService().run_valuation(security=security, position=Position(PositionProto()), price=price,
                                     measures=[MeasureProto.MARKET_VALUE], asOf=AS_OF)


# Each wrapper through a public method; Price/Search and Position/Search are
# server streams, so the streaming path is proven too.
CALLS = {
    "SecurityService": lambda: SecurityService().get_security_by_uuid(UUID_1),
    "SecurityService.get_price_series": lambda: SecurityService().get_price_series(
        UUID_1, [PriceSeriesBasisProto.PRICE_RETURN], date(2026, 1, 2), date(2026, 3, 31)),
    "PriceService": lambda: PriceService().get_price(UUID_1, datetime(2026, 12, 18, tzinfo=timezone.utc)),
    "PortfolioService": lambda: PortfolioService().get_portfolio_by_uuid(UUID_1),
    "TransactionService": lambda: TransactionService().get_transaction_by_uuid(UUID_1),
    "ValuationService": _run_valuation,
    "GrpcSecurityMetricFetcher": lambda: SecurityMetricService().get(SHARES_OUTSTANDING, [UUID_1]),
    "PositionService": lambda: list(PositionService().search(_portfolio(), PositionViewProto.DEFAULT_VIEW, AS_OF)),
    "IndexCompositionService": lambda: IndexCompositionService().get(UUID_1, date(2026, 12, 1)),
    # An explicit endpoint builds its own channel; it must send the key too.
    "IndexCompositionService(endpoint)": lambda: IndexCompositionService(
        Endpoint("127.0.0.1", _server_port(), plaintext=True)).get(UUID_1, date(2026, 12, 1)),
}


def _server_port() -> int:
    return int(os.environ["BROKER_HOST"].rsplit(":", 1)[1])


def _call_with(server, monkeypatch, wrapper, key):
    reset_wrappers()
    server.calls.clear()
    if key is None:
        monkeypatch.delenv("FINTEKKERS_API_KEY", raising=False)
    else:
        monkeypatch.setenv("FINTEKKERS_API_KEY", key)
    CALLS[wrapper]()
    assert server.calls, f"{wrapper} made no call to the mock server"
    return server.calls


@pytest.mark.parametrize("order", ["keyed_first", "unkeyed_first"])
@pytest.mark.parametrize("wrapper", list(CALLS))
def test_every_wrapper_sends_key(server, monkeypatch, wrapper, order):
    keys = [KEY, None] if order == "keyed_first" else [None, KEY]
    for key in keys:
        calls = _call_with(server, monkeypatch, wrapper, key)
        for call in calls:
            if key is None:
                assert "x-api-key" not in call.metadata, call.method
            else:
                assert call.metadata.get("x-api-key") == KEY, call.method


def test_a_second_call_on_the_same_singleton_sends_the_key(server, monkeypatch):
    monkeypatch.setenv("FINTEKKERS_API_KEY", KEY)
    SecurityService().get_security_by_uuid(UUID_1)
    SecurityService().get_security_by_uuid(UUID_1)
    assert [c.metadata.get("x-api-key") for c in server.calls] == [KEY, KEY]


def test_without_a_key_the_channel_is_the_plain_channel(server):
    channel = EnvConfig.get_channel(ServiceType.SECURITY_SERVICE)
    assert type(channel) is grpc._channel.Channel


# --- guardrail: the key is never logged -------------------------------------

@pytest.fixture
def rejecting_server(server, monkeypatch):
    server.abort = True
    monkeypatch.setenv("FINTEKKERS_API_KEY", KEY)
    return server


def _assert_no_key(*texts):
    for text in texts:
        assert KEY not in text


def test_key_not_logged(rejecting_server, capsys):
    errors = []

    # SecurityService.search and PortfolioService.search print(e) and swallow it.
    assert list(SecurityService().search(QuerySecurityRequest(QuerySecurityRequestProto()))) == []
    assert list(PortfolioService().search(QueryPortfolioRequest.create_query_request({}))) == []

    # PriceService and ValuationService print e.details() and re-raise.
    with pytest.raises(grpc.RpcError) as price_error:
        PriceService().get_price(UUID_1, datetime(2026, 12, 18, tzinfo=timezone.utc))
    errors.append(price_error.value)
    with pytest.raises(grpc.RpcError) as valuation_error:
        _run_valuation()
    errors.append(valuation_error.value)
    with pytest.raises(grpc.RpcError) as position_error:
        list(PositionService().search(_portfolio(), PositionViewProto.DEFAULT_VIEW, AS_OF))
    errors.append(position_error.value)

    # Every call reached the server with the key and was rejected.
    assert len(rejecting_server.calls) == 5
    assert all(c.metadata.get("x-api-key") == KEY for c in rejecting_server.calls)

    out, err = capsys.readouterr()
    assert ABORT_DETAILS in out  # the error paths did print
    _assert_no_key(out, err)
    for e in errors:
        assert e.code() == grpc.StatusCode.UNAUTHENTICATED
        _assert_no_key(str(e), repr(e), e.debug_error_string())


def test_security_metric_error_has_no_key(rejecting_server):
    with pytest.raises(Exception) as raised:
        SecurityMetricService().get(SHARES_OUTSTANDING, [UUID_1])
    _assert_no_key(str(raised.value), repr(raised.value))


def test_interceptor_and_channel_repr_have_no_key(monkeypatch, server):
    monkeypatch.setenv("FINTEKKERS_API_KEY", KEY)
    interceptor = ApiKeyInterceptor(KEY)
    channel = EnvConfig.get_channel(ServiceType.SECURITY_SERVICE)
    _assert_no_key(repr(interceptor), str(interceptor), repr(channel), str(channel))
