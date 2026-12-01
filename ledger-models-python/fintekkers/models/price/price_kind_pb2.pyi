from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class PriceKindProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_PRICE_KIND: _ClassVar[PriceKindProto]
    OPEN: _ClassVar[PriceKindProto]
    CLOSE: _ClassVar[PriceKindProto]
    INTRADAY: _ClassVar[PriceKindProto]
UNKNOWN_PRICE_KIND: PriceKindProto
OPEN: PriceKindProto
CLOSE: PriceKindProto
INTRADAY: PriceKindProto
