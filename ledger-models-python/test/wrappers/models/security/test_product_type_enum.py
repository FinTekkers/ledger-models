"""LM-529: ProductTypeProto gains AGENCY = 11 and nothing else. Every value in
ledger-models-protos/fixtures/product_type_enum_frozen.json (the enum before
LM-529) keeps its name and number, both ways. The Java, Rust and JS enum tests
read the same fixture."""

import json
from pathlib import Path

import pytest

from fintekkers.models.security.product_type_pb2 import ProductTypeProto


def _protos() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "ledger-models-protos" / "hierarchy.json").exists():
            return parent / "ledger-models-protos"
    raise FileNotFoundError("ledger-models-protos/ not found above this test")


FROZEN = json.loads((_protos() / "fixtures" / "product_type_enum_frozen.json").read_text())["values"]


# ---------- metric 1: AGENCY resolves by name to 11 ----------

def test_agency_resolves_by_name_to_11():
    assert ProductTypeProto.Value("AGENCY") == 11
    assert ProductTypeProto.AGENCY == 11
    assert ProductTypeProto.Name(11) == "AGENCY"


# ---------- metric 5: every pre-LM-529 value is unchanged ----------

def test_frozen_fixture_lists_the_29_pre_lm529_values():
    assert len(FROZEN) == 29
    assert FROZEN["PRODUCT_TYPE_UNKNOWN"] == 0
    assert FROZEN["SILVER"] == 61


@pytest.mark.parametrize("name,number", sorted(FROZEN.items()))
def test_frozen_value_keeps_its_name_and_number(name, number):
    assert ProductTypeProto.Value(name) == number
    assert ProductTypeProto.Name(number) == name


# ---------- guardrail 1: AGENCY is the only value added ----------

def test_enum_is_exactly_the_frozen_values_plus_agency():
    assert 11 not in FROZEN.values()
    assert "AGENCY" not in FROZEN
    actual = {v.name: v.number for v in ProductTypeProto.DESCRIPTOR.values}
    assert actual == {**FROZEN, "AGENCY": 11}
    # No alias: each number has exactly one name.
    assert len(set(actual.values())) == len(actual)
