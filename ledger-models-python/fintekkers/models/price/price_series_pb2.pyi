from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class PriceSeriesBasisProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_PRICE_SERIES_BASIS: _ClassVar[PriceSeriesBasisProto]
    RAW: _ClassVar[PriceSeriesBasisProto]
    PRICE_RETURN: _ClassVar[PriceSeriesBasisProto]
    TOTAL_RETURN: _ClassVar[PriceSeriesBasisProto]
UNKNOWN_PRICE_SERIES_BASIS: PriceSeriesBasisProto
RAW: PriceSeriesBasisProto
PRICE_RETURN: PriceSeriesBasisProto
TOTAL_RETURN: PriceSeriesBasisProto

class PriceSeriesProto(_message.Message):
    __slots__ = ("basis", "points")
    BASIS_FIELD_NUMBER: _ClassVar[int]
    POINTS_FIELD_NUMBER: _ClassVar[int]
    basis: PriceSeriesBasisProto
    points: _containers.RepeatedCompositeFieldContainer[PriceSeriesPointProto]
    def __init__(self, basis: _Optional[_Union[PriceSeriesBasisProto, str]] = ..., points: _Optional[_Iterable[_Union[PriceSeriesPointProto, _Mapping]]] = ...) -> None: ...

class PriceSeriesPointProto(_message.Message):
    __slots__ = ("date", "value")
    DATE_FIELD_NUMBER: _ClassVar[int]
    VALUE_FIELD_NUMBER: _ClassVar[int]
    date: _local_date_pb2.LocalDateProto
    value: _decimal_value_pb2.DecimalValueProto
    def __init__(self, date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., value: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...
