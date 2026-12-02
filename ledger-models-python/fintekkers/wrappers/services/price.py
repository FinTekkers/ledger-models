from datetime import date, datetime, time, timedelta, timezone
from typing import Generator, Optional, Sequence
from uuid import UUID
import grpc
from google.protobuf.timestamp_pb2 import Timestamp
from grpc import RpcError
from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.identifier.identifier_type_pb2 import IdentifierTypeProto
from fintekkers.models.util.date_range_pb2 import DateRangeProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.price.query_price_request_pb2 import (
    PriceFrequencyProto, PriceHorizonProto, QueryPriceRequestProto,
    PRICE_FREQUENCY_MINUTE, PRICE_FREQUENCY_HOURLY, PRICE_FREQUENCY_DAILY, 
    PRICE_FREQUENCY_WEEKLY, PRICE_HORIZON_1_DAY, PRICE_HORIZON_5_DAYS,
    PRICE_HORIZON_1_WEEK, PRICE_HORIZON_1_MONTH, PRICE_HORIZON_6_MONTHS,
    PRICE_HORIZON_1_YEAR, PRICE_HORIZON_5_YEAR, PRICE_HORIZON_MAX,
    PRICE_HORIZON_YEAR_TO_DATE
)
from fintekkers.requests.price.query_price_response_pb2 import QueryPriceResponseProto

from fintekkers.wrappers.models.price import Price
from fintekkers.wrappers.models.price_selection import ClosePrice, as_of_instant, latest, matches_sources, select_close
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.requests.price import CreatePriceRequest, QueryPriceRequest
from fintekkers.wrappers.requests.security import QuerySecurityRequest

from fintekkers.wrappers.services.util.Environment import EnvConfig, ServiceType
from fintekkers.wrappers.services.security import SecurityService
from fintekkers.wrappers.services.util.service_address import Endpoint
from fintekkers.wrappers.util.link_resolver import LinkResolver
from fintekkers.wrappers.util import link_cache as _link_cache
from fintekkers.wrappers.util.object_types import stamp, stamp_own

from fintekkers.services.price_service.price_service_pb2_grpc import PriceStub

# LM-532: rows per page get_price and get_close_price ask for.
PAGE_LIMIT = 1000
# LM-532: how far back get_price looks from its as_of.
LOOKBACK = timedelta(days=7)


