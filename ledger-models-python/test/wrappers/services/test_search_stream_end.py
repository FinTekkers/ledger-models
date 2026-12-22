"""LM-665: search() over a real in-process gRPC stream, for the price,
transaction, security and portfolio services.

The fake servers send their last message and then hold the stream open
before closing it. The old `while not responses._is_complete(): next()`
loop asked for one more message after the last one, got StopIteration
inside the generator and Python raised `RuntimeError: generator raised
StopIteration` (the TIPS sample crash). Also checks that a mid-stream
RpcError keeps each service's policy and that search() streams rows as
they arrive."""
import inspect
import threading
from concurrent import futures
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import grpc
import pytest

from fintekkers.models.portfolio.portfolio_pb2 import PortfolioProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.price.price_source_pb2 import PriceSourceProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.requests.portfolio.query_portfolio_request_pb2 import QueryPortfolioRequestProto
from fintekkers.requests.portfolio.query_portfolio_response_pb2 import QueryPortfolioResponseProto
from fintekkers.requests.price.query_price_request_pb2 import QueryPriceRequestProto
from fintekkers.requests.price.query_price_response_pb2 import QueryPriceResponseProto
from fintekkers.requests.security.query_security_request_pb2 import QuerySecurityRequestProto
from fintekkers.requests.security.query_security_response_pb2 import QuerySecurityResponseProto
from fintekkers.requests.transaction.query_transaction_request_pb2 import QueryTransactionRequestProto
from fintekkers.requests.transaction.query_transaction_response_pb2 import QueryTransactionResponseProto
from fintekkers.services.portfolio_service import portfolio_service_pb2_grpc
from fintekkers.services.price_service import price_service_pb2_grpc
from fintekkers.services.security_service import security_service_pb2_grpc
from fintekkers.services.transaction_service import transaction_service_pb2_grpc
from fintekkers.wrappers.models.portfolio import Portfolio
from fintekkers.wrappers.models.price import Price
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.transaction import Transaction
from fintekkers.wrappers.requests.portfolio import QueryPortfolioRequest
from fintekkers.wrappers.requests.price import QueryPriceRequest
from fintekkers.wrappers.requests.security import QuerySecurityRequest
from fintekkers.wrappers.requests.transaction import QueryTransactionRequest
from fintekkers.wrappers.services.portfolio import PortfolioService
from fintekkers.wrappers.services.price import PriceService
from fintekkers.wrappers.services.security import SecurityService
from fintekkers.wrappers.services.transaction import TransactionService
from fintekkers.wrappers.services.util.Environment import EnvConfig
from fintekkers.wrappers.services.util.service_address import Endpoint
from fintekkers.wrappers.util.object_types import stamp_own

# How long the fake holds the stream open after its last message.
CLOSE_DELAY_SECONDS = 0.3
# Upper bound on how long the gated fake waits for the test to release it.
GATE_TIMEOUT_SECONDS = 5.0

PACKAGE_ROOT = Path(__file__).resolve().parents[3] / "fintekkers"


@dataclass(frozen=True)
class Kind:
    name: str
    add_servicer: Callable
    servicer_base: type
    response: Callable  # list of row protos -> response proto
    row: Callable  # () -> one row proto
    request: Callable  # () -> the wrapper request search() takes
    wrapper: type
    raises_mid_stream: bool  # price and transaction re-raise; the others swallow


def _txn_row() -> TransactionProto:
    return TransactionProto(as_of=LocalTimestampProto(time_zone="America/New_York"))


KINDS = {
    "price": Kind(
        "price", price_service_pb2_grpc.add_PriceServicer_to_server, price_service_pb2_grpc.PriceServicer,
        lambda rows: QueryPriceResponseProto(price_response=rows),
        # Not TRADE_REPORT: search() drops those when no sources are named.
        lambda: PriceProto(price_source=PriceSourceProto.QUOTE),
        lambda: QueryPriceRequest(QueryPriceRequestProto()), Price, True,
    ),
    "transaction": Kind(
        "transaction", transaction_service_pb2_grpc.add_TransactionServicer_to_server,
        transaction_service_pb2_grpc.TransactionServicer,
        lambda rows: QueryTransactionResponseProto(transaction_response=rows),
        _txn_row,
        lambda: QueryTransactionRequest(QueryTransactionRequestProto()), Transaction, True,
    ),
    "security": Kind(
        "security", security_service_pb2_grpc.add_SecurityServicer_to_server,
        security_service_pb2_grpc.SecurityServicer,
        lambda rows: QuerySecurityResponseProto(security_response=rows),
        SecurityProto,
        lambda: QuerySecurityRequest(QuerySecurityRequestProto()), Security, False,
    ),
    "portfolio": Kind(
        "portfolio", portfolio_service_pb2_grpc.add_PortfolioServicer_to_server,
        portfolio_service_pb2_grpc.PortfolioServicer,
        lambda rows: QueryPortfolioResponseProto(portfolio_response=rows),
        PortfolioProto,
        lambda: QueryPortfolioRequest(QueryPortfolioRequestProto()), Portfolio, False,
    ),
}

SERVICE_CLASSES = [PriceService, TransactionService, SecurityService, PortfolioService]


