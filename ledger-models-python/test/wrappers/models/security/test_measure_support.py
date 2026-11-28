"""LM-521: measure_support follows catalog/measures.json applies_to and
implemented for every measure, the same rule as Rust. The expected status is
derived here from ledger-models-protos' catalog and hierarchy.json, never from
a list in code."""

import json
from pathlib import Path
from typing import Set

import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.measure_support import (
    REASON_NOT_APPLICABLE,
    REASON_NOT_IMPLEMENTED,
    MeasureSupport,
    measure_support,
)


def _protos() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "ledger-models-protos" / "hierarchy.json").exists():
            return parent / "ledger-models-protos"
    raise FileNotFoundError("ledger-models-protos/ not found above this test")


def _read(relative: str) -> dict:
    with (_protos() / relative).open(encoding="utf-8") as f:
        return json.load(f)


def _lineage(leaf: str) -> Set[str]:
    types = _read("hierarchy.json")["product_types"]
    out: Set[str] = set()
    node = leaf
    while node is not None:
        out.add(node)
        node = types[node].get("parent")
    return out


def test_corp_bond_status_follows_the_catalog():
    covering = _lineage("CORP_BOND")
    seen = set()
    precedence = False
    for m in _read("catalog/measures.json")["measures"]:
        name = m["name"]
        assert name in MeasureProto.keys(), f"{name} is not a MeasureProto name"
        covered = any(n in covering for n in m["applies_to"])
        implemented = m["implemented"]
        if not covered:
            expected = MeasureSupport.NOT_APPLICABLE
        elif not implemented:
            expected = MeasureSupport.NOT_IMPLEMENTED
        else:
            expected = MeasureSupport.SUPPORTED
        assert measure_support(MeasureProto.Value(name), ProductTypeProto.CORP_BOND) is expected, name
        precedence |= not covered and not implemented
        seen.add(expected)
    assert precedence, "no entry is both implemented: false and not applicable to CORP_BOND"
    assert seen == set(MeasureSupport)


def test_reason_constants_and_str():
    assert REASON_NOT_IMPLEMENTED == "not implemented"
    assert REASON_NOT_APPLICABLE == "not applicable"
    assert str(MeasureSupport.NOT_IMPLEMENTED) == REASON_NOT_IMPLEMENTED
    assert str(MeasureSupport.NOT_APPLICABLE) == REASON_NOT_APPLICABLE
    assert MeasureSupport.NOT_IMPLEMENTED.reason == REASON_NOT_IMPLEMENTED
    assert MeasureSupport.NOT_APPLICABLE.reason == REASON_NOT_APPLICABLE
    assert MeasureSupport.SUPPORTED.reason is None
    assert str(MeasureSupport.SUPPORTED) == "supported"


def test_product_type_outside_the_hierarchy_is_an_error():
    with pytest.raises(ModelValidationError) as e:
        measure_support(MeasureProto.DV01, ProductTypeProto.PRODUCT_TYPE_UNKNOWN)
    assert [v.field for v in e.value.violations] == ["product_type"]
