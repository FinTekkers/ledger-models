"""LM-652: the Strategy wrapper reads and writes role. Each role survives
serialize then parse; a strategy saved before field 12 existed
(test-fixtures/strategy/no-role.json) loads with role unset
(UNKNOWN_STRATEGY_ROLE) and saves back byte for byte. create never defaults
a role."""

import json
from datetime import datetime
from pathlib import Path
from uuid import UUID, uuid4

import pytest

from fintekkers.models.strategy.strategy_pb2 import StrategyProto, StrategyRoleProto
from fintekkers.wrappers.models.strategy import Strategy

REPO_ROOT = Path(__file__).resolve().parents[4]
NO_ROLE = json.loads((REPO_ROOT / "test-fixtures" / "strategy" / "no-role.json").read_text())
AS_OF = datetime(2026, 12, 22, 9, 30)
ROLES = (StrategyRoleProto.CUSTOMER_PRINCIPAL, StrategyRoleProto.BUSINESS_INCOME)


def _fixture_bytes() -> bytes:
    return bytes.fromhex(NO_ROLE["strategy_proto_hex"])


@pytest.mark.parametrize("role", ROLES)
def test_each_role_survives_a_round_trip(role):
    strategy = Strategy.create(uuid4(), "Gift Grove", AS_OF, role=role)
    assert strategy.get_role() == role

    back = Strategy(StrategyProto.FromString(strategy.proto.SerializeToString()))
    assert back.get_role() == role


def test_create_without_a_role_leaves_it_unset():
    strategy = Strategy.create(uuid4(), "Gift Grove", AS_OF)
    assert strategy.get_role() == StrategyRoleProto.UNKNOWN_STRATEGY_ROLE
    back = Strategy(StrategyProto.FromString(strategy.proto.SerializeToString()))
    assert back.get_role() == StrategyRoleProto.UNKNOWN_STRATEGY_ROLE


def test_role_is_not_inherited_from_the_parent():
    parent = Strategy.create(uuid4(), "Gift Grove", AS_OF, role=StrategyRoleProto.BUSINESS_INCOME)
    child = Strategy.create(uuid4(), "Fees", AS_OF, parent=parent)
    assert child.get_role() == StrategyRoleProto.UNKNOWN_STRATEGY_ROLE
    assert child.get_parent().get_role() == StrategyRoleProto.BUSINESS_INCOME


def test_create_reads_back_its_other_fields():
    strategy_id = uuid4()
    strategy = Strategy.create(strategy_id, "Gift Grove", AS_OF)
    assert strategy.get_id() == strategy_id
    assert strategy.get_strategy_name() == "Gift Grove"
    assert strategy.get_parent() is None


def test_a_strategy_saved_without_a_role_loads_as_unset():
    strategy = Strategy(StrategyProto.FromString(_fixture_bytes()))

    assert strategy.get_role() == StrategyRoleProto.UNKNOWN_STRATEGY_ROLE
    assert strategy.get_role() not in ROLES
    # A real load, not empty bytes: the other fields decode.
    assert strategy.get_strategy_name() == NO_ROLE["strategy_name"]
    assert strategy.get_id() == UUID(NO_ROLE["uuid"])
    parent = strategy.get_parent()
    assert parent is not None
    assert parent.get_strategy_name() == NO_ROLE["parent_strategy_name"]
    assert parent.get_id() == UUID(NO_ROLE["parent_uuid"])
    assert parent.get_role() == StrategyRoleProto.UNKNOWN_STRATEGY_ROLE


def test_a_strategy_saved_without_a_role_saves_back_unchanged():
    strategy = Strategy(StrategyProto.FromString(_fixture_bytes()))
    assert strategy.proto.SerializeToString(deterministic=True) == _fixture_bytes()
