"""LM-652: strategy_rules checks uuid, as_of and strategy_name; role is optional."""

from datetime import datetime
from uuid import UUID

import pytest

from fintekkers.models.strategy.strategy_pb2 import StrategyProto, StrategyRoleProto
from fintekkers.wrappers.models import strategy_rules
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.strategy import Strategy

STRATEGY_ID = UUID("8e3f1a7b-6c2d-4e9f-a0b1-c2d3e4f5a6b7")


def _valid() -> StrategyProto:
    """A strategy that passes every rule, with no role."""
    return Strategy.create(STRATEGY_ID, "Gift Grove", datetime(2026, 12, 22, 9, 30)).proto


def _fields(proto) -> list[str]:
    return [v.field for v in strategy_rules.validate(proto)]


def test_a_strategy_with_no_role_has_no_violations():
    proto = _valid()
    assert proto.role == StrategyRoleProto.UNKNOWN_STRATEGY_ROLE
    assert strategy_rules.validate(proto) == []
    strategy_rules.require_valid(proto)


@pytest.mark.parametrize("role", [
    StrategyRoleProto.UNKNOWN_STRATEGY_ROLE,
    StrategyRoleProto.CUSTOMER_PRINCIPAL,
    StrategyRoleProto.BUSINESS_INCOME,
])
def test_every_role_value_is_accepted(role):
    proto = _valid()
    proto.role = role
    violations = strategy_rules.validate(proto)
    assert violations == []
    assert not any("role" in v.field for v in violations)


def test_an_empty_name_gives_one_violation_on_strategy_name():
    proto = _valid()
    proto.strategy_name = ""
    violations = strategy_rules.validate(proto)
    assert [v.field for v in violations] == [strategy_rules.STRATEGY_NAME]
    assert UUID(bytes=violations[0].object_id.raw_uuid) == STRATEGY_ID
    with pytest.raises(ModelValidationError) as e:
        strategy_rules.require_valid(proto)
    assert e.value.field == strategy_rules.STRATEGY_NAME


def test_missing_uuid_and_as_of_give_one_violation_each():
    no_uuid = _valid()
    no_uuid.ClearField("uuid")
    assert _fields(no_uuid) == [strategy_rules.UUID_FIELD]
    no_as_of = _valid()
    no_as_of.ClearField("as_of")
    assert _fields(no_as_of) == [strategy_rules.AS_OF]


def test_none_is_checked_as_an_empty_strategy():
    assert _fields(None) == [strategy_rules.UUID_FIELD, strategy_rules.AS_OF, strategy_rules.STRATEGY_NAME]
