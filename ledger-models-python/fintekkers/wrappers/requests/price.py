import time
from decimal import Decimal
from datetime import date, datetime
from typing import Optional, Sequence
from uuid import UUID
from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid
from google.protobuf.any_pb2 import Any
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.position_filter_pb2 import PositionFilterProto
from fintekkers.models.position.position_util_pb2 import FieldMapEntry
from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.coupon_frequency_pb2 import NO_COUPON, SEMIANNUALLY
from fintekkers.models.security.coupon_type_pb2 import FIXED, FLOAT, ZERO
from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.identifier.identifier_type_pb2 import CUSIP
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.security.security_quantity_type_pb2 import ORIGINAL_FACE_VALUE
from fintekkers.models.security.product_type_pb2 import (
    TREASURY_NOTE,
    TREASURY_FRN,
    ProductTypeProto,
)
from fintekkers.models.util.date_range_pb2 import DateRangeProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.wrappers.util.object_types import stamp

from fintekkers.models.security.bond.issuance_pb2 import IssuanceProto

from fintekkers.requests.price.create_price_request_pb2 import CreatePriceRequestProto
from fintekkers.requests.price.query_price_request_pb2 import PriceFrequencyProto, PriceHorizonProto, QueryPriceRequestProto
from fintekkers.requests.security.create_security_request_pb2 import (
    CreateSecurityRequestProto,
)
from fintekkers.requests.security.query_security_request_pb2 import (
    QuerySecurityRequestProto,
)

from fintekkers.wrappers.models.position_filter import PositionFilter
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.util.date_utils import NEW_YORK, _new_york_midnight, get_date_proto
from fintekkers.wrappers.models.util.local_timestamp import end_of_day, from_instant
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil


class CreatePriceRequest:
    @staticmethod
    def create_price_request(
        security: SecurityProto,
        price: "Decimal | int" = Decimal(0),
    ):
        """
        Creates a request to create a price for the current asOf date with the provided price

            Parameters:
                    Security: the Security Proto for this price
                    price: the price as a Decimal or int (a float raises TypeError)

            Returns:
                    request (CreatePriceRequest): A request wrapper, with the fields attached
        """
        return CreatePriceRequest.create_or_update_request(security, price)

    @staticmethod
    def create_or_update_request(
        security,
        price: "Decimal | int",
        as_of_date: datetime = None,
        price_uuid: UUID = None,
        bid: "Decimal | int | None" = None,
        ask: "Decimal | int | None" = None,
    ):
        """Create a price upsert request.

        Parameters:
            security: SecurityProto (or Security wrapper) for this price.
            price: Decimal or int price (a float raises TypeError); None leaves
                the price unset.
            as_of_date: datetime for the price observation; defaults to now.
            price_uuid: deterministic UUID for idempotency; defaults to uuid4().
            bid, ask: optional Decimal or int bid and ask (LM-508).
        """
        if as_of_date is None:
            as_of_date = datetime.now()
        if price_uuid is None:
            price_uuid = FintekkersUuid.new_uuid().as_uuid()

        # Accept either a SecurityProto or a Security wrapper
        security_proto = security.proto if hasattr(security, "proto") else security

        as_of_proto: LocalTimestampProto = ProtoSerializationUtil.serialize(as_of_date)

        proto: CreatePriceRequestProto = stamp(CreatePriceRequestProto(
            create_price_input=stamp(PriceProto(
                uuid=UUIDProto(raw_uuid=price_uuid.bytes),
                as_of=as_of_proto,
                valid_from=as_of_proto,
                price=None if price is None else ProtoSerializationUtil.serialize(price),
                bid=None if bid is None else ProtoSerializationUtil.serialize(bid),
                ask=None if ask is None else ProtoSerializationUtil.serialize(ask),
                security=security_proto,
            ), ObjectTypeProto.OBJECT_TYPE_PRICE),
        ), ObjectTypeProto.OBJECT_TYPE_CREATE_PRICE_REQUEST)

        return CreatePriceRequest(proto=proto)

    def __init__(self, proto: CreateSecurityRequestProto):
        self.proto = proto


class PriceSearchInputError(ValueError):
    """LM-661: bad search options (an INVALID_ARGUMENT input error): a
    ``limit`` that is not an int in 1..2**31-1, or both ``date_range`` and
    ``horizon``. Raised before any request is built."""


_MAX_INT32 = 2**31 - 1


