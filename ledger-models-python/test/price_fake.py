"""An in-memory Price gRPC server on 127.0.0.1 for the LM-532 tests.

Search ignores every request filter, like today's server: it returns every
seeded row, ``page_size`` rows per request (all of them when None), with an
opaque next_page_token ("page-<offset>") while rows remain. Each request is
kept in ``requests``, in order. The other RPCs are UNIMPLEMENTED.
"""
from concurrent import futures
from typing import Optional, Sequence

import grpc

from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.requests.price.query_price_request_pb2 import QueryPriceRequestProto
from fintekkers.requests.price.query_price_response_pb2 import QueryPriceResponseProto
from fintekkers.services.price_service import price_service_pb2_grpc
from fintekkers.wrappers.services.util.service_address import Endpoint
from fintekkers.wrappers.util.object_types import stamp_own

_TOKEN_PREFIX = "page-"


class FakePrice(price_service_pb2_grpc.PriceServicer):
    def __init__(self, rows: Sequence[PriceProto], page_size: Optional[int] = None):
        self.rows = list(rows)
        self.page_size = page_size
        self.requests: list[QueryPriceRequestProto] = []

    def Search(self, request, context):
        self.requests.append(request)
        offset = self._offset(request.page_token, context)
        size = self.page_size if self.page_size is not None else max(len(self.rows), 1)
        end = offset + size
        yield stamp_own(QueryPriceResponseProto(
            price_response=self.rows[offset:end],
            next_page_token=f"{_TOKEN_PREFIX}{end}" if end < len(self.rows) else "",
        ))

    @staticmethod
    def _offset(token: str, context) -> int:
        if not token:
            return 0
        if not token.startswith(_TOKEN_PREFIX) or not token[len(_TOKEN_PREFIX):].isdigit():
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, f"unknown page_token {token!r}")
        return int(token[len(_TOKEN_PREFIX):])


class FakePriceServer:
    """Starts ``FakePrice`` on a free port; ``stop()`` shuts it down."""

    def __init__(self, rows: Sequence[PriceProto], page_size: Optional[int] = None):
        self.servicer = FakePrice(rows, page_size)
        self.server = grpc.server(futures.ThreadPoolExecutor(max_workers=4))
        price_service_pb2_grpc.add_PriceServicer_to_server(self.servicer, self.server)
        self.port = self.server.add_insecure_port("127.0.0.1:0")
        self.server.start()

    @property
    def endpoint(self) -> Endpoint:
        return Endpoint("127.0.0.1", self.port, True)

    @property
    def requests(self) -> list[QueryPriceRequestProto]:
        return self.servicer.requests

    def stop(self) -> None:
        self.server.stop(None)
