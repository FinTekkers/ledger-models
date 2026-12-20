from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from typing import ClassVar as _ClassVar

DESCRIPTOR: _descriptor.FileDescriptor

class MbsProgramProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_MBS_PROGRAM: _ClassVar[MbsProgramProto]
    UMBS: _ClassVar[MbsProgramProto]
    FNMA: _ClassVar[MbsProgramProto]
    FHLMC_GOLD: _ClassVar[MbsProgramProto]
    GNMA_I: _ClassVar[MbsProgramProto]
    GNMA_II: _ClassVar[MbsProgramProto]
UNKNOWN_MBS_PROGRAM: MbsProgramProto
UMBS: MbsProgramProto
FNMA: MbsProgramProto
FHLMC_GOLD: MbsProgramProto
GNMA_I: MbsProgramProto
GNMA_II: MbsProgramProto
