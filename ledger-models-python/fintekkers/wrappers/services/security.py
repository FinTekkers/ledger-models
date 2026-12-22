from datetime import date, datetime
from typing import Generator, Optional, Sequence
from uuid import UUID

from grpc import RpcError
from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.wrappers.util.object_types import stamp, stamp_own
from fintekkers.models.position.position_util_pb2 import FieldMapEntry
from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.identifier.identifier_type_pb2 import IdentifierTypeProto
from fintekkers.requests.security.query_security_request_pb2 import (
    QuerySecurityRequestProto,
)
from fintekkers.requests.security.query_security_response_pb2 import (
    QuerySecurityResponseProto,
)
from fintekkers.models.price.price_series_pb2 import PriceSeriesBasisProto
from fintekkers.requests.price.price_series_request_pb2 import PriceSeriesRequestProto
from fintekkers.requests.price.price_series_response_pb2 import PriceSeriesResponseProto
from fintekkers.services.security_service.security_service_pb2_grpc import SecurityStub
from fintekkers.models.position.position_pb2 import PositionProto

from fintekkers.wrappers.models.position import Position
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.security.security_identifier import (
    validate_identifiers_for_create,
)
from fintekkers.wrappers.models.security import security_rules
from fintekkers.wrappers.requests.security import (
    QuerySecurityRequest,
    CreateSecurityRequest,
)
from fintekkers.wrappers.services.util.Environment import EnvConfig, ServiceType

from fintekkers.requests.security.get_fields_response_pb2 import GetFieldsResponseProto
from fintekkers.requests.security.get_field_values_response_pb2 import GetFieldValuesResponseProto
from google.protobuf.empty_pb2 import Empty
from google.protobuf.any_pb2 import Any
from fintekkers.requests.security.get_field_values_request_pb2 import GetFieldValuesRequestProto
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.util import link_cache as _link_cache

