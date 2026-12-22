"""Strategy wrapper (LM-652): Python counterpart of Java's
common.models.strategy.Strategy. Holds the proto and reads every field from
it. No is_link support: Strategy has no service to resolve from.

`role` is optional and never defaulted: unset reads as
UNKNOWN_STRATEGY_ROLE. The StrategyRoleProto comment defines each role; see
docs/adr/strategy_role.md.
"""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fintekkers.models.strategy.strategy_pb2 import StrategyProto, StrategyRoleProto
from fintekkers.models.util.object_type_pb2 import ObjectTypeProto
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil
from fintekkers.wrappers.util.object_types import stamp


class Strategy:
    def __init__(self, proto: StrategyProto):
        self.proto: StrategyProto = proto

    def __str__(self):
        return f"ID[{self.get_id()}], Strategy[{self.proto.strategy_name}]"

    @staticmethod
    def create(
        id: UUID,
        strategy_name: str,
        as_of: datetime,
        parent: Optional["Strategy"] = None,
        role: Optional["StrategyRoleProto.ValueType"] = None,
    ) -> "Strategy":
        """A new stamped strategy. A None role leaves `role` unset, so it reads
        as UNKNOWN_STRATEGY_ROLE."""
        proto = stamp(StrategyProto(
            uuid=ProtoSerializationUtil.serialize(id),
            as_of=ProtoSerializationUtil.serialize(as_of),
            strategy_name=strategy_name,
        ), ObjectTypeProto.OBJECT_TYPE_STRATEGY)
        if parent is not None:
            proto.parent.CopyFrom(parent.proto)
        if role is not None:
            proto.role = role
        return Strategy(proto)

    def get_id(self) -> UUID:
        return ProtoSerializationUtil.deserialize_required_uuid(self.proto.uuid, "strategy.uuid").as_uuid()

    def get_as_of(self) -> datetime:
        return ProtoSerializationUtil.deserialize(self.proto.as_of)

    def get_strategy_name(self) -> str:
        return self.proto.strategy_name

    def get_parent(self) -> Optional["Strategy"]:
        return Strategy(self.proto.parent) if self.proto.HasField("parent") else None

    def get_role(self) -> "StrategyRoleProto.ValueType":
        """The declared role, or UNKNOWN_STRATEGY_ROLE when none was set. A
        number this version does not know is returned as that int. Not
        inherited from the parent."""
        return self.proto.role
