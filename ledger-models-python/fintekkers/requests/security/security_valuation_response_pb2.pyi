from fintekkers.models.price import price_pb2 as _price_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from fintekkers.requests.valuation import valuation_response_pb2 as _valuation_response_pb2
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class SecurityValuationResponseProto(_message.Message):
    __slots__ = ("object_type", "version", "valuation", "security_price", "underlier_price")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    VALUATION_FIELD_NUMBER: _ClassVar[int]
    SECURITY_PRICE_FIELD_NUMBER: _ClassVar[int]
    UNDERLIER_PRICE_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    valuation: _valuation_response_pb2.ValuationResponseProto
    security_price: _price_pb2.PriceProto
    underlier_price: _price_pb2.PriceProto
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., valuation: _Optional[_Union[_valuation_response_pb2.ValuationResponseProto, _Mapping]] = ..., security_price: _Optional[_Union[_price_pb2.PriceProto, _Mapping]] = ..., underlier_price: _Optional[_Union[_price_pb2.PriceProto, _Mapping]] = ...) -> None: ...
