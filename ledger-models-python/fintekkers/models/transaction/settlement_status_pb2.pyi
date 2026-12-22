from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class SettlementStatusProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNSPECIFIED: _ClassVar[SettlementStatusProto]
    PENDING: _ClassVar[SettlementStatusProto]
    SETTLED: _ClassVar[SettlementStatusProto]
UNSPECIFIED: SettlementStatusProto
PENDING: SettlementStatusProto
SETTLED: SettlementStatusProto
