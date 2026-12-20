"""Dividend and Split wrappers (LM-591): plain records for DividendProto and
SplitProto, with getters and serialization only.

No maths here: a split restates lot quantity and per-share cost in the
ledger, and price series come only from Valuation.RunPriceSeries, served by
Security.GetPriceSeries. See docs/adr/dividend.md and docs/adr/split.md.

Absent means unknown, never 0 or a default date: an unset optional field reads
as None. An unset required field raises ModelValidationError naming it.

as_of is the knowledge time. It is kept as the LocalTimestampProto, because a
datetime holds microseconds only and as_of keeps nanoseconds.
"""

from datetime import date
from decimal import Decimal
from typing import Optional
from uuid import UUID

from fintekkers.models.security.corporate_action.dividend_pb2 import DividendProto, DividendTypeProto
from fintekkers.models.security.corporate_action.split_pb2 import SplitProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.util.object_types import stamp_own

__all__ = ["Dividend", "Split"]


def _date_proto(value: date):
    return ProtoSerializationUtil.serialize(value)


def _object_id(proto) -> Optional[UUID]:
    raw = proto.uuid.raw_uuid if proto.HasField("uuid") else b""
    return UUID(bytes=raw) if len(raw) == 16 else None


def _unset(proto, field: str) -> ModelValidationError:
    return ModelValidationError([violation(field, _object_id(proto), f"{field} is required but unset")])


def _uuid(proto, field: str, required: bool) -> Optional[UUID]:
    value = ProtoSerializationUtil.deserialize(getattr(proto, field)) if proto.HasField(field) else None
    if value is None:
        if required:
            raise _unset(proto, field)
        return None
    return value.as_uuid()


def _date(proto, field: str, required: bool) -> Optional[date]:
    """An unset or all-zero date is unset, as Java's isUnsetLocalDate."""
    value = getattr(proto, field)
    if not proto.HasField(field) or (value.year, value.month, value.day) == (0, 0, 0):
        if required:
            raise _unset(proto, field)
        return None
    try:
        return date(value.year, value.month, value.day)
    except ValueError as e:
        raise ModelValidationError([violation(
            field, _object_id(proto), f"invalid date {value.year}-{value.month}-{value.day}: {e}")]) from e


def _decimal(proto, field: str, required: bool) -> Optional[Decimal]:
    if not proto.HasField(field) or len(getattr(proto, field).unscaled_value) == 0:
        if required:
            raise _unset(proto, field)
        return None
    return decode_decimal(getattr(proto, field))


def _as_of(proto) -> Optional[LocalTimestampProto]:
    return proto.as_of if proto.HasField("as_of") else None


class Dividend:
    """One cash dividend. `amount` is gross per pre-split share as of
    ex_date, in settlement_currency."""

    def __init__(self, proto: DividendProto):
        self.proto = proto

    @staticmethod
    def create(security_id: UUID, ex_date: date, amount: Decimal, settlement_currency: SecurityProto,
               dividend_type: DividendTypeProto, as_of: Optional[LocalTimestampProto] = None,
               pay_date: Optional[date] = None, record_date: Optional[date] = None,
               uuid: Optional[UUID] = None) -> "Dividend":
        """Builds a stamped DividendProto. None leaves a field unset."""
        proto = DividendProto(
            security_id=ProtoSerializationUtil.serialize(security_id),
            ex_date=_date_proto(ex_date),
            amount=encode_decimal(amount),
            dividend_type=dividend_type,
        )
        proto.settlement_currency.CopyFrom(settlement_currency)
        if as_of is not None:
            proto.as_of.CopyFrom(as_of)
        if pay_date is not None:
            proto.pay_date.CopyFrom(_date_proto(pay_date))
        if record_date is not None:
            proto.record_date.CopyFrom(_date_proto(record_date))
        if uuid is not None:
            proto.uuid.CopyFrom(ProtoSerializationUtil.serialize(uuid))
        return Dividend(stamp_own(proto))

    def to_proto(self) -> DividendProto:
        """A copy of the proto, stamped with its own object_type and version."""
        copy = DividendProto()
        copy.CopyFrom(self.proto)
        return stamp_own(copy)

    def get_uuid(self) -> Optional[UUID]:
        return _uuid(self.proto, "uuid", required=False)

    def get_as_of(self) -> Optional[LocalTimestampProto]:
        """Knowledge time; None when unset (the request's as_of applies)."""
        return _as_of(self.proto)

    def get_security_id(self) -> UUID:
        return _uuid(self.proto, "security_id", required=True)

    def get_ex_date(self) -> date:
        return _date(self.proto, "ex_date", required=True)

    def get_record_date(self) -> Optional[date]:
        return _date(self.proto, "record_date", required=False)

    def get_pay_date(self) -> Optional[date]:
        """None when unknown: never a default date."""
        return _date(self.proto, "pay_date", required=False)

    def get_amount(self) -> Decimal:
        return _decimal(self.proto, "amount", required=True)

    def get_settlement_currency(self) -> SecurityProto:
        if not self.proto.HasField("settlement_currency"):
            raise _unset(self.proto, "settlement_currency")
        return self.proto.settlement_currency

    def get_dividend_type(self) -> DividendTypeProto:
        return self.proto.dividend_type


class Split:
    """One split: from_quantity old shares become to_quantity new shares."""

    def __init__(self, proto: SplitProto):
        self.proto = proto

    @staticmethod
    def create(security_id: UUID, ex_date: date, from_quantity: Decimal, to_quantity: Decimal,
               as_of: Optional[LocalTimestampProto] = None, cash_in_lieu: Optional[Decimal] = None,
               uuid: Optional[UUID] = None) -> "Split":
        """Builds a stamped SplitProto. None leaves a field unset."""
        proto = SplitProto(
            security_id=ProtoSerializationUtil.serialize(security_id),
            ex_date=_date_proto(ex_date),
            from_quantity=encode_decimal(from_quantity),
            to_quantity=encode_decimal(to_quantity),
        )
        if as_of is not None:
            proto.as_of.CopyFrom(as_of)
        if cash_in_lieu is not None:
            proto.cash_in_lieu.CopyFrom(encode_decimal(cash_in_lieu))
        if uuid is not None:
            proto.uuid.CopyFrom(ProtoSerializationUtil.serialize(uuid))
        return Split(stamp_own(proto))

    def to_proto(self) -> SplitProto:
        """A copy of the proto, stamped with its own object_type and version."""
        copy = SplitProto()
        copy.CopyFrom(self.proto)
        return stamp_own(copy)

    def get_uuid(self) -> Optional[UUID]:
        return _uuid(self.proto, "uuid", required=False)

    def get_as_of(self) -> Optional[LocalTimestampProto]:
        """Knowledge time; None when unset (the request's as_of applies)."""
        return _as_of(self.proto)

    def get_security_id(self) -> UUID:
        return _uuid(self.proto, "security_id", required=True)

    def get_ex_date(self) -> date:
        return _date(self.proto, "ex_date", required=True)

    def get_from_quantity(self) -> Decimal:
        return _decimal(self.proto, "from_quantity", required=True)

    def get_to_quantity(self) -> Decimal:
        return _decimal(self.proto, "to_quantity", required=True)

    def get_cash_in_lieu(self) -> Optional[Decimal]:
        """None when no cash in lieu was paid: never 0."""
        return _decimal(self.proto, "cash_in_lieu", required=False)
