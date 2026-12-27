from fintekkers.models.position.position_status_pb2 import *
from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.tenor_pb2 import TenorProto
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.models.util.decimal_value_pb2 import DecimalValueProto
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal
from fintekkers.wrappers.models.util.local_timestamp import from_instant
from fintekkers.wrappers.models.security.security_identifier import Identifier
from fintekkers.wrappers.models.security.tenor import Tenor

from fintekkers.wrappers.models.transaction import TransactionType
from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid
from fintekkers.wrappers.models.errors import ModelValidationError, violation

from google.protobuf.timestamp_pb2 import Timestamp
from datetime import date, datetime
from decimal import Decimal
from typing import Optional
import time
from pytz import timezone

from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto
from uuid import UUID, uuid4

from google._upb._message import EnumValueDescriptor
from google.protobuf.wrappers_pb2 import StringValue
from google.protobuf.any_pb2 import Any
class ProtoEnum:
    def __init__(self, enum_descriptor: EnumValueDescriptor, enum_value: int):
        self.enum_value: int = enum_value
        self.enum_descriptor = enum_descriptor
        # Will be the proto
        self.enum = ProtoEnum.get_field_descriptor(enum_descriptor)

    @staticmethod
    def from_enum_name(enum_name: str, enum_value: int):
        return ProtoEnum(
            ProtoEnum.get_field_descriptor_from_name(enum_name), enum_value
        )

    @staticmethod
    def get_field_descriptor(enum_descriptor: str):
        return ProtoEnum.get_field_descriptor_from_name(enum_descriptor.name)

    @staticmethod
    def get_field_descriptor_from_name(enum_name: str):
        if enum_name == "TRANSACTION_TYPE":
            return TransactionTypeProto
        if enum_name == "POSITION_STATUS":
            return PositionStatusProto

        raise ValueError(f"Enum has not been mapped: {enum_name}")

    def get_enum_name(self) -> str:
        """
        The string name of the enum
        """
        return self.enum_descriptor.name

    def get_enum_value(self) -> int:
        """
        Returns the numer of the enum value. Eg. zero generally means unknown,
        and 1 would be the first value in that enum."""
        return self.enum_value

    def get_enum_value_name(self) -> str:
        """
        Returns the string name of the enum, e.g. if the value is zero then
        this will generally be "UNKNOWN".
        """
        return self.enum.DESCRIPTOR.values_by_number[self.enum_value].name

    def __str__(self) -> str:
        return self.get_enum_value_name()


def pack_any(message) -> Any:
    """Wraps a proto message in a ``google.protobuf.Any`` (for
    ``FieldMapEntry.field_value_packed``)."""
    packed = Any()
    packed.Pack(message)
    return packed


class ProtoSerializationUtil:
    @staticmethod
    def serialize(obj):
        if isinstance(obj, UUID):
            return UUIDProto(raw_uuid=obj.bytes)
        if isinstance(obj, Tenor):
            obj:Tenor
            return obj.as_proto()
        if type(obj) is date:
            return LocalDateProto(year=obj.year, month=obj.month, day=obj.day)
        if isinstance(obj, datetime):
            if obj.tzinfo is not None and obj.utcoffset() is not None:
                # Aware (LM-712): its own moment and zone, whatever the host
                # zone. A tzinfo with no IANA name raises ModelValidationError.
                return from_instant(obj)
            # Naive: the host clock labelled America/New_York. nanos is
            # microsecond * 1000 (LM-713; it used to divide by 1000).
            seconds_in_float: float = time.mktime(obj.timetuple())
            timestamp = Timestamp(
                seconds=int(seconds_in_float), nanos=obj.microsecond * 1000
            )
            return LocalTimestampProto(timestamp=timestamp, time_zone="America/New_York")
        if isinstance(obj, Identifier) or isinstance(obj, TransactionType):
            return obj.proto
        if isinstance(obj, (Decimal, int, float)):
            # Both decimal forms (LM-305). bool and float raise TypeError:
            # a float cannot hold an exact decimal.
            return encode_decimal(obj)

        if isinstance(obj, str):
            return StringValue(value=obj)

        raise ValueError(
            f"Could not serialize object of type {obj.__class__.__name__}. Value: {obj}"
        )

    @staticmethod
    def deserialize_required_timestamp(proto: Optional[LocalTimestampProto], field_path: str) -> datetime:
        """Deserializes a required timestamp. Never substitutes a default
        (second-brain#276). Pass None when the parent has no such field set.

        Raises ModelValidationError naming `field_path` when unset, or
        `field_path + ".time_zone"` when the time zone is blank."""
        if proto is None:
            raise ModelValidationError([violation(
                field_path, None, f"{field_path} is required but unset")])
        return ProtoSerializationUtil._deserialize_timestamp(proto, field_path)

    @staticmethod
    def deserialize_required_uuid(proto: Optional[UUIDProto], field_path: str) -> FintekkersUuid:
        """Deserializes a required UUID. Raises ModelValidationError naming
        `field_path` when unset or empty, and naming `raw_uuid` when it is not
        16 bytes (LM-334)."""
        uuid = None if proto is None else ProtoSerializationUtil.deserialize(proto)
        if uuid is None:
            raise ModelValidationError([violation(
                field_path, None, f"{field_path} is required but unset")])
        return uuid

    @staticmethod
    def _deserialize_timestamp(proto: LocalTimestampProto, field_path: str) -> datetime:
        if not proto.time_zone.strip():
            field = f"{field_path}.time_zone"
            raise ModelValidationError([violation(
                field, None,
                f"{field} is required but was empty (LocalTimestampProto.time_zone is required). "
                "See second-brain#276.")])
        return datetime.fromtimestamp(proto.timestamp.seconds, timezone(proto.time_zone))

    @staticmethod
    def deserialize(obj):
        if isinstance(obj, Any):
            #unpack a string value
            return StringValue.FromString(obj.value).value
        if isinstance(obj, UUIDProto):
            # Empty is unset (LM-334). Any other length but 16 raises
            # ModelValidationError naming raw_uuid.
            if not obj.raw_uuid:
                return None
            return FintekkersUuid.from_bytes(raw_uuid=obj.raw_uuid)
        if isinstance(obj, LocalDateProto):
            return date(year=obj.year, month=obj.month, day=obj.day)
        if isinstance(obj, LocalTimestampProto):
            return ProtoSerializationUtil._deserialize_timestamp(obj, "local_timestamp")
        if isinstance(obj, TenorProto):
            return Tenor(obj.tenor_type, obj.term_value)
        if isinstance(obj, IdentifierProto):
            return Identifier(obj)
        if isinstance(obj, DecimalValueProto):
            return decode_decimal(obj)
        if (
            hasattr(obj, "enum_name")
            and getattr(obj, "enum_name") == "TRANSACTION_TYPE"
        ):
            return TransactionType(obj.enum_value)

        raise ValueError(
            f"Could not deserialize object of type {obj.__class__.__name__}. Value: {obj}"
        )

