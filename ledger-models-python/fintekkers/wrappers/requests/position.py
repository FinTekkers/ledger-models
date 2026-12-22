"""Position queries (LM-637): the request the /free positions page sends,
for PositionService.search."""
from datetime import datetime
from typing import Optional, Sequence

from google.protobuf.any_pb2 import Any

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_filter_pb2 import PositionFilterProto
from fintekkers.models.position.position_pb2 import PositionTypeProto, PositionViewProto
from fintekkers.models.position.position_util_pb2 import FieldMapEntry, PositionFilterOperator
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.position.query_position_request_pb2 import QueryPositionRequestProto
from fintekkers.requests.util.operation_pb2 import RequestOperationTypeProto

from fintekkers.wrappers.models.portfolio import Portfolio
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.util.object_types import stamp

# The date a position query cuts off on.
DATE_TYPES = (FieldProto.TRADE_DATE, FieldProto.SETTLEMENT_DATE)
# What the /free positions page asks for.
DEFAULT_FIELDS = (FieldProto.SECURITY, FieldProto.PORTFOLIO)
DEFAULT_MEASURES = (MeasureProto.DIRECTED_QUANTITY,)


def _packed(message) -> Any:
    packed = Any()
    packed.Pack(message)
    return packed


class QueryPositionRequest:
    @staticmethod
    def create_query_request(
        portfolio: Portfolio,
        view: PositionViewProto,
        as_of: datetime,
        date_type: FieldProto = FieldProto.TRADE_DATE,
        fields: Optional[Sequence[FieldProto]] = None,
        measures: Optional[Sequence[MeasureProto]] = None,
    ) -> "QueryPositionRequest":
        """Positions of ``portfolio`` in ``view`` as of ``as_of``: the filter
        is PORTFOLIO_ID EQUALS the portfolio's UUID and ``date_type``
        (TRADE_DATE or SETTLEMENT_DATE) LESS_THAN_OR_EQUALS ``as_of``'s date.
        Any other ``date_type`` raises ValueError."""
        if date_type not in DATE_TYPES:
            raise ValueError("date_type must be TRADE_DATE or SETTLEMENT_DATE")

        filters = [
            FieldMapEntry(
                field=FieldProto.PORTFOLIO_ID,
                field_value_packed=_packed(UUIDProto(raw_uuid=portfolio.get_uuid().bytes)),
                operator=PositionFilterOperator.EQUALS,
            ),
            FieldMapEntry(
                field=date_type,
                field_value_packed=_packed(ProtoSerializationUtil.serialize(as_of.date())),
                operator=PositionFilterOperator.LESS_THAN_OR_EQUALS,
            ),
        ]

        proto = stamp(QueryPositionRequestProto(
            operation_type=RequestOperationTypeProto.SEARCH,
            position_type=PositionTypeProto.TRANSACTION,
            position_view=view,
            fields=list(fields if fields is not None else DEFAULT_FIELDS),
            measures=list(measures if measures is not None else DEFAULT_MEASURES),
            filter_fields=stamp(PositionFilterProto(filters=filters), ObjectTypeProto.OBJECT_TYPE_POSITION_FILTER),
            as_of=ProtoSerializationUtil.serialize(as_of),
        ), ObjectTypeProto.OBJECT_TYPE_QUERY_POSITION_REQUEST)

        return QueryPositionRequest(proto)

    def __init__(self, proto: QueryPositionRequestProto):
        self.proto = proto
