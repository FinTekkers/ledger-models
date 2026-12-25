"""LM-529: ProductTypeProto gains AGENCY = 11 and nothing else. Every value in
ledger-models-protos/fixtures/product_type_enum_frozen.json (the enum before
LM-529) keeps its name and number, both ways. The Java, Rust and JS enum tests
read the same fixture. LM-536 adds FED_FUNDS_SERIES = 37; the fixture stays
the pre-LM-529 enum, so the exact guard below allows AGENCY,
FED_FUNDS_SERIES and LM-685's EQUITY_VANILLA = 70 only."""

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


# ---------- LM-536 metric 5: FED_FUNDS_SERIES resolves by name to 37 ----------

def test_fed_funds_series_resolves_by_name_to_37():
    assert ProductTypeProto.Value("FED_FUNDS_SERIES") == 37
    assert ProductTypeProto.FED_FUNDS_SERIES == 37
    assert ProductTypeProto.Name(37) == "FED_FUNDS_SERIES"


# ---------- metric 5: every pre-LM-529 value is unchanged ----------

def test_frozen_fixture_lists_the_29_pre_lm529_values():
    assert len(FROZEN) == 29
    assert FROZEN["PRODUCT_TYPE_UNKNOWN"] == 0
    assert FROZEN["SILVER"] == 61


@pytest.mark.parametrize("name,number", sorted(FROZEN.items()))
def test_frozen_value_keeps_its_name_and_number(name, number):
    assert ProductTypeProto.Value(name) == number
    assert ProductTypeProto.Name(number) == name


# ---------- guardrail 1: AGENCY (LM-529) and FED_FUNDS_SERIES (LM-536) are the only values added ----------

def test_enum_is_exactly_the_frozen_values_plus_agency_and_fed_funds_series():
    assert not {11, 37, 70} & set(FROZEN.values())
    assert not {"AGENCY", "FED_FUNDS_SERIES", "EQUITY_VANILLA"} & set(FROZEN)
    actual = {v.name: v.number for v in ProductTypeProto.DESCRIPTOR.values}
    assert actual == {**FROZEN, "AGENCY": 11, "FED_FUNDS_SERIES": 37, "EQUITY_VANILLA": 70}
    # No alias: each number has exactly one name.
    assert len(set(actual.values())) == len(actual)
