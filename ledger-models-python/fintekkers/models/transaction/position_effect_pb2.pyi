from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class PositionEffectProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    POSITION_EFFECT_UNSPECIFIED: _ClassVar[PositionEffectProto]
    OPEN: _ClassVar[PositionEffectProto]
    CLOSE: _ClassVar[PositionEffectProto]
POSITION_EFFECT_UNSPECIFIED: PositionEffectProto
OPEN: PositionEffectProto
CLOSE: PositionEffectProto