def _make_servicer(kind: Kind, mode: str, release: threading.Event):
    """A servicer whose Search plays ``mode``:
    - "delayed": 2 responses x 2 rows, then holds the stream open.
    - "empty": no responses, then holds the stream open.
    - "abort": 1 response x 2 rows, then aborts with UNAVAILABLE.
    - "gated": 1 response x 2 rows, waits for ``release``, then 1 more."""

    def respond(n_rows: int):
        return stamp_own(kind.response([kind.row() for _ in range(n_rows)]))

    def search(self, request, context):
        if mode == "delayed":
            yield respond(2)
            yield respond(2)
            release.wait(CLOSE_DELAY_SECONDS)
        elif mode == "empty":
            release.wait(CLOSE_DELAY_SECONDS)
            return
        elif mode == "abort":
            yield respond(2)
            context.abort(grpc.StatusCode.UNAVAILABLE, "LM-665 fake: gone mid-stream")
        elif mode == "gated":
            yield respond(2)
            if not release.wait(GATE_TIMEOUT_SECONDS):
                context.abort(grpc.StatusCode.DEADLINE_EXCEEDED, "LM-665 fake: never released")
            yield respond(2)
        else:
            raise AssertionError(f"unknown mode {mode!r}")

    return type(f"Fake{kind.name.title()}", (kind.servicer_base,), {"Search": search})()


@pytest.fixture
def serve(monkeypatch):
    """Returns ``start(kind_name, mode) -> (service, release)``: starts a fake
    server for that service and returns the service wired to it. Stops every
    server, closes every channel and resets the singletons at teardown."""
    servers: list = []
    channels: list = []
    events: list = []
    for cls in (SecurityService, PortfolioService):
        cls._reset_for_tests()

    def start(kind_name: str, mode: str):
        kind = KINDS[kind_name]
        release = threading.Event()
        events.append(release)
        server = grpc.server(futures.ThreadPoolExecutor(max_workers=4))
        kind.add_servicer(_make_servicer(kind, mode, release), server)
        port = server.add_insecure_port("127.0.0.1:0")
        server.start()
        servers.append(server)
        endpoint = Endpoint("127.0.0.1", port, True)

        def channel(*_args, **_kwargs):
            ch = grpc.insecure_channel(endpoint.target)
            channels.append(ch)
            return ch

        if kind_name == "price":
            monkeypatch.setattr(EnvConfig, "channel_for", staticmethod(channel))
            service = PriceService(endpoint)
        elif kind_name == "transaction":
            service = TransactionService(stub=transaction_service_pb2_grpc.TransactionStub(channel()))
        else:
            monkeypatch.setattr(EnvConfig, "get_channel", staticmethod(channel))
            service = SecurityService() if kind_name == "security" else PortfolioService()
        return service, release

    yield start

    for event in events:
        event.set()
    for server in servers:
        server.stop(0)
    for ch in channels:
        ch.close()
    for cls in (SecurityService, PortfolioService):
        cls._reset_for_tests()


@pytest.mark.parametrize("kind_name", list(KINDS))
def test_search_returns_every_row_when_close_is_delayed(serve, kind_name):
    service, _ = serve(kind_name, "delayed")
    rows = list(service.search(KINDS[kind_name].request()))
    assert len(rows) == 4
    assert all(isinstance(r, KINDS[kind_name].wrapper) for r in rows)


@pytest.mark.parametrize("kind_name", list(KINDS))
def test_search_empty_stream_returns_no_rows(serve, kind_name):
    service, _ = serve(kind_name, "empty")
    assert list(service.search(KINDS[kind_name].request())) == []


@pytest.mark.parametrize("kind_name", list(KINDS))
def test_mid_stream_rpc_error_keeps_each_services_policy(serve, monkeypatch, kind_name):
    kind = KINDS[kind_name]
    service, _ = serve(kind_name, "abort")
    reconnects: list = []
    if kind_name == "portfolio":
        monkeypatch.setattr(PortfolioService, "_reconnect", lambda self: reconnects.append(self))

    rows: list = []
    gen = service.search(kind.request())
    if kind.raises_mid_stream:
        with pytest.raises(grpc.RpcError) as caught:
            for row in gen:
                rows.append(row)
        assert caught.value.code() == grpc.StatusCode.UNAVAILABLE
    else:
        rows = list(gen)

    assert len(rows) == 2
    if kind_name == "portfolio":
        assert len(reconnects) == 1


@pytest.mark.parametrize("service_class", SERVICE_CLASSES, ids=lambda c: c.__name__)
def test_search_is_a_generator_function(service_class):
    assert inspect.isgeneratorfunction(service_class.search)


@pytest.mark.parametrize("kind_name", list(KINDS))
def test_search_yields_first_row_before_the_rest_is_sent(serve, kind_name):
    service, release = serve(kind_name, "gated")
    gen = service.search(KINDS[kind_name].request())
    first = next(gen)
    # The server is still waiting on `release`, so the second response has
    # not been sent: a search() that buffered the stream would block here.
    assert not release.is_set()
    assert isinstance(first, KINDS[kind_name].wrapper)
    release.set()
    assert len([first, *gen]) == 4


def test_no_is_complete_call_left_in_the_package():
    offenders = [
        str(path.relative_to(PACKAGE_ROOT.parent))
        for path in sorted(PACKAGE_ROOT.rglob("*.py"))
        if "_is_complete(" in path.read_text(encoding="utf-8")
    ]
    assert PACKAGE_ROOT.is_dir()
    assert offenders == []
