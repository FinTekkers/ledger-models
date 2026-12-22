from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid
from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.transaction.settlement_status_pb2 import SettlementStatusProto
from fintekkers.models.transaction.transaction_pb2 import TransactionProto
from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto

from fintekkers.models.portfolio.portfolio_pb2 import PortfolioProto
from fintekkers.models.position.position_status_pb2 import PositionStatusProto

from fintekkers.models.price.price_pb2 import PriceProto
from fintekkers.models.security.security_pb2 import SecurityProto

from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.wrappers.util.object_types import stamp
from fintekkers.wrappers.models.util.decimal import encode_decimal
from fintekkers.wrappers.models.security.default_price_types import resolve_trade_price_type
from fintekkers.wrappers.models.errors import ModelValidationError, violation
from fintekkers.wrappers.models.transaction_rules import SETTLEMENT_STATUS, _id_of, _is_cash

from fintekkers.wrappers.util import link_cache as _link_cache

_transaction_fetcher = None

# LM-646: the settlement status setter refuses a link transaction, the same in Python, JS and Rust.
SETTLEMENT_STATUS_ON_LINK = "settlement_status cannot be set on a link transaction"


def set_transaction_fetcher(fetcher) -> None:
    """Register the resolver used when a link-mode Transaction needs to
    hydrate and the LinkCache misses. Signature:
    (uuid: UUID, as_of: Optional[datetime]) -> TransactionProto."""
    global _transaction_fetcher
    _transaction_fetcher = fetcher


def _default_transaction_fetcher(uuid_obj: UUID, as_of_dt: Optional[datetime]):
    """Default fetcher — delegates to `TransactionService.get_transaction_by_uuid`.
    No duplicated request-construction or stub-management; the service
    wrapper owns that. Auto-registered at module load. Override with
    `set_transaction_fetcher(...)` for tests (canned protos) or alternate
    endpoints."""
    # Lazy import to avoid a cycle at module load.
    from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
    from fintekkers.wrappers.services.transaction import TransactionService

    as_of_proto = (
        ProtoSerializationUtil.serialize(as_of_dt) if as_of_dt is not None else None
    )
    txn = TransactionService().get_transaction_by_uuid(uuid_obj, as_of=as_of_proto)
    return txn.proto if txn is not None else None


_transaction_fetcher = _default_transaction_fetcher


def _fill_price_defaults(proto: TransactionProto) -> TransactionProto:
    """Nested Price defaults, filled once at construction (parity with Java
    Transaction(TransactionProto) and the JS Transaction constructor): a
    non-link price with no UUID (unset or empty raw_uuid) gets a new UUID; a
    non-link price with no as_of gets the transaction's as_of, the same rule
    create_from uses. Set values are never overwritten; link prices pass
    through as sent. The nested security has its own fill:
    _fill_security_defaults. Returns a copy when filling, so the caller's
    message is not mutated, and the same object when nothing is missing."""
    if not proto.HasField("price") or proto.price.is_link:
        return proto
    missing_uuid = len(proto.price.uuid.raw_uuid) == 0
    missing_as_of = not proto.price.HasField("as_of") and proto.HasField("as_of")
    if not missing_uuid and not missing_as_of:
        return proto

    filled = TransactionProto()
    filled.CopyFrom(proto)
    if missing_uuid:
        filled.price.uuid.raw_uuid = FintekkersUuid.new_uuid().as_bytes()
    if missing_as_of:
        filled.price.as_of.CopyFrom(filled.as_of)
    return filled


def _fill_security_defaults(proto: TransactionProto) -> TransactionProto:
    """Nested Security defaults, filled once at construction (LM-276, parity
    with Java Transaction(TransactionProto), JS and Rust): a non-link security
    with no UUID (unset or empty raw_uuid) gets a new UUID, and so does its
    non-link settlement_currency. Without this, each Security wrapper over the
    proto has no stable ID. Set UUIDs are never overwritten; a link security
    (and anything inside it) and a link currency pass through as sent. Applies
    to the wrapped proto only, not to a proto hydrated later. Returns a copy
    when filling, so the caller's message is not mutated, and the same object
    when nothing is missing."""
    if not proto.HasField("security") or proto.security.is_link:
        return proto
    missing_security = len(proto.security.uuid.raw_uuid) == 0
    currency = proto.security.settlement_currency
    missing_currency = (
        proto.security.HasField("settlement_currency")
        and not currency.is_link
        and len(currency.uuid.raw_uuid) == 0
    )
    if not missing_security and not missing_currency:
        return proto

    filled = TransactionProto()
    filled.CopyFrom(proto)
    if missing_security:
        filled.security.uuid.raw_uuid = FintekkersUuid.new_uuid().as_bytes()
    if missing_currency:
        filled.security.settlement_currency.uuid.raw_uuid = FintekkersUuid.new_uuid().as_bytes()
    return filled


