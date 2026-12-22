from datetime import datetime
from typing import Generator, Optional, Sequence

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_pb2 import PositionViewProto
from fintekkers.requests.position.query_position_response_pb2 import QueryPositionResponseProto
from fintekkers.services.position_service.position_service_pb2_grpc import PositionStub

from fintekkers.wrappers.models.portfolio import Portfolio
from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.requests.position import QueryPositionRequest
from fintekkers.wrappers.services.util.Environment import EnvConfig, ServiceType


class PositionService:
    # Singleton (LM-637), as ValuationService: the gRPC channel is
    # constructed once and reused across all `PositionService()` calls in
    # the process. Tests that need isolation should call
    # `PositionService._reset_for_tests()` between cases.
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            instance = super().__new__(cls)
            print(
                "PositionService connecting to: "
                + EnvConfig.api_url(ServiceType.LEDGER_SERVICE)
            )
            instance.stub = PositionStub(
                EnvConfig.get_channel(ServiceType.LEDGER_SERVICE)
            )
            cls._instance = instance
        return cls._instance

    def __init__(self):
        pass

    @classmethod
    def _reset_for_tests(cls) -> None:
        cls._instance = None

    def search(
        self,
        portfolio: Portfolio,
        view: PositionViewProto,
        as_of: datetime,
        date_type: FieldProto = FieldProto.TRADE_DATE,
        fields: Optional[Sequence[FieldProto]] = None,
        measures: Optional[Sequence[MeasureProto]] = None,
    ) -> Generator[Position, None, None]:
        """The positions of ``portfolio`` in ``view`` as of ``as_of``, as the
        /free positions page asks for them: ``date_type`` (TRADE_DATE or
        SETTLEMENT_DATE) on or before ``as_of``'s date. ``fields`` and
        ``measures`` default to SECURITY, PORTFOLIO and DIRECTED_QUANTITY.
        A bad ``date_type`` raises ValueError before any call; a gRPC error
        raises RpcError."""
        request = QueryPositionRequest.create_query_request(
            portfolio, view, as_of, date_type, fields, measures
        )
        return self._search(request)

    def _search(self, request: QueryPositionRequest) -> Generator[Position, None, None]:
        responses = self.stub.Search(request.proto)
        try:
            for response in responses:
                response: QueryPositionResponseProto
                for position_proto in response.positions:
                    yield Position(position_proto)
        finally:
            responses.cancel()
