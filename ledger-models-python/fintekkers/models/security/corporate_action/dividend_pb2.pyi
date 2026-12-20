from fintekkers.models.security import security_pb2 as _security_pb2
from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from fintekkers.models.util import local_timestamp_pb2 as _local_timestamp_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import uuid_pb2 as _uuid_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class DividendTypeProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_DIVIDEND_TYPE: _ClassVar[DividendTypeProto]
    REGULAR: _ClassVar[DividendTypeProto]
    SPECIAL: _ClassVar[DividendTypeProto]
UNKNOWN_DIVIDEND_TYPE: DividendTypeProto
REGULAR: DividendTypeProto
SPECIAL: DividendTypeProto

class DividendProto(_message.Message):
    __slots__ = ("object_type", "version", "uuid", "as_of", "security_id", "ex_date", "record_date", "pay_date", "amount", "settlement_currency", "dividend_type")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    UUID_FIELD_NUMBER: _ClassVar[int]
    AS_OF_FIELD_NUMBER: _ClassVar[int]
    SECURITY_ID_FIELD_NUMBER: _ClassVar[int]
    EX_DATE_FIELD_NUMBER: _ClassVar[int]
    RECORD_DATE_FIELD_NUMBER: _ClassVar[int]
    PAY_DATE_FIELD_NUMBER: _ClassVar[int]
    AMOUNT_FIELD_NUMBER: _ClassVar[int]
    SETTLEMENT_CURRENCY_FIELD_NUMBER: _ClassVar[int]
    DIVIDEND_TYPE_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    uuid: _uuid_pb2.UUIDProto
    as_of: _local_timestamp_pb2.LocalTimestampProto
    security_id: _uuid_pb2.UUIDProto
    ex_date: _local_date_pb2.LocalDateProto
    record_date: _local_date_pb2.LocalDateProto
    pay_date: _local_date_pb2.LocalDateProto
    amount: _decimal_value_pb2.DecimalValueProto
    settlement_currency: _security_pb2.SecurityProto
    dividend_type: DividendTypeProto
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., uuid: _Optional[_Union[_uuid_pb2.UUIDProto, _Mapping]] = ..., as_of: _Optional[_Union[_local_timestamp_pb2.LocalTimestampProto, _Mapping]] = ..., security_id: _Optional[_Union[_uuid_pb2.UUIDProto, _Mapping]] = ..., ex_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., record_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., pay_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., amount: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., settlement_currency: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., dividend_type: _Optional[_Union[DividendTypeProto, str]] = ...) -> None: ...
