"""LM-685: option contract rules and the OSI builder, driven by the shared
golden cases in test-fixtures/golden/lm-685.json (also read by Java
OptionRulesFixtureTest, JS security.optionRules.test.ts and Rust
tests/option_rules.rs, so codes and fields agree in all four languages).
Every case goes through bytes and the public security_rules.validate.
A missing fixture fails collection; it is never skipped.
"""
import json
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest

from fintekkers.models.security.identifier.identifier_pb2 import IdentifierProto
from fintekkers.models.security.identifier.identifier_type_pb2 import IdentifierTypeProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import (
    BondDetailsProto,
    EquityDetailsProto,
    OptionDetailsProto,
    SecurityProto,
)
from fintekkers.models.util.local_date_pb2 import LocalDateProto
from fintekkers.models.util.uuid_pb2 import UUIDProto
from fintekkers.wrappers.models.security import option_rules, product_hierarchy, security_rules
from fintekkers.wrappers.models.util.decimal import decode_decimal, encode_decimal

FIXTURE_PATH = Path(__file__).resolve().parents[5] / "test-fixtures" / "golden" / "lm-685.json"
FIXTURE = json.loads(FIXTURE_PATH.read_text())
CASES = FIXTURE["cases"]
NON_OPTION_CASES = FIXTURE["non_option_cases"]
SECURITY_UUID = UUID(FIXTURE["security_uuid"])


def _date(text: str) -> LocalDateProto:
    year, month, day = (int(part) for part in text.split("-"))
    return LocalDateProto(year=year, month=month, day=day)


def _option(spec: dict) -> OptionDetailsProto:
    option = OptionDetailsProto(
        option_type=OptionDetailsProto.OptionType.Value(spec["option_type"]),
        exercise_style=OptionDetailsProto.ExerciseStyle.Value(spec["exercise_style"]),
        settlement_type=OptionDetailsProto.SettlementType.Value(spec["settlement_type"]),
        underlier_product_type=ProductTypeProto.Value(spec["underlier_product_type"]),
        root_symbol=spec["root_symbol"],
    )
    if spec["strike"] is not None:
        option.strike.CopyFrom(encode_decimal(Decimal(spec["strike"])))
    if spec["multiplier"] is not None:
        option.multiplier.CopyFrom(encode_decimal(Decimal(spec["multiplier"])))
    if spec["expiry_date"] is not None:
        option.expiry_date.CopyFrom(_date(spec["expiry_date"]))
    if spec["underlier"] is not None:
        option.underlier.is_link = True
        if spec["underlier"]:
            option.underlier.uuid.CopyFrom(UUIDProto(raw_uuid=UUID(spec["underlier"]).bytes))
    return option


def _option_security(case: dict) -> SecurityProto:
    base = FIXTURE["base"]
    proto = SecurityProto(
        uuid=UUIDProto(raw_uuid=SECURITY_UUID.bytes),
        product_type=ProductTypeProto.Value(case.get("product_type", base["product_type"])),
    )
    for identifier in case.get("identifiers", base["identifiers"]):
        proto.identifiers.append(IdentifierProto(
            identifier_type=IdentifierTypeProto.Value(identifier["type"]),
            identifier_value=identifier["value"]))
    if "option" in case and case["option"] is None:
        return proto
    proto.option_details.CopyFrom(_option({**base["option"], **case.get("option", {})}))
    return proto


def _non_option_security(case: dict) -> SecurityProto:
    proto = SecurityProto(
        uuid=UUIDProto(raw_uuid=SECURITY_UUID.bytes),
        product_type=ProductTypeProto.Value(case["product_type"]),
    )
    if case.get("equity"):
        proto.equity_details.CopyFrom(EquityDetailsProto())
    bond = case.get("bond")
    if bond is not None:
        proto.bond_details.CopyFrom(BondDetailsProto(
            face_value=encode_decimal(Decimal(bond["face_value"])),
            coupon_rate=encode_decimal(Decimal(bond["coupon_rate"])),
            issue_date=_date(bond["issue_date"]),
            maturity_date=_date(bond["maturity_date"])))
    return proto


def _round_trip(proto: SecurityProto) -> SecurityProto:
    return SecurityProto.FromString(proto.SerializeToString())


def _assert_exactly(violations, expected: list) -> None:
    assert [{"code": v.code, "field": v.field} for v in violations] == expected
    for v in violations:
        assert v.message, v.field
        assert UUID(bytes=v.object_id.raw_uuid) == SECURITY_UUID


# ---------- guardrail 2: the fixture runs whole, never skipped ----------

def test_fixture_counts_match_the_cases_run():
    assert FIXTURE_PATH.is_file()
    assert len(CASES) == FIXTURE["case_count"]
    assert len(NON_OPTION_CASES) == FIXTURE["non_option_case_count"]
    assert len({c["id"] for c in CASES}) == len(CASES)


def test_every_code_has_a_case():
    codes = {v["code"] for c in CASES for v in c["expected"]}
    assert codes == {value for value in vars(option_rules).values()
                     if isinstance(value, str) and value.startswith("OPTION_")}


# ---------- metric 1: the AMZN 265 call ----------

def test_amzn_265_call_round_trips_validates_and_builds_its_osi():
    case = next(c for c in CASES if c["id"] == "amzn_265c")
    parsed = _round_trip(_option_security(case))
    assert parsed.WhichOneof("non_bond_details") == "option_details"
    assert parsed.product_type == ProductTypeProto.EQUITY_VANILLA
    assert decode_decimal(parsed.option_details.strike) == Decimal("265")
    assert decode_decimal(parsed.option_details.multiplier) == Decimal("100")
    assert security_rules.validate(parsed) == []
    assert option_rules.build_osi_symbol(parsed.option_details) == "AMZN  261016C00265000"


def test_equity_vanilla_is_active_under_option_in_the_loaded_hierarchy():
    assert "EQUITY_VANILLA" in product_hierarchy.active_product_types()
    assert product_hierarchy.is_descendant_of("EQUITY_VANILLA", "OPTION")


# ---------- metrics 2 and 3, guardrails 2-4: every golden case ----------

@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_golden_case(case):
    parsed = _round_trip(_option_security(case))
    _assert_exactly(security_rules.validate(parsed), case["expected"])
    if parsed.HasField("option_details"):
        assert option_rules.build_osi_symbol(parsed.option_details) == case["expected_osi"]


# ---------- guardrail 1: no new rule fires on a non-option ----------

@pytest.mark.parametrize("case", NON_OPTION_CASES, ids=[c["id"] for c in NON_OPTION_CASES])
def test_non_option_case_is_unchanged(case):
    parsed = _round_trip(_non_option_security(case))
    assert option_rules.violations(parsed, SECURITY_UUID) == []
    _assert_exactly(security_rules.validate(parsed), case["expected"])


def test_builder_returns_none_for_an_empty_option():
    assert option_rules.build_osi_symbol(OptionDetailsProto()) is None
