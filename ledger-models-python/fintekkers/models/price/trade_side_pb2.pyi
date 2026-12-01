from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class TradeSideProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_TRADE_SIDE: _ClassVar[TradeSideProto]
    CUSTOMER_BUY: _ClassVar[TradeSideProto]
    CUSTOMER_SELL: _ClassVar[TradeSideProto]
    INTER_DEALER: _ClassVar[TradeSideProto]
UNKNOWN_TRADE_SIDE: TradeSideProto
CUSTOMER_BUY: TradeSideProto
CUSTOMER_SELL: TradeSideProto
INTER_DEALER: TradeSideProto