class Transaction():
    @staticmethod
    def create_from(
        security:SecurityProto=None, portfolio:PortfolioProto=None, \
        trade_date:date=date.today(), settlement_date:date=date.today(), \
        position_status:PositionStatusProto=PositionStatusProto.INTENDED, \
        transaction_type:TransactionTypeProto=TransactionTypeProto.BUY, \
        price:Decimal=Decimal("-100.00"), quantity:Decimal=Decimal(100),
        as_of:datetime=datetime.now(), price_type:Optional[int]=None):
        """Builds a new transaction and its trade price. The trade price's
        price_type is `price_type` when given (a PriceTypeProto value, passed
        through unchanged), else the default for the security's product_type
        in hierarchy.json default_price_types (LM-461). With neither it raises
        NoDefaultPriceTypeError naming the product, before anything is built.
        The price number goes through as given."""
        resolved_price_type = resolve_trade_price_type(security, price_type)

        # Inline import: serialization.py imports TransactionType from this module, so top-level import would be circular
        from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
        as_of_proto = ProtoSerializationUtil.serialize(as_of)

        return Transaction(proto=stamp(TransactionProto(
            as_of=as_of_proto,
            is_cancelled=False,
            is_link=False,
            portfolio=portfolio,
            security=security,
            position_status=position_status,
            price=stamp(PriceProto(
                uuid=UUIDProto(raw_uuid=FintekkersUuid.new_uuid().as_bytes()),
                as_of=as_of_proto,
                price=encode_decimal(price),
                security=security,
                price_type=resolved_price_type
            ), ObjectTypeProto.OBJECT_TYPE_PRICE),
            transaction_type=transaction_type,
            quantity=encode_decimal(quantity),
            trade_date=LocalDateProto(year=trade_date.year, month=trade_date.month, day=trade_date.day),
            settlement_date=LocalDateProto(year=settlement_date.year, month=settlement_date.month, day=settlement_date.day),
            uuid=UUIDProto(raw_uuid=FintekkersUuid.new_uuid().as_bytes()),
            trade_name="No trade name",
            strategy_allocation=None
        ), ObjectTypeProto.OBJECT_TYPE_TRANSACTION))

    def __init__(self, proto:TransactionProto):
        # A non-link transaction must carry as_of (ModelValidationError naming
        # transaction.as_of); a link stub may omit it. Never defaulted.
        if not proto.is_link:
            Transaction._as_of_of(proto)
        self.proto:TransactionProto = _fill_security_defaults(_fill_price_defaults(proto))
        # A link keeps refusing writes after it hydrates: self.proto is then the LinkCache's shared copy.
        self._from_link: bool = proto.is_link

    @staticmethod
    def _as_of_of(proto: TransactionProto) -> datetime:
        # Inline import: serialization.py imports TransactionType from this module, so top-level import would be circular
        from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
        return ProtoSerializationUtil.deserialize_required_timestamp(
            proto.as_of if proto.HasField("as_of") else None, "transaction.as_of")

    def get_as_of(self) -> datetime:
        return Transaction._as_of_of(self.proto)

    def get_settlement_status(self) -> SettlementStatusProto:
        """LM-646: the settlement status; UNSPECIFIED when it is unset. An
        unrecognised wire number is returned as that number."""
        self._ensure_hydrated()
        return self.proto.settlement_status

    def set_settlement_status(self, status: SettlementStatusProto) -> None:
        """LM-646: sets the settlement status here and on each cash child, as
        Java Transaction.setSettlementStatus does. A link transaction, hydrated
        or not, raises ModelValidationError on settlement_status: writing would
        change the LinkCache copy every other wrapper of that UUID reads."""
        if self._from_link:
            raise ModelValidationError([violation(SETTLEMENT_STATUS, _id_of(self.proto.uuid),
                                                  SETTLEMENT_STATUS_ON_LINK)])
        self.proto.settlement_status = status
        for child in self.proto.childTransactions:
            if _is_cash(child):
                child.settlement_status = status

    def get_settlement_date(self) -> Optional[date]:
        """LM-646: the settlement date, or None when it is unset."""
        self._ensure_hydrated()
        if not self.proto.HasField("settlement_date"):
            return None
        # Inline import: serialization.py imports TransactionType from this module, so top-level import would be circular
        from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
        return ProtoSerializationUtil.deserialize(self.proto.settlement_date)

    def is_link(self) -> bool:
        """True iff this Transaction is a link reference. See
        docs/adr/is_link_pattern.md. Pair with LinkResolver to hydrate."""
        return self.proto.is_link

    def _ensure_hydrated(self) -> None:
        """Lazy hydration. See docs/adr/lazy-link-hydration.md."""
        if not self.proto.is_link:
            return
        # Inline import to avoid circular dependency.
        from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil

        uuid_obj: UUID = ProtoSerializationUtil.deserialize_required_uuid(self.proto.uuid, "transaction.uuid").uuid
        as_of: Optional[datetime] = None
        if self.proto.HasField("as_of"):
            as_of = ProtoSerializationUtil.deserialize(self.proto.as_of)
        cached = _link_cache.TRANSACTION.get(uuid_obj, as_of)
        if cached is not None:
            self.proto = cached
            return
        fetcher = _transaction_fetcher
        if fetcher is None:
            raise RuntimeError(
                f"Cannot read fields on link-mode Transaction uuid={uuid_obj} "
                f"— LinkCache miss and no fetcher registered. "
                f"Pre-warm via LinkResolver or register one with "
                f"fintekkers.wrappers.models.transaction.set_transaction_fetcher(). "
                f"See docs/adr/lazy-link-hydration.md."
            )
        resolved: TransactionProto = fetcher(uuid_obj, as_of)
        if resolved is None or resolved.is_link:
            raise RuntimeError(
                f"Fetcher returned no full TransactionProto for uuid={uuid_obj}, as_of={as_of}."
            )
        resolved_as_of: Optional[datetime] = None
        if resolved.HasField("as_of"):
            resolved_as_of = ProtoSerializationUtil.deserialize(resolved.as_of)
        _link_cache.TRANSACTION.put(uuid_obj, resolved, resolved_as_of)
        self.proto = resolved


class TransactionType():
    def __init__(self, proto: TransactionTypeProto):
        self.proto = proto

    def __str__(self) -> str:
        return TransactionTypeProto.Name(self.proto)
