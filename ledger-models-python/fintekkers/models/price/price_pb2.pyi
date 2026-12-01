from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_timestamp_pb2 as _local_timestamp_pb2
from fintekkers.models.util import uuid_pb2 as _uuid_pb2
from fintekkers.models.security import security_pb2 as _security_pb2
from fintekkers.models.price import price_type_pb2 as _price_type_pb2
from fintekkers.models.price import price_source_pb2 as _price_source_pb2
from fintekkers.models.price import price_kind_pb2 as _price_kind_pb2
from fintekkers.models.price import trade_side_pb2 as _trade_side_pb2
from fintekkers.models.price import trade_size_pb2 as _trade_size_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class PriceProto(_message.Message):
    __slots__ = ("object_type", "version", "uuid", "as_of", "is_link", "valid_from", "valid_to", "price", "security", "price_type", "price_source", "bid", "ask", "price_kind", "trade_side", "trade_size", "trade_time")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    UUID_FIELD_NUMBER: _ClassVar[int]
    AS_OF_FIELD_NUMBER: _ClassVar[int]
    IS_LINK_FIELD_NUMBER: _ClassVar[int]
    VALID_FROM_FIELD_NUMBER: _ClassVar[int]
    VALID_TO_FIELD_NUMBER: _ClassVar[int]
    PRICE_FIELD_NUMBER: _ClassVar[int]
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    PRICE_TYPE_FIELD_NUMBER: _ClassVar[int]
    PRICE_SOURCE_FIELD_NUMBER: _ClassVar[int]
    BID_FIELD_NUMBER: _ClassVar[int]
    ASK_FIELD_NUMBER: _ClassVar[int]
    PRICE_KIND_FIELD_NUMBER: _ClassVar[int]
    TRADE_SIDE_FIELD_NUMBER: _ClassVar[int]
    TRADE_SIZE_FIELD_NUMBER: _ClassVar[int]
    TRADE_TIME_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    uuid: _uuid_pb2.UUIDProto
    as_of: _local_timestamp_pb2.LocalTimestampProto
    is_link: bool
    valid_from: _local_timestamp_pb2.LocalTimestampProto
    valid_to: _local_timestamp_pb2.LocalTimestampProto
    price: _decimal_value_pb2.DecimalValueProto
    security: _security_pb2.SecurityProto
    price_type: _price_type_pb2.PriceTypeProto
    price_source: _price_source_pb2.PriceSourceProto
    bid: _decimal_value_pb2.DecimalValueProto
    ask: _decimal_value_pb2.DecimalValueProto
    price_kind: _price_kind_pb2.PriceKindProto
    trade_side: _trade_side_pb2.TradeSideProto
    trade_size: _trade_size_pb2.TradeSizeProto
    trade_time: _local_timestamp_pb2.LocalTimestampProto
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., uuid: _Optional[_Union[_uuid_pb2.UUIDProto, _Mapping]] = ..., as_of: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., is_link: bool = ..., valid_from: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., valid_to: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., price_type: _Optional[_Union[_price_type_pb2.PriceTypeProto, str]] = ..., price_source: _Optional[_Union[_price_source_pb2.PriceSourceProto, str]] = ..., bid: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., ask: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., price_kind: _Optional[_Union[_price_kind_pb2.PriceKindProto, str]] = ..., trade_side: _Optional[_Union[_trade_side_pb2.TradeSideProto, str]] = ..., trade_size: _Optional[_Union[_trade_size_pb2.TradeSizeProto, _Mapping]] = ..., trade_time: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ...) -> None: ...