class SecurityService:
    # Singleton: the gRPC channel underlying `self.stub` is expensive to
    # construct (TCP / TLS handshake) and is intended to be long-lived and
    # multiplexed across calls. Consumers instantiate `SecurityService()`
    # ad-hoc — without caching, that produced a fresh channel per RPC.
    # See FinTekkers/ledger-models#223.
    #
    # Tests that need isolation should call
    # `SecurityService._reset_for_tests()` between cases.
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            instance = super().__new__(cls)
            print(
                "SecurityService connecting to: "
                + EnvConfig.api_url(ServiceType.SECURITY_SERVICE)
            )
            instance.stub = SecurityStub(
                EnvConfig.get_channel(ServiceType.SECURITY_SERVICE)
            )
            cls._instance = instance
        return cls._instance

    def __init__(self):
        # Init runs every time `SecurityService()` is called, even when
        # __new__ returns the cached instance — so all real init lives in
        # __new__ and __init__ is a no-op to avoid recreating the channel.
        pass

    @classmethod
    def _reset_for_tests(cls) -> None:
        """Drop the cached singleton so the next `SecurityService()` call
        reconstructs the channel. For test fixtures only."""
        cls._instance = None

    def search(self, request: QuerySecurityRequest) -> Generator[Security, None, None]:
        responses = self.stub.Search(request=request.proto)

        try:
            while not responses._is_complete():
                response: QuerySecurityResponseProto = responses.next()

                for security_proto in response.security_response:
                    yield Security(security_proto)
        except StopIteration:
            pass
        except RpcError as e:
            print(e)

        # This will send the cancel message to the server to kill the connection
        responses.cancel()

    def create_or_update(self, request: CreateSecurityRequest):
        # Client-side guard (#347): reject UNKNOWN_IDENTIFIER_TYPE and empty
        # identifier values before the gRPC round-trip. Same rule the server's
        # validateCreateRequest enforces.
        validate_identifiers_for_create(request.proto.security_input)
        # Security input rules (LM-258: a TBILL has no coupon). Raises
        # ModelValidationError before the gRPC round-trip.
        security_rules.require_valid(request.proto.security_input)
        response = self.stub.CreateOrUpdate(request.proto)
        # Write-through: surface the just-persisted entity to lazy-hydrate
        # wrappers via the process-wide LinkCache. See
        # docs/adr/lazy-link-hydration.md. Skips silently when the response
        # lacks the bitemporal anchor LinkCache needs.
        if response is not None and response.HasField("security_response"):
            persisted = response.security_response
            if persisted.HasField("uuid") and persisted.HasField("as_of"):
                uuid_obj = ProtoSerializationUtil.deserialize_required_uuid(persisted.uuid, "security.uuid").uuid
                as_of_dt = ProtoSerializationUtil.deserialize(persisted.as_of)
                _link_cache.SECURITY.put(uuid_obj, persisted, as_of_dt)
        return response

    def validate_create_or_update(self, request: CreateSecurityRequest):
        # Same client-side guard (#347) as create_or_update. validate_*
        # is the dry-run RPC; the consumer-side check is identical so the
        # dry run can't mask a UNKNOWN_IDENTIFIER_TYPE that would later fail.
        validate_identifiers_for_create(request.proto.security_input)
        security_rules.require_valid(request.proto.security_input)
        return self.stub.ValidateCreateOrUpdate(request.proto)

    def get_security_by_uuid(
        self, uuid: UUID, as_of: Optional[LocalTimestampProto] = None
    ) -> Optional[Security]:
        """Single-UUID resolution via the unary GetByIds RPC. Matches the
        wire shape LinkResolver._batch_fetch_securities uses.

        Parameters:
            uuid: the security UUID
            as_of: optional LocalTimestampProto; if set, returns the version
                of the record at that timestamp. None means latest.

        Returns:
            Security wrapper around the resolved SecurityProto, or None if
            no matching record exists.
        """
        request = stamp(QuerySecurityRequestProto(
            uuIds=[UUIDProto(raw_uuid=uuid.bytes)],
        ), ObjectTypeProto.OBJECT_TYPE_QUERY_SECURITY_REQUEST)
        if as_of is not None:
            request.as_of.CopyFrom(as_of)
        response = self.stub.GetByIds(request)
        if len(response.security_response) == 0:
            return None
        return Security(response.security_response[0])

    def get_security_uuid_by_identifier(self, identifier: str, identifier_type: IdentifierTypeProto) -> UUID:
        """
        Gets the security UUID from an identifier and identifier type.
        
        Args:
            identifier: The identifier value (e.g., "912796Y29")
            identifier_type: The type of identifier (e.g., CUSIP)
            
        Returns:
            The UUID of the security
            
        Raises:
            ValueError: If no security is found with the given identifier
        """
        # Create identifier proto
        identifier_proto = stamp_own(IdentifierProto(
            identifier_type=identifier_type,
            identifier_value=identifier
        ))
        
        # Create security query request
        security_query_request = QuerySecurityRequest.create_query_request({
            FieldProto.IDENTIFIER: identifier_proto
        })
        
        # Search for the security
        for security in self.search(security_query_request):
            return security.get_id()  # Return the first security found
        
        # If no security found, raise an error
        raise ValueError(f"Security not found for identifier: {identifier} of type: {identifier_type}")

    def get_price_series(
        self,
        security_id: UUID,
        bases: Sequence[PriceSeriesBasisProto],
        start: date,
        end: date,
        as_of: Optional[datetime] = None,
    ) -> PriceSeriesResponseProto:
        """LM-637: the price series of ``security_id`` from ``start`` to
        ``end`` (both included) in each of ``bases``, via the unary
        GetPriceSeries RPC (docs/adr/price_series.md). ``as_of`` is sent only
        when given. No bases, or ``start`` after ``end``, raises ValueError
        before any call; a gRPC error raises RpcError."""
        bases = list(bases)
        if not bases:
            raise ValueError("bases must name at least one PriceSeriesBasisProto")
        if start > end:
            raise ValueError("start_date must be on or before end_date")
        request = stamp_own(PriceSeriesRequestProto(
            security_id=ProtoSerializationUtil.serialize(security_id),
            start_date=ProtoSerializationUtil.serialize(start),
            end_date=ProtoSerializationUtil.serialize(end),
            bases=bases,
        ))
        if as_of is not None:
            request.as_of.CopyFrom(ProtoSerializationUtil.serialize(as_of))
        return self.stub.GetPriceSeries(request)

    def get_fields(self) -> list[FieldProto]:
        response:GetFieldsResponseProto = self.stub.GetFields(Empty())
        return response.fields

    def get_field_values(self, field:FieldProto) -> list[object]:
        request = stamp_own(GetFieldValuesRequestProto(field=field))
        response:GetFieldValuesResponseProto = self.stub.GetFieldValues(request)

        values = []
        for value in response.values:
            value:Any
            
            a: FieldMapEntry = FieldMapEntry(field=field, field_value_packed=value)

            ##TODO: This is a hack to get the field value. We need to find a better way to do this. 
            # Instead we should extract the logic relating to FieldMapEntry from Position
            # to make it reusable without having to create a Position object.
            position = Position(positionProto=PositionProto(fields=[a]))
            field_value = position.get_field(a)
            values.append(field_value)

        return values