class QueryPriceRequest:
    def __init__(self, proto: CreatePriceRequestProto):
        self.proto = proto

    @staticmethod
    def create_search_request(
        as_of: "datetime | LocalTimestampProto",
        position_filter: "PositionFilter | PositionFilterProto",
        sources: Sequence[int] = (),
        *,
        limit: Optional[int] = None,
        date_range: Optional[DateRangeProto] = None,
        horizon: Optional[int] = None,
    ) -> "QueryPriceRequest":
        """LM-661: the Search request for ``PriceService.search``; use this
        builder in new code. It sets ``as_of``, the filter and ``sources``
        (PriceSourceProto values) as ``price_sources``, the same request the
        JS, Java and Rust wrappers build, and each option that is not None:

        - ``limit``: caps the total items across the Search stream; an int in
          1..2**31-1.
        - ``date_range``: sent as a stamped copy (the caller's is not
          changed); leave ``start`` unset for an open-start query.
        - ``horizon``: a PriceHorizonProto value, e.g. PRICE_HORIZON_MAX.

        An option left as None is not written. ``date_range`` and ``horizon``
        share the ``time_range`` oneof, so setting both raises
        PriceSearchInputError, as does a bad ``limit``.
        """
        if limit is not None and (isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= _MAX_INT32):
            raise PriceSearchInputError(f"limit must be an int in 1..{_MAX_INT32}, got {limit!r}")
        if date_range is not None and horizon is not None:
            raise PriceSearchInputError("set date_range or horizon, not both")

        if isinstance(as_of, datetime):
            as_of = ProtoSerializationUtil.serialize(as_of)
        if isinstance(position_filter, PositionFilter):
            position_filter = position_filter.to_proto()

        request = stamp(QueryPriceRequestProto(
            as_of=as_of,
            search_price_input=position_filter,
            price_sources=list(sources),
        ), ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST)
        if limit is not None:
            request.limit = limit
        if date_range is not None:
            copied = DateRangeProto()
            copied.CopyFrom(date_range)
            request.date_range.CopyFrom(stamp(copied, ObjectTypeProto.OBJECT_TYPE_DATE_RANGE))
        if horizon is not None:
            request.horizon = horizon
        return QueryPriceRequest(proto=request)

    @staticmethod
    def create_query_request(fields: dict,
                             frequency: PriceFrequencyProto,
                             horizon: PriceHorizonProto):
        """
        Returns a query request from a dict of field/values using a price horizon.

                Parameters:
                        fields (dict): A dictionary of fields with values
                        frequency: The price frequency (e.g. DAILY, HOURLY)
                        horizon: The price horizon (e.g. 1_DAY, 1_MONTH)

                Returns:
                        request (QueryPriceRequest): A request wrapper, with the fields attached
        """

        filters = QueryPriceRequest._build_filters(fields)

        as_of_proto: LocalTimestampProto = ProtoSerializationUtil.serialize(
            datetime.now()
        )

        request = stamp(QueryPriceRequestProto(
            search_price_input=stamp(PositionFilterProto(filters=filters), ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER),
            as_of=as_of_proto,
            frequency=frequency,
            horizon=horizon
        ), ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST)

        return QueryPriceRequest(proto=request)

    @staticmethod
    def create_query_request_with_date_range(fields: dict,
                             frequency: PriceFrequencyProto,
                             start_date: date,
                             end_date: date):
        """
        Returns a query request from a dict of field/values using a date range.

                Parameters:
                        fields (dict): A dictionary of fields with values
                        frequency: The price frequency
                        start_date: Start of the date range
                        end_date: End of the date range

                Returns:
                        request (QueryPriceRequest): A request wrapper, with the fields attached
        """

        filters = QueryPriceRequest._build_filters(fields)

        as_of_proto: LocalTimestampProto = ProtoSerializationUtil.serialize(
            datetime.now()
        )

        # Each day in New York, whatever the host zone (LM-712): start at its
        # midnight, end on its last millisecond.
        start_ts_proto = from_instant(_new_york_midnight(start_date)) if start_date else None
        end_ts_proto = from_instant(end_of_day(end_date, NEW_YORK), NEW_YORK) if end_date else None

        date_range_proto = stamp(DateRangeProto(start=start_ts_proto, end=end_ts_proto), ObjectTypeProto.OBJECT_TYPE_DATE_RANGE) if start_date and end_date else None

        request = stamp(QueryPriceRequestProto(
            search_price_input=stamp(PositionFilterProto(filters=filters), ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER),
            as_of=as_of_proto,
            frequency=frequency,
            date_range=date_range_proto
        ), ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST)

        return QueryPriceRequest(proto=request)

    @staticmethod
    def _build_filters(fields: dict) -> list:
        filters = []
        for field in fields:
            field_value = fields[field]
            if isinstance(field_value, str):
                entry = FieldMapEntry(field=field, string_value=field_value)
            else:
                packed_value: Any = Any()
                packed_value.Pack(msg=field_value)
                entry = FieldMapEntry(field=field, field_value_packed=packed_value)
            filters.append(entry)
        return filters
