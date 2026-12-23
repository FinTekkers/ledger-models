from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from fintekkers.models.util import local_timestamp_pb2 as _local_timestamp_pb2
from fintekkers.models.util import uuid_pb2 as _uuid_pb2
from fintekkers.models.security import security_pb2 as _security_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from fintekkers.models.position import position_pb2 as _position_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class IndexCompositionProto(_message.Message):
    __slots__ = ("object_type", "version", "uuid", "as_of", "is_link", "valid_from", "valid_to", "index_security", "effective_date", "constituents", "index_divisor", "excluded_holdings", "notes")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    UUID_FIELD_NUMBER: _ClassVar[int]
    AS_OF_FIELD_NUMBER: _ClassVar[int]
    IS_LINK_FIELD_NUMBER: _ClassVar[int]
    VALID_FROM_FIELD_NUMBER: _ClassVar[int]
    VALID_TO_FIELD_NUMBER: _ClassVar[int]
    INDEX_SECURITY_FIELD_NUMBER: _ClassVar[int]
    EFFECTIVE_DATE_FIELD_NUMBER: _ClassVar[int]
    CONSTITUENTS_FIELD_NUMBER: _ClassVar[int]
    INDEX_DIVISOR_FIELD_NUMBER: _ClassVar[int]
    EXCLUDED_HOLDINGS_FIELD_NUMBER: _ClassVar[int]
    NOTES_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    uuid: _uuid_pb2.UUIDProto
    as_of: _local_timestamp_pb2.LocalTimestampProto
    is_link: bool
    valid_from: _local_timestamp_pb2.LocalTimestampProto
    valid_to: _local_timestamp_pb2.LocalTimestampProto
    index_security: _security_pb2.SecurityProto
    effective_date: _local_date_pb2.LocalDateProto
    constituents: _containers.RepeatedCompositeFieldContainer[IndexConstituentProto]
    index_divisor: _decimal_value_pb2.DecimalValueProto
    excluded_holdings: _containers.RepeatedCompositeFieldContainer[IndexExcludedHoldingProto]
    notes: str
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., uuid: _Optional[_Union[_uuid_pb2.UUIDProto, _Mapping]] = ..., as_of: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., is_link: bool = ..., valid_from: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., valid_to: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., index_security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., effective_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., constituents: _Optional[_Iterable[_Union[IndexConstituentProto, _Mapping]]] = ..., index_divisor: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., excluded_holdings: _Optional[_Iterable[_Union[IndexExcludedHoldingProto, _Mapping]]] = ..., notes: _Optional[str] = ...) -> None: ...

class IndexConstituentProto(_message.Message):
    __slots__ = ("security", "weight", "shares_in_index", "shares_held")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    WEIGHT_FIELD_NUMBER: _ClassVar[int]
    SHARES_IN_INDEX_FIELD_NUMBER: _ClassVar[int]
    SHARES_HELD_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    weight: _decimal_value_pb2.DecimalValueProto
    shares_in_index: _decimal_value_pb2.DecimalValueProto
    shares_held: _decimal_value_pb2.DecimalValueProto
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., weight: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., shares_in_index: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., shares_held: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class IndexExcludedHoldingProto(_message.Message):
    __slots__ = ("reason", "description", "market_value")
    REASON_FIELD_NUMBER: _ClassVar[int]
    DESCRIPTION_FIELD_NUMBER: _ClassVar[int]
    MARKET_VALUE_FIELD_NUMBER: _ClassVar[int]
    reason: _position_pb2.LookthroughExclusionReasonProto
    description: str
    market_value: _decimal_value_pb2.DecimalValueProto
    def __init__(self, reason: _Optional[_Union[_position_pb2.LookthroughExclusionReasonProto, str]] = ..., description: _Optional[str] = ..., market_value: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...
