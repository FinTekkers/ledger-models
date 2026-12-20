from fintekkers.models.price import price_series_pb2 as _price_series_pb2
from fintekkers.models.security.corporate_action import dividend_pb2 as _dividend_pb2
from fintekkers.models.security.corporate_action import split_pb2 as _split_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from fintekkers.models.util import local_timestamp_pb2 as _local_timestamp_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import uuid_pb2 as _uuid_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class PriceSeriesInputProto(_message.Message):
    __slots__ = ("object_type", "version", "security_id", "start_date", "end_date", "bases", "as_of", "closes", "dividends", "splits")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    SECURITY_ID_FIELD_NUMBER: _ClassVar[int]
    START_DATE_FIELD_NUMBER: _ClassVar[int]
    END_DATE_FIELD_NUMBER: _ClassVar[int]
    BASES_FIELD_NUMBER: _ClassVar[int]
    AS_OF_FIELD_NUMBER: _ClassVar[int]
    CLOSES_FIELD_NUMBER: _ClassVar[int]
    DIVIDENDS_FIELD_NUMBER: _ClassVar[int]
    SPLITS_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    security_id: _uuid_pb2.UUIDProto
    start_date: _local_date_pb2.LocalDateProto
    end_date: _local_date_pb2.LocalDateProto
    bases: _containers.RepeatedScalarFieldContainer[_price_series_pb2.PriceSeriesBasisProto]
    as_of: _local_timestamp_pb2.LocalTimestampProto
    closes: _containers.RepeatedCompositeFieldContainer[_price_series_pb2.PriceSeriesPointProto]
    dividends: _containers.RepeatedCompositeFieldContainer[_dividend_pb2.DividendProto]
    splits: _containers.RepeatedCompositeFieldContainer[_split_pb2.SplitProto]
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., security_id: _Optional[_Union[_uuid_pb2.UUIDProto, _Mapping]] = ..., start_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., end_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., bases: _Optional[_Iterable[_Union[_price_series_pb2.PriceSeriesBasisProto, str]]] = ..., as_of: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., closes: _Optional[_Iterable[_Union[_price_series_pb2.PriceSeriesPointProto, _Mapping]]] = ..., dividends: _Optional[_Iterable[_Union[_dividend_pb2.DividendProto, _Mapping]]] = ..., splits: _Optional[_Iterable[_Union[_split_pb2.SplitProto, _Mapping]]] = ...) -> None: ...
