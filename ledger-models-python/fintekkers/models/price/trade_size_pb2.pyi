from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class TradeSizeProto(_message.Message):
    __slots__ = ("quantity", "is_capped")
    QUANTITY_FIELD_NUMBER: _ClassVar[int]
    IS_CAPPED_FIELD_NUMBER: _ClassVar[int]
    quantity: _decimal_value_pb2.DecimalValueProto
    is_capped: bool
    def __init__(self, quantity: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., is_capped: bool = ...) -> None: ...
