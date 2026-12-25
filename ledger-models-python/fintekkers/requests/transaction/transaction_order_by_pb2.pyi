from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class TransactionOrderByProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    TRANSACTION_ORDER_BY_UNSET: _ClassVar[TransactionOrderByProto]
    TRADE_DATE_NEWEST_FIRST: _ClassVar[TransactionOrderByProto]
    TRADE_DATE_OLDEST_FIRST: _ClassVar[TransactionOrderByProto]
TRANSACTION_ORDER_BY_UNSET: TransactionOrderByProto
TRADE_DATE_NEWEST_FIRST: TransactionOrderByProto
TRADE_DATE_OLDEST_FIRST: TransactionOrderByProto
