from fintekkers.models.security.corporate_action import dividend_pb2 as _dividend_pb2
from fintekkers.models.security.corporate_action import split_pb2 as _split_pb2
from fintekkers.models.util import local_timestamp_pb2 as _local_timestamp_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from fintekkers.requests.util import operation_pb2 as _operation_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class CreateCorporateActionsRequestProto(_message.Message):
    __slots__ = ("object_type", "version", "operation_type", "dividends", "splits", "as_of")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    OPERATION_TYPE_FIELD_NUMBER: _ClassVar[int]
    DIVIDENDS_FIELD_NUMBER: _ClassVar[int]
    SPLITS_FIELD_NUMBER: _ClassVar[int]
    AS_OF_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    operation_type: _operation_pb2.RequestOperationTypeProto
    dividends: _containers.RepeatedCompositeFieldContainer[_dividend_pb2.DividendProto]
    splits: _containers.RepeatedCompositeFieldContainer[_split_pb2.SplitProto]
    as_of: _local_timestamp_pb2.LocalTimestampProto
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., operation_type: _Optional[_Union[_operation_pb2.RequestOperationTypeProto, str]] = ..., dividends: _Optional[_Iterable[_Union[_dividend_pb2.DividendProto, _Mapping]]] = ..., splits: _Optional[_Iterable[_Union[_split_pb2.SplitProto, _Mapping]]] = ..., as_of: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ...) -> None: ...
