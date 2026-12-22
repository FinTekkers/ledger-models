"""Client for the IndexComposition service (LM-638).

Stores an index's constituents, or an ETF's holdings with `shares_held`
(LM-587), and reads back the composition of one index active on one date.
ledger-service serves the RPCs (docs/adr/etf_lookthrough.md), so the default
channel is the ledger's; BROKER_HOST, when set, wins (see service_address).
`IndexCompositionService(endpoint)` sends to another endpoint.
"""
from datetime import date
from typing import Optional
from uuid import UUID

import grpc
from grpc import RpcError

from fintekkers.models.security.index_composition_pb2 import IndexCompositionProto
from fintekkers.requests.index_composition.create_index_composition_request_pb2 import (
    CreateIndexCompositionResponseProto,
)
from fintekkers.requests.index_composition.get_index_composition_request_pb2 import (
    GetIndexCompositionResponseProto,
)
from fintekkers.services.index_composition_service.index_composition_service_pb2_grpc import IndexCompositionStub
from fintekkers.wrappers.requests.index_composition import CreateIndexCompositionRequest, GetIndexCompositionRequest
from fintekkers.wrappers.services.util.Environment import EnvConfig, ServiceType
from fintekkers.wrappers.services.util.service_address import Endpoint


class IndexCompositionService:
    # Singleton, as PriceService (FinTekkers/ledger-models#223): one channel
    # per process. Tests that need isolation call
    # `IndexCompositionService._reset_for_tests()` between cases.
    # `IndexCompositionService(endpoint)` is a separate instance on its own
    # channel to that endpoint; it never touches the singleton.
    _instance = None
    _endpoint: Optional[Endpoint] = None

    def __new__(cls, endpoint: Optional[Endpoint] = None):
        if endpoint is not None:
            return cls._create(endpoint)
        if cls._instance is None:
            cls._instance = cls._create(None)
        return cls._instance

    def __init__(self, endpoint: Optional[Endpoint] = None):
        pass

    @classmethod
    def _create(cls, endpoint: Optional[Endpoint]) -> "IndexCompositionService":
        instance = super().__new__(cls)
        instance._endpoint = endpoint
        print("IndexCompositionService connecting to: " + instance._address())
        if endpoint is None:
            channel = EnvConfig.get_channel(ServiceType.LEDGER_SERVICE)
        elif endpoint.plaintext:
            channel = grpc.insecure_channel(endpoint.target)
        else:
            channel = grpc.secure_channel(endpoint.target, grpc.ssl_channel_credentials())
        instance.stub = IndexCompositionStub(channel)
        return instance

    @classmethod
    def _reset_for_tests(cls) -> None:
        cls._instance = None

    def _address(self) -> str:
        if self._endpoint is not None:
            return self._endpoint.target
        return EnvConfig.api_url(ServiceType.LEDGER_SERVICE)

    def _call(self, rpc, request):
        """``rpc(request)``; an RpcError is printed with the address, then re-raised."""
        try:
            return rpc(request)
        except RpcError as e:
            if e.code() == grpc.StatusCode.CANCELLED:
                print(f"Network call cancelled, likely due to a service error trying to contact {self._address()} ({e.details()})")
            else:
                print(f"Service unavailable trying to contact {self._address()} ({e.details()})")
            raise e

    def create_or_update(self, request: CreateIndexCompositionRequest) -> CreateIndexCompositionResponseProto:
        """Stores the request's composition. One with the same index and
        effective_date is replaced (last-writer-wins)."""
        return self._call(self.stub.CreateOrUpdate, request.proto)

    def get_response(self, index_uuid: UUID, as_of_date: date) -> GetIndexCompositionResponseProto:
        """The whole response for the composition of ``index_uuid`` active on
        ``as_of_date``, including resolved_effective_date."""
        request = GetIndexCompositionRequest.create(index_uuid, as_of_date)
        return self._call(self.stub.GetIndexComposition, request.proto)

    def get(self, index_uuid: UUID, as_of_date: date) -> Optional[IndexCompositionProto]:
        """The composition of ``index_uuid`` active on ``as_of_date`` (the most
        recent with effective_date <= as_of_date), or None when there is none."""
        response = self.get_response(index_uuid, as_of_date)
        if not response.HasField("composition"):
            return None
        return response.composition
