"""An in-process gRPC server on 127.0.0.1 for the LM-637 tests.

It answers the RPCs the wrappers make with empty (or seeded) responses and
keeps each call's method, metadata and raw request bytes in ``calls``, in
order. With ``abort`` set, every call fails UNAUTHENTICATED. Any other RPC is
UNIMPLEMENTED. Never the live ledger: point BROKER_HOST at ``target``.
"""
from concurrent import futures
from typing import Callable, NamedTuple, Optional

import grpc

from fintekkers.requests.index_composition.get_index_composition_request_pb2 import (
    GetIndexCompositionResponseProto,
)
from fintekkers.requests.portfolio.query_portfolio_response_pb2 import QueryPortfolioResponseProto
from fintekkers.requests.position.query_position_response_pb2 import QueryPositionResponseProto
from fintekkers.requests.price.price_series_response_pb2 import PriceSeriesResponseProto
from fintekkers.requests.price.query_price_response_pb2 import QueryPriceResponseProto
from fintekkers.requests.security.query_security_response_pb2 import QuerySecurityResponseProto
from fintekkers.requests.security_metric.get_latest_security_metric_request_pb2 import (
    GetLatestSecurityMetricResponseProto,
)
from fintekkers.requests.transaction.query_transaction_response_pb2 import QueryTransactionResponseProto
from fintekkers.requests.valuation.valuation_response_pb2 import ValuationResponseProto

ABORT_DETAILS = "missing or invalid API key"


class Call(NamedTuple):
    method: str
    metadata: dict
    request: bytes


class _Recorder(grpc.GenericRpcHandler):
    def __init__(self, server: "RecordingServer"):
        self.server = server

    def service(self, handler_call_details):
        method = handler_call_details.method
        server = self.server
        if method not in server.unary and method not in server.streams:
            return None

        def record(request, context):
            server.calls.append(Call(method, dict(context.invocation_metadata()), request))
            if server.abort:
                context.abort(grpc.StatusCode.UNAUTHENTICATED, ABORT_DETAILS)

        serialize = lambda message: message.SerializeToString()  # noqa: E731
        if method in server.unary:
            def unary(request, context):
                record(request, context)
                return server.unary[method]()
            return grpc.unary_unary_rpc_method_handler(unary, response_serializer=serialize)

        def stream(request, context):
            record(request, context)
            yield from server.streams[method]()
        return grpc.unary_stream_rpc_method_handler(stream, response_serializer=serialize)


class RecordingServer:
    """Starts on a free port; ``stop()`` shuts it down. ``positions`` are the
    rows Position/Search returns, ``portfolios`` those Portfolio/Search does."""

    def __init__(self, abort: bool = False):
        self.abort = abort
        self.calls: list[Call] = []
        self.positions: list = []
        self.portfolios: list = []
        self.unary: dict[str, Callable] = {
            "/fintekkers.services.security_service.Security/GetByIds": QuerySecurityResponseProto,
            "/fintekkers.services.security_service.Security/GetPriceSeries": PriceSeriesResponseProto,
            "/fintekkers.services.portfolio_service.Portfolio/GetByIds": QueryPortfolioResponseProto,
            "/fintekkers.services.transaction_service.Transaction/GetByIds": QueryTransactionResponseProto,
            "/fintekkers.services.valuation_service.Valuation/RunValuation": ValuationResponseProto,
            "/fintekkers.services.security_metric_service.SecurityMetric/GetLatest":
                GetLatestSecurityMetricResponseProto,
            "/fintekkers.services.index_composition_service.IndexComposition/GetIndexComposition":
                GetIndexCompositionResponseProto,
        }
        self.streams: dict[str, Callable] = {
            "/fintekkers.services.security_service.Security/Search":
                lambda: iter([QuerySecurityResponseProto()]),
            "/fintekkers.services.price_service.Price/Search": lambda: iter([QueryPriceResponseProto()]),
            "/fintekkers.services.portfolio_service.Portfolio/Search":
                lambda: iter([QueryPortfolioResponseProto(portfolio_response=self.portfolios)]),
            "/fintekkers.services.position_service.Position/Search":
                lambda: iter([QueryPositionResponseProto(positions=self.positions)]),
        }
        self.server = grpc.server(futures.ThreadPoolExecutor(max_workers=4))
        self.server.add_generic_rpc_handlers((_Recorder(self),))
        self.port = self.server.add_insecure_port("127.0.0.1:0")
        self.server.start()

    @property
    def target(self) -> str:
        return f"127.0.0.1:{self.port}"

    def requests(self, method_suffix: str, proto_class) -> list:
        """The parsed requests of every call to a method ending ``method_suffix``."""
        return [proto_class.FromString(c.request) for c in self.calls if c.method.endswith(method_suffix)]

    def stop(self, grace: Optional[float] = None) -> None:
        self.server.stop(grace)


def reset_wrappers() -> None:
    """Drop every wrapper singleton and the installed security metric
    fetcher, so the next call builds a new channel (and reads the key again)."""
    from fintekkers.wrappers.services import security_metric
    from fintekkers.wrappers.services.index_composition import IndexCompositionService
    from fintekkers.wrappers.services.portfolio import PortfolioService
    from fintekkers.wrappers.services.position import PositionService
    from fintekkers.wrappers.services.price import PriceService
    from fintekkers.wrappers.services.security import SecurityService
    from fintekkers.wrappers.services.transaction import TransactionService
    from fintekkers.wrappers.services.valuation import ValuationService

    for wrapper in (SecurityService, PriceService, PortfolioService, TransactionService,
                    ValuationService, PositionService, IndexCompositionService,
                    security_metric.SecurityMetricService):
        wrapper._reset_for_tests()
    security_metric.set_security_metric_fetcher(None)
