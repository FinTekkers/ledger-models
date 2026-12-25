from fintekkers.models.position import measure_pb2 as _measure_pb2
from fintekkers.requests.util.errors import message_pb2 as _message_pb2
from fintekkers.requests.util.errors import field_violation_pb2 as _field_violation_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class ErrorCode(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_ERROR: _ClassVar[ErrorCode]
    WARNING: _ClassVar[ErrorCode]
    CALLABLE_WITHOUT_SCHEDULE: _ClassVar[ErrorCode]
    NO_CALL_AFTER_SETTLEMENT: _ClassVar[ErrorCode]
    STALE_PRICE: _ClassVar[ErrorCode]
    NO_PRICE: _ClassVar[ErrorCode]
    ZERO_COST: _ClassVar[ErrorCode]
    UNSUPPORTED_IN_VIEW: _ClassVar[ErrorCode]
    TIPS_NO_CPI: _ClassVar[ErrorCode]
    FRN_NO_FIXING: _ClassVar[ErrorCode]
    LOT_INCOMPLETE: _ClassVar[ErrorCode]
    SECURITY_TERMS_INCOMPLETE: _ClassVar[ErrorCode]
    EXPIRED: _ClassVar[ErrorCode]
    MISSING_INPUT: _ClassVar[ErrorCode]
    PRICE_BELOW_EXERCISE_VALUE: _ClassVar[ErrorCode]
    NO_IMPLIED_VOLATILITY: _ClassVar[ErrorCode]
UNKNOWN_ERROR: ErrorCode
WARNING: ErrorCode
CALLABLE_WITHOUT_SCHEDULE: ErrorCode
NO_CALL_AFTER_SETTLEMENT: ErrorCode
STALE_PRICE: ErrorCode
NO_PRICE: ErrorCode
ZERO_COST: ErrorCode
UNSUPPORTED_IN_VIEW: ErrorCode
TIPS_NO_CPI: ErrorCode
FRN_NO_FIXING: ErrorCode
LOT_INCOMPLETE: ErrorCode
SECURITY_TERMS_INCOMPLETE: ErrorCode
EXPIRED: ErrorCode
MISSING_INPUT: ErrorCode
PRICE_BELOW_EXERCISE_VALUE: ErrorCode
NO_IMPLIED_VOLATILITY: ErrorCode

class ErrorProto(_message.Message):
    __slots__ = ("code", "detail", "violations")
    CODE_FIELD_NUMBER: _ClassVar[int]
    DETAIL_FIELD_NUMBER: _ClassVar[int]
    VIOLATIONS_FIELD_NUMBER: _ClassVar[int]
    code: ErrorCode
    detail: _message_pb2.Message
    violations: _containers.RepeatedCompositeFieldContainer[_field_violation_pb2.FieldViolationProto]
    def __init__(self, code: _Optional[_Union[ErrorCode, str]] = ..., detail: _Optional[_Union[_message_pb2.Message, _Mapping]] = ..., violations: _Optional[_Iterable[_Union[_field_violation_pb2.FieldViolationProto, _Mapping]]] = ...) -> None: ...

class WarningProto(_message.Message):
    __slots__ = ("code", "detail", "measure")
    CODE_FIELD_NUMBER: _ClassVar[int]
    DETAIL_FIELD_NUMBER: _ClassVar[int]
    MEASURE_FIELD_NUMBER: _ClassVar[int]
    code: ErrorCode
    detail: _message_pb2.Message
    measure: _measure_pb2.MeasureProto
    def __init__(self, code: _Optional[_Union[ErrorCode, str]] = ..., detail: _Optional[_Union[_message_pb2.Message, _Mapping]] = ..., measure: _Optional[_Union[_measure_pb2.MeasureProto, str]] = ...) -> None: ...
