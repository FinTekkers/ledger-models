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

class QueryCorporateActionsRequestProto(_message.Message):
    __slots__ = ("object_type", "version", "security_ids", "ex_date_from", "ex_date_to", "as_of", "limit", "page_token")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    SECURITY_IDS_FIELD_NUMBER: _ClassVar[int]
    EX_DATE_FROM_FIELD_NUMBER: _ClassVar[int]
    EX_DATE_TO_FIELD_NUMBER: _ClassVar[int]
    AS_OF_FIELD_NUMBER: _ClassVar[int]
    LIMIT_FIELD_NUMBER: _ClassVar[int]
    PAGE_TOKEN_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    security_ids: _containers.RepeatedCompositeFieldContainer[_uuid_pb2.UUIDProto]
    ex_date_from: _local_date_pb2.LocalDateProto
    ex_date_to: _local_date_pb2.LocalDateProto
    as_of: _local_timestamp_pb2.LocalTimestampProto
    limit: int
    page_token: str
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., security_ids: _Optional[_Iterable[_Union[_uuid_pb2.UUIDProto, _Mapping]]] = ..., ex_date_from: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., ex_date_to: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., as_of: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., limit: _Optional[int] = ..., page_token: _Optional[str] = ...) -> None: ...
