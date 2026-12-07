"""LM-552: the call-term rules in security_rules.validate. Parity with Java
CallScheduleRulesTest, JS security.callSchedule.test.ts and Rust
call_schedule_rules_test.rs.

The shared cases live in ledger-models-protos/fixtures/call_schedule_rules_cases.json;
expected paths come from that file only.
"""
import copy
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from fintekkers.models.security.bond.call_schedule_pb2 import CallScheduleEntryProto, CallTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import BondDetailsProto, SecurityProto
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security import security_rules
from fintekkers.wrappers.models.util.decimal import encode_decimal
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil

CASE_KEYS = {"name", "rule", "product_type", "is_link", "bond", "expected"}
BOND_KEYS = {"face_value", "issue_date", "maturity_date", "callable", "call_date", "call_schedule"}
ENTRY_KEYS = {"type", "start_date", "price", "make_whole_spread_bps"}
RULES = ["R1", "R2", "R3", "R4", "R5"]


def _repo_root() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "ledger-models-protos" / "fixtures").exists():
            return parent
    raise FileNotFoundError("ledger-models-protos/ not found above this test")


def _fixture() -> dict:
    path = _repo_root() / "ledger-models-protos" / "fixtures" / "call_schedule_rules_cases.json"
    with path.open(encoding="utf-8") as f:
        return json.load(f)


FIXTURE = _fixture()
CASES = FIXTURE["cases"]


def _case(name: str) -> dict:
    return next(c for c in CASES if c["name"] == name)


def _require_known_keys(obj: dict, allowed: set, where: str) -> None:
    unknown = set(obj) - allowed
    if unknown:
        raise KeyError(f"unknown key(s) {sorted(unknown)} in {where}")


def _date(text: str):
    return ProtoSerializationUtil.serialize(date.fromisoformat(text))


def _entry(e: dict, where: str) -> CallScheduleEntryProto:
    _require_known_keys(e, ENTRY_KEYS, where)
    proto = CallScheduleEntryProto(type=CallTypeProto.Value(e["type"]))  # ValueError on an unknown name
    if "start_date" in e:
        proto.start_date.CopyFrom(_date(e["start_date"]))
    if "price" in e:
        proto.price.CopyFrom(encode_decimal(Decimal(e["price"])))
    if "make_whole_spread_bps" in e:
        proto.make_whole_spread_bps.CopyFrom(encode_decimal(Decimal(e["make_whole_spread_bps"])))
    return proto


def _security(base: dict, case: dict) -> SecurityProto:
    """The case's SecurityProto: base_bond plus the case's bond keys."""
    name = case["name"]
    _require_known_keys(case, CASE_KEYS, name)
    _require_known_keys(base, BOND_KEYS, "base_bond")
    _require_known_keys(case["bond"], BOND_KEYS, f"{name}.bond")
    b = {**base, **case["bond"]}

    bond = BondDetailsProto()
    if "face_value" in b:
        bond.face_value.CopyFrom(encode_decimal(Decimal(b["face_value"])))
    if "issue_date" in b:
        bond.issue_date.CopyFrom(_date(b["issue_date"]))
    if "maturity_date" in b:
        bond.maturity_date.CopyFrom(_date(b["maturity_date"]))
    if "callable" in b:
        bond.callable = b["callable"]
    if "call_date" in b:
        bond.call_date.CopyFrom(_date(b["call_date"]))
    for i, e in enumerate(b.get("call_schedule", [])):
        bond.call_schedule.append(_entry(e, f"{name}.call_schedule[{i}]"))

    return SecurityProto(
        product_type=ProductTypeProto.Value(case.get("product_type", "CORP_BOND")),
        is_link=case.get("is_link", False),
        bond_details=bond,
    )


def _security_named(name: str) -> SecurityProto:
    return _security(FIXTURE["base_bond"], _case(name))


# ---------- metric 1: the fixture is complete ----------

def test_fixture_has_a_failing_and_a_passing_case_per_rule():
    assert len(CASES) > 0
    assert len({c["name"] for c in CASES}) == len(CASES)
    for rule in RULES:
        of_rule = [c for c in CASES if c["rule"] == rule]
        assert any(c["expected"] for c in of_rule), f"{rule} has no failing case"
        assert any(not c["expected"] for c in of_rule), f"{rule} has no passing case"


def test_loader_rejects_an_unknown_key_or_enum_name():
    base = FIXTURE["base_bond"]
    typo = copy.deepcopy(_case("r4_make_whole_with_spread_passes"))
    entry = typo["bond"]["call_schedule"][0]
    entry["spred"] = entry.pop("make_whole_spread_bps")
    with pytest.raises(KeyError):
        _security(base, typo)

    bad_type = copy.deepcopy(_case("r1_schedule_with_callable_passes"))
    bad_type["bond"]["call_schedule"][0]["type"] = "PAR"
    with pytest.raises(ValueError):
        _security(base, bad_type)

    bad_case_key = copy.deepcopy(_case("callable_no_schedule"))
    bad_case_key["is_lnk"] = True
    with pytest.raises(KeyError):
        _security(base, bad_case_key)


# ---------- metrics 1-4: every case returns exactly its expected paths ----------

@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_every_case_returns_its_expected_paths(case):
    violations = security_rules.validate(_security(FIXTURE["base_bond"], case))
    assert sorted(v.field for v in violations) == sorted(case["expected"])


# ---------- guardrails 1 and 2: the typed input error ----------

def test_require_valid_raises_the_typed_input_error_on_a_make_whole_with_no_spread():
    with pytest.raises(ModelValidationError) as e:
        security_rules.require_valid(_security_named("r4_make_whole_without_spread_fails"))
    assert e.value.violations[0].field == "bond_details.call_schedule[0].make_whole_spread_bps"


def test_require_valid_accepts_a_callable_bond_with_only_call_date():
    security_rules.require_valid(_security_named("callable_only_call_date"))