class PriceService:
    # Singleton: see FinTekkers/ledger-models#223. The gRPC channel is
    # constructed once and reused across all `PriceService()` calls in
    # the process. Tests that need isolation should call
    # `PriceService._reset_for_tests()` between cases.
    # `PriceService(endpoint)` is a separate instance on its own channel to
    # that endpoint (e.g. a test server); it never touches the singleton.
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
    def _create(cls, endpoint: Optional[Endpoint]) -> "PriceService":
        instance = super().__new__(cls)
        instance._endpoint = endpoint
        # By default will access the broker.
        print("PriceService connecting to: " + instance._address())
        if endpoint is None:
            channel = EnvConfig.get_channel(ServiceType.PRICE_SERVICE)
        elif endpoint.plaintext:
            channel = grpc.insecure_channel(endpoint.target)
        else:
            channel = grpc.secure_channel(endpoint.target, grpc.ssl_channel_credentials())
        instance.stub = PriceStub(channel)
        return instance

    @classmethod
    def _reset_for_tests(cls) -> None:
        cls._instance = None

    def _address(self) -> str:
        if self._endpoint is not None:
            return self._endpoint.target
        return EnvConfig.api_url(ServiceType.PRICE_SERVICE)

    def get_latest_price(self, identifier: str, identifier_type: IdentifierTypeProto) -> Price:
        raise NotImplementedError("get_latest_price is not yet implemented")

    def get_price_as_of_datetime(self, identifier: str, identifier_type: IdentifierTypeProto,
                                 asof: datetime) -> Optional[Price]:
        """get_price for the security with this identifier (looked up through
        SecurityService, which raises ValueError when there is none)."""
        security_uuid: UUID = SecurityService().get_security_uuid_by_identifier(identifier, identifier_type)
        return self.get_price(security_uuid, asof)

    def get_price_as_of_date(self, identifier: str, identifier_type: IdentifierTypeProto,
                             asof: date) -> Optional[Price]:
        """get_price_as_of_datetime at the end of the UTC day ``asof``
        (23:59:59.999999 UTC)."""
        security_uuid: UUID = SecurityService().get_security_uuid_by_identifier(identifier, identifier_type)
        return self.get_price(security_uuid, datetime.combine(asof, time.max, tzinfo=timezone.utc))

    def get_price(self, security_id: UUID, as_of: datetime, sources: Sequence[int] = ()) -> Optional[Price]:
        """LM-532: the latest price of ``security_id`` in the week up to
        ``as_of`` (both ends included) from ``sources`` (PriceSourceProto
        values), or None. With no sources, every source but TRADE_REPORT. A
        naive ``as_of`` is read as UTC. A gRPC error raises RpcError."""
        as_of = _utc(as_of)
        request = _query_price_request(security_id, as_of)
        request.horizon = PRICE_HORIZON_1_WEEK
        request.price_sources.extend(sources)
        earliest, until = _instant(as_of - LOOKBACK), _instant(as_of)
        return _wrap(latest(
            p for p in self._search_all_pages(request)
            if earliest <= as_of_instant(p) <= until and matches_sources(p, sources)
        ))

    def get_close_price(self, security_id: UUID, on: date) -> ClosePrice:
        """LM-532: the close of ``security_id`` on the UTC day ``on``: the
        latest CLOSE price that day that is not a TRADE_REPORT; else the latest
        price that day that is not a TRADE_REPORT, with a warning; else no
        price. Never a price from another day. A gRPC error raises RpcError."""
        start = datetime.combine(on, time.min, tzinfo=timezone.utc)
        end = Timestamp(seconds=int((start + timedelta(days=1)).timestamp()) - 1, nanos=999_999_999)
        request = _query_price_request(security_id, datetime.now(timezone.utc))
        request.date_range.CopyFrom(stamp(DateRangeProto(
            start=_local_timestamp(start),
            end=LocalTimestampProto(timestamp=end, time_zone="UTC"),
        ), ObjectTypeProto.OBJECT_TYPE_DATE_RANGE))
        first, after = _instant(start), _instant(start + timedelta(days=1))
        return select_close(
            (p for p in self._search_all_pages(request) if first <= as_of_instant(p) < after), on)

    def _search_all_pages(self, request: QueryPriceRequestProto) -> list[PriceProto]:
        """Every row Search returns for ``request``, following next_page_token
        (read from the last message of each stream) until it is empty. No
        source filter."""
        rows: list[PriceProto] = []
        page = request
        while True:
            next_page_token = ""
            try:
                for response in self.stub.Search(request=page):
                    rows.extend(response.price_response)
                    next_page_token = response.next_page_token
            except RpcError as e:
                print(f"Price search failed trying to contact {self._address()} ({e.details()})")
                raise e
            if not next_page_token:
                return rows
            page = QueryPriceRequestProto()
            page.CopyFrom(request)
            page.page_token = next_page_token

    def _get_frequency_for_horizon(self, horizon: PriceHorizonProto) -> PriceFrequencyProto:
        """
        Maps a price horizon to an appropriate frequency for data retrieval.
        
        Args:
            horizon: The time horizon for the price data
            
        Returns:
            The appropriate frequency for the given horizon
        """
        if horizon == PRICE_HORIZON_1_DAY:
            return PRICE_FREQUENCY_MINUTE
        elif horizon == PRICE_HORIZON_5_DAYS:
            return PRICE_FREQUENCY_HOURLY
        elif horizon == PRICE_HORIZON_1_WEEK:
            return PRICE_FREQUENCY_HOURLY
        elif horizon == PRICE_HORIZON_1_MONTH:
            return PRICE_FREQUENCY_DAILY
        elif horizon == PRICE_HORIZON_6_MONTHS:
            return PRICE_FREQUENCY_DAILY
        elif horizon == PRICE_HORIZON_1_YEAR:
            return PRICE_FREQUENCY_DAILY
        elif horizon == PRICE_HORIZON_5_YEAR:
            return PRICE_FREQUENCY_WEEKLY
        elif horizon == PRICE_HORIZON_MAX:
            return PRICE_FREQUENCY_WEEKLY
        elif horizon == PRICE_HORIZON_YEAR_TO_DATE:
            return PRICE_FREQUENCY_DAILY
        else:
            # Default to daily frequency for unspecified or unknown horizons
            return PRICE_FREQUENCY_DAILY

    def get_prices(self, identifer:str, identifier_type: IdentifierTypeProto, horizon: PriceHorizonProto) -> Generator[Price, None, None]:
        # Map horizon to appropriate frequency
        frequency: PriceFrequencyProto = self._get_frequency_for_horizon(horizon)

        # Get security uuid from identifier and identifier type via the security service
        security_uuid: UUID = SecurityService().get_security_uuid_by_identifier(identifer, identifier_type)

        # Create price query request using the security UUID, frequency, and horizon.
        # The security goes in a SECURITY_ID filter: uuIds holds price IDs only.
        request = QueryPriceRequest.create_query_request(
            fields={
                FieldProto.SECURITY_ID: UUIDProto(raw_uuid=security_uuid.bytes)
            },
            frequency=frequency,
            horizon=horizon
        )

        # Yield each price as it comes in from the search
        for price in self.search(request):
            yield price

    def search_with_securities(
        self, request: QueryPriceRequest, link_resolver: "LinkResolver | None" = None
    ) -> list[Price]:
        """Search prices and hydrate each Price's embedded Security from
        link to full entity in one batched GetByIds call. Equivalent to:

            prices = list(price_service.search(request))
            LinkResolver().resolve_securities(prices)

        but with the LinkResolver instance reusable across calls. Pass a
        shared `link_resolver` to share caching across multiple service-
        wrapper calls in the same request scope. If omitted, a new resolver
        is constructed per call (no cross-call cache reuse).

        Mutates each returned Price.proto's embedded SecurityProto in place
        (link → full). See LinkResolver for cache + dedupe semantics.

        Returns a list (materialized from the underlying generator) because
        we must collect everything before issuing the batched resolve.
        """
        prices: list[Price] = list(self.search(request))
        resolver = link_resolver if link_resolver is not None else LinkResolver()
        resolver.resolve_securities(prices)
        return prices

    def search(self, request: QueryPriceRequest) -> Generator[Price, None, None]:
        """Streams the prices Search returns. LM-532: only rows from
        request.proto.price_sources; with none named, every source but
        TRADE_REPORT (the server ignores price_sources today, so the filter
        runs here). One page: next_page_token is not followed."""
        sources = list(request.proto.price_sources)
        responses = self.stub.Search(request=request.proto)

        try:
            while not responses._is_complete():
                response: QueryPriceResponseProto = responses.next()

                for price_proto in response.price_response:
                    if matches_sources(price_proto, sources):
                        yield Price(price_proto)
        except RpcError as e:
            if e.code() == grpc.StatusCode.CANCELLED:
                print(f"Network call cancelled, likely due to a service error trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            else:
                print(f"Service unavailable trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            raise e

        # This will send the cancel message to the server to kill the connection
        try:
            responses.cancel()
        except RpcError as e:
            print(f"Error cancelling response stream: {e}")

    def create_or_update(self, request: CreatePriceRequest):
        try:
            response = self.stub.CreateOrUpdate(request.proto)
        except RpcError as e:
            if e.code() == grpc.StatusCode.CANCELLED:
                print(f"Network call cancelled, likely due to a service error trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            else:
                print(f"Service unavailable trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            raise e
        # Write-through to LinkCache. price_response is a repeated field on
        # CreatePriceResponseProto.
        if response is not None:
            for persisted in response.price_response:
                if persisted.HasField("uuid") and persisted.HasField("as_of"):
                    uuid_obj = ProtoSerializationUtil.deserialize_required_uuid(persisted.uuid, "price.uuid").uuid
                    as_of_dt = ProtoSerializationUtil.deserialize(persisted.as_of)
                    _link_cache.PRICE.put(uuid_obj, persisted, as_of_dt)
        return response
        
    def get_price_by_uuid(self,uuid: UUID) -> Price:
        """
        Parameters:
            A UUID

        Returns:
            request (Price): Returns the Price proto for the UUID, or None if doesn't exist
        """
        uuid_proto = UUIDProto(raw_uuid=uuid.bytes)

        # request: QueryPriceRequest = QueryPriceRequest.create_query_request(
        #     {
        #         FieldProto.ID: uuid_proto,
        #     },
        #     frequency=None,
        #     start_date=None,
        #     end_date=None
        # )

        request:QueryPriceRequestProto = stamp_own(QueryPriceRequestProto(
            uuIds=[uuid_proto]
        ))

        try:
            prices = self.stub.GetByIds(request).price_response

            for price in prices:
                return Price(price)
        except RpcError as e:
            if e.code() == grpc.StatusCode.CANCELLED:
                print(f"Network call cancelled, likely due to a service error trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            else:
                print(f"Service unavailable trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            raise e
        
    def list_ids(self) -> list[UUID]:
        request: QueryPriceRequest = QueryPriceRequest.create_query_request_with_date_range(
            fields={},
            frequency=None,
            start_date=None,
            end_date=None
        )

        try:
            response: QueryPriceResponseProto = self.stub.ListIds(request.proto)

            ids: list[UUID] = []

            for price_proto in response.price_response:
                price_proto: PriceProto
                price_id = price_proto.uuid
                uuid: UUID = ProtoSerializationUtil.deserialize_required_uuid(price_id, "price.uuid").as_uuid()
                ids.append(uuid)

            return ids
        except RpcError as e:
            if e.code() == grpc.StatusCode.CANCELLED:
                print(f"Network call cancelled, likely due to a service error trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            else:
                print(f"Service unavailable trying to contact {EnvConfig.api_url(ServiceType.PRICE_SERVICE)} ({e.details()})")
            raise e


def _query_price_request(security_id: UUID, as_of: datetime) -> QueryPriceRequestProto:
    """A stamped request for ``security_id`` (a SECURITY_ID filter) as of
    ``as_of``, PAGE_LIMIT rows per page, with no frequency or horizon."""
    request = QueryPriceRequest.create_query_request(
        fields={FieldProto.SECURITY_ID: UUIDProto(raw_uuid=security_id.bytes)},
        frequency=None,
        horizon=None,
    ).proto
    request.as_of.CopyFrom(_local_timestamp(as_of))
    request.limit = PAGE_LIMIT
    return request


def _utc(value: datetime) -> datetime:
    """``value`` in UTC; a naive datetime is read as UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _instant(value: datetime) -> tuple[int, int]:
    """An aware datetime as (seconds, nanos), comparable with as_of_instant."""
    timestamp = Timestamp()
    timestamp.FromDatetime(value)
    return timestamp.seconds, timestamp.nanos


def _local_timestamp(value: datetime) -> LocalTimestampProto:
    """An aware datetime as a UTC LocalTimestampProto, keeping microseconds."""
    seconds, nanos = _instant(value)
    return LocalTimestampProto(timestamp=Timestamp(seconds=seconds, nanos=nanos), time_zone="UTC")


def _wrap(proto: Optional[PriceProto]) -> Optional[Price]:
    return Price(proto) if proto is not None else None
