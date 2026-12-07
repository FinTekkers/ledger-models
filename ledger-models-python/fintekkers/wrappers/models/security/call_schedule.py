"""One call provision of a bond (LM-550): a frozen value over
CallScheduleEntryProto. Read and write a bond's schedule with
Security.get_call_schedule() / set_call_schedule().

Store and return only: no sorting, validation or pricing. The street
convention for pricing a call is in the proto comments
(bond/call_schedule.proto)."""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Optional

from fintekkers.models.security.bond.call_schedule_pb2 import CallScheduleEntryProto, CallTypeProto
from fintekkers.wrappers.models.util.decimal import is_decimal_set
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil


@dataclass(frozen=True)
class CallScheduleEntry:
    """None means the proto field is unset. An unset make_whole_spread_bps
    stays None, never 0. `type` is a CallTypeProto value; it mirrors the
    proto field name."""

    start_date: Optional[date]
    # Clean call price per 100 face.
    price: Optional[Decimal]
    type: int = CallTypeProto.UNKNOWN_CALL_TYPE
    # MAKE_WHOLE only: spread over the reference Treasury, in basis points.
    make_whole_spread_bps: Optional[Decimal] = None

    def to_proto(self) -> CallScheduleEntryProto:
        proto = CallScheduleEntryProto(type=self.type)
        if self.start_date is not None:
            proto.start_date.CopyFrom(ProtoSerializationUtil.serialize(self.start_date))
        if self.price is not None:
            proto.price.CopyFrom(ProtoSerializationUtil.serialize(self.price))
        if self.make_whole_spread_bps is not None:
            proto.make_whole_spread_bps.CopyFrom(ProtoSerializationUtil.serialize(self.make_whole_spread_bps))
        return proto

    @staticmethod
    def from_proto(proto: CallScheduleEntryProto) -> "CallScheduleEntry":
        """Unset fields read back as None."""
        return CallScheduleEntry(
            start_date=ProtoSerializationUtil.deserialize(proto.start_date) if proto.HasField("start_date") else None,
            price=_optional_decimal(proto, "price"),
            type=proto.type,
            make_whole_spread_bps=_optional_decimal(proto, "make_whole_spread_bps"),
        )


def _optional_decimal(proto: CallScheduleEntryProto, field: str) -> Optional[Decimal]:
    if not proto.HasField(field) or not is_decimal_set(getattr(proto, field)):
        return None
    return ProtoSerializationUtil.deserialize(getattr(proto, field))
