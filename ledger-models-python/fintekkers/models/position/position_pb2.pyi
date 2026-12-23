from fintekkers.models.position import position_util_pb2 as _position_util_pb2
from fintekkers.models.security import security_pb2 as _security_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from fintekkers.requests.util.errors import error_pb2 as _error_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class PositionViewProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_POSITION_VIEW: _ClassVar[PositionViewProto]
    DEFAULT_VIEW: _ClassVar[PositionViewProto]
    STRATEGY_VIEW: _ClassVar[PositionViewProto]

class PositionTypeProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_POSITION_TYPE: _ClassVar[PositionTypeProto]
    TRANSACTION: _ClassVar[PositionTypeProto]
    TAX_LOT: _ClassVar[PositionTypeProto]

class LookthroughExclusionReasonProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_EXCLUSION_REASON: _ClassVar[LookthroughExclusionReasonProto]
    UNRESOLVED_HOLDING: _ClassVar[LookthroughExclusionReasonProto]
    UNSUPPORTED_INSTRUMENT: _ClassVar[LookthroughExclusionReasonProto]

class LookthroughLineKindProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_LINE_KIND: _ClassVar[LookthroughLineKindProto]
    DIRECT: _ClassVar[LookthroughLineKindProto]
    DERIVED: _ClassVar[LookthroughLineKindProto]
    CASH_AND_OTHER: _ClassVar[LookthroughLineKindProto]
    PREMIUM_DISCOUNT: _ClassVar[LookthroughLineKindProto]
    EXCLUDED: _ClassVar[LookthroughLineKindProto]
UNKNOWN_POSITION_VIEW: PositionViewProto
DEFAULT_VIEW: PositionViewProto
STRATEGY_VIEW: PositionViewProto
UNKNOWN_POSITION_TYPE: PositionTypeProto
TRANSACTION: PositionTypeProto
TAX_LOT: PositionTypeProto
UNKNOWN_EXCLUSION_REASON: LookthroughExclusionReasonProto
UNRESOLVED_HOLDING: LookthroughExclusionReasonProto
UNSUPPORTED_INSTRUMENT: LookthroughExclusionReasonProto
UNKNOWN_LINE_KIND: LookthroughLineKindProto
DIRECT: LookthroughLineKindProto
DERIVED: LookthroughLineKindProto
CASH_AND_OTHER: LookthroughLineKindProto
PREMIUM_DISCOUNT: LookthroughLineKindProto
EXCLUDED: LookthroughLineKindProto

class PositionProto(_message.Message):
    __slots__ = ("object_type", "version", "position_view", "position_type", "measures", "fields", "reporting_currency", "lookthrough", "warnings")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    POSITION_VIEW_FIELD_NUMBER: _ClassVar[int]
    POSITION_TYPE_FIELD_NUMBER: _ClassVar[int]
    MEASURES_FIELD_NUMBER: _ClassVar[int]
    FIELDS_FIELD_NUMBER: _ClassVar[int]
    REPORTING_CURRENCY_FIELD_NUMBER: _ClassVar[int]
    LOOKTHROUGH_FIELD_NUMBER: _ClassVar[int]
    WARNINGS_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    position_view: PositionViewProto
    position_type: PositionTypeProto
    measures: _containers.RepeatedCompositeFieldContainer[_position_util_pb2.MeasureMapEntry]
    fields: _containers.RepeatedCompositeFieldContainer[_position_util_pb2.FieldMapEntry]
    reporting_currency: _security_pb2.SecurityProto
    lookthrough: PositionLookthroughProto
    warnings: _containers.RepeatedCompositeFieldContainer[_error_pb2.WarningProto]
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., position_view: _Optional[_Union[PositionViewProto, str]] = ..., position_type: _Optional[_Union[PositionTypeProto, str]] = ..., measures: _Optional[_Iterable[_Union[_position_util_pb2.MeasureMapEntry, _Mapping]]] = ..., fields: _Optional[_Iterable[_Union[_position_util_pb2.FieldMapEntry, _Mapping]]] = ..., reporting_currency: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., lookthrough: _Optional[_Union[PositionLookthroughProto, _Mapping]] = ..., warnings: _Optional[_Iterable[_Union[_error_pb2.WarningProto, _Mapping]]] = ...) -> None: ...

class PositionLookthroughProto(_message.Message):
    __slots__ = ("via_security", "line_kind", "excluded_reason")
    VIA_SECURITY_FIELD_NUMBER: _ClassVar[int]
    LINE_KIND_FIELD_NUMBER: _ClassVar[int]
    EXCLUDED_REASON_FIELD_NUMBER: _ClassVar[int]
    via_security: _security_pb2.SecurityProto
    line_kind: LookthroughLineKindProto
    excluded_reason: LookthroughExclusionReasonProto
    def __init__(self, via_security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., line_kind: _Optional[_Union[LookthroughLineKindProto, str]] = ..., excluded_reason: _Optional[_Union[LookthroughExclusionReasonProto, str]] = ...) -> None: ...
