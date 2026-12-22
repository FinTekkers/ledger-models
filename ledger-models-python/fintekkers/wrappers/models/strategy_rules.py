"""Strategy input rules (LM-652): Python counterpart of Java's StrategyRules
(docs/adr/strategy_role.md). Pure: proto in, violations out.

Rules, checked in this order: `uuid` is set, `as_of` is set and
`strategy_name` is non-empty: the fields Java's Strategy constructor
requires. `role` is optional: no rule reads it, so an unset role
(UNKNOWN_STRATEGY_ROLE) and every role value pass. The StrategyRoleProto
comment defines the roles. Never raises on bad or unset input; None is
checked as an empty StrategyProto. The Strategy wrapper does not call these
rules.
"""

from typing import Optional
from uuid import UUID

from fintekkers.models.strategy.strategy_pb2 import StrategyProto
from fintekkers.requests.util.errors.field_violation_pb2 import FieldViolationProto
from fintekkers.wrappers.models.errors import ModelValidationError, violation

UUID_FIELD = "uuid"
AS_OF = "as_of"
STRATEGY_NAME = "strategy_name"


def validate(proto: Optional[StrategyProto]) -> list[FieldViolationProto]:
    """Returns every field-level violation on this strategy, or an empty list
    when it is valid."""
    p = proto if proto is not None else StrategyProto()
    object_id = _object_id_of(p)
    out: list[FieldViolationProto] = []
    if not p.HasField(UUID_FIELD):
        out.append(violation(UUID_FIELD, object_id, "uuid is required"))
    if not p.HasField(AS_OF):
        out.append(violation(AS_OF, object_id, "as_of is required"))
    if not p.strategy_name:
        out.append(violation(STRATEGY_NAME, object_id, "strategy_name is required"))
    return out


def require_valid(proto: Optional[StrategyProto]) -> None:
    """Raises ModelValidationError carrying every violation if `validate` finds any."""
    violations = validate(proto)
    if violations:
        raise ModelValidationError(violations)


def _object_id_of(proto: StrategyProto) -> Optional[UUID]:
    """The strategy's UUID, or None when it has none or it is not 16 bytes."""
    if not proto.HasField("uuid") or len(proto.uuid.raw_uuid) != 16:
        return None
    return UUID(bytes=proto.uuid.raw_uuid)
