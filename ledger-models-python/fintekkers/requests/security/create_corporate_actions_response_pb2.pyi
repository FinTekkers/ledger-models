from fintekkers.models.security.corporate_action import dividend_pb2 as _dividend_pb2
from fintekkers.models.security.corporate_action import split_pb2 as _split_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from fintekkers.requests.security import create_corporate_actions_request_pb2 as _create_corporate_actions_request_pb2
from fintekkers.requests.util.errors import summary_pb2 as _summary_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class CreateCorporateActionsResponseProto(_message.Message):
    __slots__ = ("object_type", "version", "corporate_actions_request", "dividends", "splits", "errors_or_warnings")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    CORPORATE_ACTIONS_REQUEST_FIELD_NUMBER: _ClassVar[int]
    DIVIDENDS_FIELD_NUMBER: _ClassVar[int]
    SPLITS_FIELD_NUMBER: _ClassVar[int]
    ERRORS_OR_WARNINGS_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    corporate_actions_request: _create_corporate_actions_request_pb2.CreateCorporateActionsRequestProto
    dividends: _containers.RepeatedCompositeFieldContainer[_dividend_pb2.DividendProto]
    splits: _containers.RepeatedCompositeFieldContainer[_split_pb2.SplitProto]
    errors_or_warnings: _summary_pb2.SummaryProto
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., corporate_actions_request: _Optional[_Union[_create_corporate_actions_request_pb2.CreateCorporateActionsRequestProto, _Mapping]] = ..., dividends: _Optional[_Iterable[_Union[_dividend_pb2.DividendProto, _Mapping]]] = ..., splits: _Optional[_Iterable[_Union[_split_pb2.SplitProto, _Mapping]]] = ..., errors_or_warnings: _Optional[_Union[_summary_pb2.SummaryProto, _Mapping]] = ...) -> None: ...
