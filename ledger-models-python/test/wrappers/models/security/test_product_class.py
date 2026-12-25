"""LM-634: product class by product type, from catalog/fields.json PRODUCT_CLASS
product_class_by_product_type. Parity with Java ProductClassTest, JS
product_class.test.ts and Rust product_class_test.rs.

The shared cases live in ledger-models-protos/fixtures/product_class_golden_cases.json;
expected values come from that file only, never from the map under test.
"""
import json
from datetime import date
from pathlib import Path

import pytest

from fintekkers.models.position.field_pb2 import FieldProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.security.security_pb2 import BondDetailsProto, SecurityProto
from fintekkers.wrappers.models.errors import UnmappedProductClassError
from fintekkers.wrappers.models.security.product_class import product_class_for, product_class_map
from fintekkers.wrappers.models.security.product_hierarchy import is_descendant_of
from fintekkers.wrappers.models.security.security import Security
from fintekkers.wrappers.models.util.serialization import ProtoSerializationUtil

_PYTHON = Path(__file__).resolve().parents[4]
_REPO = _PYTHON.parent
SOURCE = _REPO / "ledger-models-protos" / "catalog" / "fields.json"
MIRRORS = {
    "python": _PYTHON / "fintekkers" / "catalog" / "fields.json",
    "java": _REPO / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "fields.json",
    "javascript": _REPO / "ledger-models-javascript" / "catalog" / "fields.json",
    "rust": _REPO / "ledger-models-rust" / "catalog" / "fields.json",
}
GOLDEN = json.loads(
    (_REPO / "ledger-models-protos" / "fixtures" / "product_class_golden_cases.json").read_text())["cases"]
LEAVES = [name for name in ProductTypeProto.keys() if name != "PRODUCT_TYPE_UNKNOWN"]


def _security(product_type: str, issue: str = "2024-01-15", maturity: str = "2034-01-15") -> Security:
    proto = SecurityProto(product_type=ProductTypeProto.Value(product_type))
    if is_descendant_of(product_type, "BOND"):
        proto.bond_details.CopyFrom(BondDetailsProto(
            issue_date=ProtoSerializationUtil.serialize(date.fromisoformat(issue)),
            maturity_date=ProtoSerializationUtil.serialize(date.fromisoformat(maturity))))
    return Security(proto)


def _product_class_entry() -> dict:
    fields = json.loads(SOURCE.read_text())["fields"]
    return next(f for f in fields if f["name"] == "PRODUCT_CLASS")


# ---------- metric 1: COMMON_STOCK and ETF are EquitySecurity ----------

@pytest.mark.parametrize("product_type", ["COMMON_STOCK", "ETF"])
def test_equity_and_etf_are_equity_security(product_type):
    security = _security(product_type)
    assert security.get_product_class() == "EquitySecurity"
    value = security.get_field(FieldProto.PRODUCT_CLASS)
    assert value == "EquitySecurity"
    assert type(value) is str


# ---------- metric 2: shared golden cases ----------

def test_golden_file_has_eight_cases_covering_every_category():
    assert len(GOLDEN) == 8
    assert {"bond", "tips", "frn", "mbs", "equity", "cash", "index"} <= {c["name"] for c in GOLDEN}


@pytest.mark.parametrize("case", GOLDEN, ids=[c["name"] for c in GOLDEN])
def test_golden_case(case):
    proto = SecurityProto(product_type=ProductTypeProto.Value(case["product_type"]))
    if "issue_date" in case:
        proto.bond_details.CopyFrom(BondDetailsProto(
            issue_date=ProtoSerializationUtil.serialize(date.fromisoformat(case["issue_date"])),
            maturity_date=ProtoSerializationUtil.serialize(date.fromisoformat(case["maturity_date"]))))
    assert Security(proto).get_product_class() == case["expected_product_class"]


# ---------- metric 4: every mapped type, no raise ----------

def test_map_has_a_row_for_every_leaf_and_nothing_else():
    assert len(product_class_map()) == 31  # LM-685 adds EQUITY_VANILLA
    assert sorted(product_class_map()) == sorted(LEAVES)


@pytest.mark.parametrize("product_type", LEAVES)
def test_every_leaf_resolves(product_type):
    assert _security(product_type).get_product_class() == product_class_map()[product_type]


# ---------- metric 5: examples appear in the map ----------

def test_examples_are_product_class_values():
    entry = _product_class_entry()
    examples = entry["examples"]
    assert examples
    assert set(examples) <= set(entry["product_class_by_product_type"].values())


def test_description_no_longer_names_fake_labels():
    description = _product_class_entry()["description"]
    assert "Bond," not in description
    assert "CashEquity" not in description


# ---------- guardrail: one mapping, mirrored byte-for-byte ----------

@pytest.mark.parametrize("mirror", MIRRORS.values(), ids=MIRRORS.keys())
def test_fields_json_mirror_matches_source(mirror):
    assert mirror.read_bytes() == SOURCE.read_bytes()


# ---------- guardrail: unmapped types raise a typed error, never a default ----------

@pytest.mark.parametrize("product_type, named", [
    (ProductTypeProto.PRODUCT_TYPE_UNKNOWN, "PRODUCT_TYPE_UNKNOWN"),
    (999, "999"),
])
def test_unmapped_product_type_raises_typed_error(product_type, named):
    security = Security(SecurityProto(product_type=product_type))
    for call in (security.get_product_class, lambda: security.get_field(FieldProto.PRODUCT_CLASS),
                 lambda: product_class_for(product_type)):
        with pytest.raises(UnmappedProductClassError) as raised:
            value = call()
            assert value not in ("Bond", "BondSecurity", "Security")
        assert raised.value.product_type == named
        assert named in str(raised.value)


def test_unmapped_error_is_a_value_error():
    with pytest.raises(ValueError):
        product_class_for(ProductTypeProto.PRODUCT_TYPE_UNKNOWN)
