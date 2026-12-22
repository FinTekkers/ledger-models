from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class PriceSourceProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_PRICE_SOURCE: _ClassVar[PriceSourceProto]
    MARKET: _ClassVar[PriceSourceProto]
    TRADE: _ClassVar[PriceSourceProto]
    QUOTE: _ClassVar[PriceSourceProto]
    TRADE_REPORT: _ClassVar[PriceSourceProto]
    EVALUATED: _ClassVar[PriceSourceProto]
    PLACEHOLDER: _ClassVar[PriceSourceProto]
    NYFED_OPERATION: _ClassVar[PriceSourceProto]
UNKNOWN_PRICE_SOURCE: PriceSourceProto
MARKET: PriceSourceProto
TRADE: PriceSourceProto
QUOTE: PriceSourceProto
TRADE_REPORT: PriceSourceProto
EVALUATED: PriceSourceProto
PLACEHOLDER: PriceSourceProto
NYFED_OPERATION: PriceSourceProto
