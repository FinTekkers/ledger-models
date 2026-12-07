from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class CallTypeProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_CALL_TYPE: _ClassVar[CallTypeProto]
    ONE_TIME: _ClassVar[CallTypeProto]
    FROM_DATE: _ClassVar[CallTypeProto]
    PAR_CALL: _ClassVar[CallTypeProto]
    MAKE_WHOLE: _ClassVar[CallTypeProto]
UNKNOWN_CALL_TYPE: CallTypeProto
ONE_TIME: CallTypeProto
FROM_DATE: CallTypeProto
PAR_CALL: CallTypeProto
MAKE_WHOLE: CallTypeProto

class CallScheduleEntryProto(_message.Message):
    __slots__ = ("start_date", "price", "type", "make_whole_spread_bps")
    START_DATE_FIELD_NUMBER: _ClassVar[int]
    PRICE_FIELD_NUMBER: _ClassVar[int]
    TYPE_FIELD_NUMBER: _ClassVar[int]
    MAKE_WHOLE_SPREAD_BPS_FIELD_NUMBER: _ClassVar[int]
    start_date: _local_date_pb2.LocalDateProto
    price: _decimal_value_pb2.DecimalValueProto
    type: CallTypeProto
    make_whole_spread_bps: _decimal_value_pb2.DecimalValueProto
    def __init__(self, start_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., type: _Optional[_Union[CallTypeProto, str]] = ..., make_whole_spread_bps: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...
