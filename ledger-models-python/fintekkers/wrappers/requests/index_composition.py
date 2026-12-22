"""Request builders for the IndexComposition service (LM-638).

`CreateIndexCompositionRequest` wraps a create-or-update of one
IndexCompositionProto: an index's constituents, or an ETF's holdings with
`shares_held` (LM-587). `GetIndexCompositionRequest` asks for the composition
of one index active on one date. The caller's security protos are passed
through as they are, not re-stamped (LM-322).
"""
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional, Sequence, Tuple
from uuid import UUID

from google.protobuf.timestamp_pb2 import Timestamp

from fintekkers.models.security.index_composition_pb2 import IndexCompositionProto, IndexConstituentProto
from fintekkers.models.security.security_pb2 import SecurityProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.requests.index_composition.create_index_composition_request_pb2 import (
    CreateIndexCompositionRequestProto,
)
from fintekkers.requests.index_composition.get_index_composition_request_pb2 import (
    GetIndexCompositionRequestProto,
)
from fintekkers.wrappers.models.util.fintekkers_uuid import FintekkersUuid
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.util.object_types import stamp


def _security_proto(security) -> SecurityProto:
    """A SecurityProto or a Security wrapper, as its proto."""
    return security.proto if hasattr(security, "proto") else security


def _utc_timestamp(value: datetime) -> LocalTimestampProto:
    """``value`` as a UTC LocalTimestampProto; a naive datetime is read as UTC."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    timestamp = Timestamp()
    timestamp.FromDatetime(value)
    return LocalTimestampProto(timestamp=timestamp, time_zone="UTC")


class CreateIndexCompositionRequest:
    def __init__(self, proto: CreateIndexCompositionRequestProto):
        self.proto = proto

    @staticmethod
    def create_or_update_request(
        index_security,
        effective_date: date,
        shares_held: Sequence[Tuple[object, "Decimal | int"]],
        composition_uuid: Optional[UUID] = None,
        as_of: Optional[datetime] = None,
        notes: str = "",
    ) -> "CreateIndexCompositionRequest":
        """Create-or-update request for an ETF's holdings on ``effective_date``.

        Parameters:
            index_security: SecurityProto (or Security wrapper) of the ETF or index.
            effective_date: the business date the holdings took effect.
            shares_held: ``(security, shares_held)`` pairs, one per holding. The
                security is a SecurityProto or Security wrapper; shares_held is a
                Decimal or int (a float raises TypeError). A sequence of pairs,
                not a dict: protobuf messages cannot be dict keys.
            composition_uuid: UUID of the composition record; defaults to a new one.
            as_of: when the composition was recorded; defaults to now (UTC). A
                naive datetime is read as UTC. Also sets valid_from.
            notes: free-form notes.
        """
        if composition_uuid is None:
            composition_uuid = FintekkersUuid.new_uuid().as_uuid()
        if as_of is None:
            as_of = datetime.now(timezone.utc)
        as_of_proto = _utc_timestamp(as_of)

        constituents = [
            IndexConstituentProto(
                security=_security_proto(security),
                shares_held=ProtoSerializationUtil.serialize(shares),
            )
            for security, shares in shares_held
        ]
        composition = stamp(IndexCompositionProto(
            uuid=UUIDProto(raw_uuid=composition_uuid.bytes),
            as_of=as_of_proto,
            valid_from=as_of_proto,
            index_security=_security_proto(index_security),
            effective_date=ProtoSerializationUtil.serialize(effective_date),
            constituents=constituents,
            notes=notes,
        ), ObjectTypeProto.OBJECT_TYPE_INDEX_COMPOSITION)
        return CreateIndexCompositionRequest.from_composition(composition)

    @staticmethod
    def from_composition(composition: IndexCompositionProto) -> "CreateIndexCompositionRequest":
        """Create-or-update request for a composition the caller built. Only
        the request is stamped; the composition is sent as it is."""
        proto = stamp(
            CreateIndexCompositionRequestProto(create_index_composition_input=composition),
            ObjectTypeProto.OBJECT_TYPE_CREATE_INDEX_COMPOSITION_REQUEST,
        )
        return CreateIndexCompositionRequest(proto=proto)


class GetIndexCompositionRequest:
    def __init__(self, proto: GetIndexCompositionRequestProto):
        self.proto = proto

    @staticmethod
    def create(index_uuid: UUID, as_of_date: date) -> "GetIndexCompositionRequest":
        """Request for the composition of ``index_uuid`` active on ``as_of_date``:
        the most recent one with effective_date <= as_of_date."""
        proto = stamp(GetIndexCompositionRequestProto(
            index_uuid=UUIDProto(raw_uuid=index_uuid.bytes),
            as_of_date=ProtoSerializationUtil.serialize(as_of_date),
        ), ObjectTypeProto.OBJECT_TYPE_GET_INDEX_COMPOSITION_REQUEST)
        return GetIndexCompositionRequest(proto=proto)
