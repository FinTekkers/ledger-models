"""LM-521: measure_support follows catalog/measures.json applies_to and
implemented for every measure, the same rule as Rust. The expected status is
derived here from ledger-models-protos' catalog and hierarchy.json, never from
a list in code."""

import json
from pathlib import Path
from typing import Set

import lm540_undo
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


# ---------- LM-529: AGENCY answers exactly as CORP_BOND ----------

# Every pre-LM-529 product type x measure answer, from main before LM-529.
LM529_BEFORE = _read("../test-fixtures/catalog/lm-529-before.json")


def test_agency_matches_corp_bond_for_every_measure():
    # Looped over the generated MeasureProto, never catalog keys, so a measure
    # missing from the shipped catalog cannot drop out of the loop.
    for name in MeasureProto.keys():
        measure = MeasureProto.Value(name)
        assert measure_support(measure, ProductTypeProto.AGENCY) is measure_support(
            measure, ProductTypeProto.CORP_BOND), name


def test_agency_parity_is_not_vacuous():
    supported = [n for n in MeasureProto.keys()
                 if measure_support(MeasureProto.Value(n), ProductTypeProto.CORP_BOND) is MeasureSupport.SUPPORTED]
    assert supported, "no measure is SUPPORTED for CORP_BOND"
    # The one catalog row that lists leaves, edited by hand in LM-529.
    assert measure_support(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.AGENCY) is MeasureSupport.SUPPORTED
    assert measure_support(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.CORP_BOND) is MeasureSupport.SUPPORTED


# LM-536 adds these leaves to ADJUSTED_COST_BASIS applies_to; every other
# answer stays as it was before LM-529.
LM536_ACB_LEAVES = ("TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF")
LM540_ADDED = {name for _, name in lm540_undo.added_values(".fintekkers.models.position.MeasureProto")}


def test_pre_lm529_answers_are_unchanged():
    snapshot = LM529_BEFORE["measure_support"]
    assert len(snapshot) == 28 and "AGENCY" not in snapshot
    for product, row in snapshot.items():
        # LM-540 adds TAX_PROFIT_LOSS after the snapshot; tested below.
        assert set(row) == set(MeasureProto.keys()) - LM540_ADDED, product
        for name, expected in row.items():
            if name == "ADJUSTED_COST_BASIS" and product in LM536_ACB_LEAVES:
                continue
            actual = measure_support(MeasureProto.Value(name), ProductTypeProto.Value(product))
            assert actual.value == expected, (product, name)


def test_lm536_leaves_now_support_adjusted_cost_basis():
    for product in LM536_ACB_LEAVES:
        actual = measure_support(MeasureProto.Value("ADJUSTED_COST_BASIS"), ProductTypeProto.Value(product))
        assert actual == MeasureSupport.SUPPORTED, product


# ---------- LM-540: TAX_PROFIT_LOSS is never SUPPORTED ----------

def test_tax_profit_loss_is_measure_proto_32():
    assert MeasureProto.TAX_PROFIT_LOSS == 32


def test_tax_profit_loss_never_supported():
    """NOT_IMPLEMENTED on every leaf ADJUSTED_COST_BASIS applies to,
    NOT_APPLICABLE on every other leaf, SUPPORTED on none (owner reading of
    metric 4: applies_to is checked before implemented)."""
    types = _read("hierarchy.json")["product_types"]
    parents = {t.get("parent") for t in types.values()}
    leaves = {name for name in types if name not in parents and name in ProductTypeProto.keys()}
    looped = 0
    not_implemented = set()
    for name in ProductTypeProto.keys():
        if name not in leaves:
            continue
        product = ProductTypeProto.Value(name)
        acb = measure_support(MeasureProto.ADJUSTED_COST_BASIS, product)
        actual = measure_support(MeasureProto.TAX_PROFIT_LOSS, product)
        assert actual is not MeasureSupport.SUPPORTED, name
        if acb is MeasureSupport.NOT_APPLICABLE:
            assert actual is MeasureSupport.NOT_APPLICABLE, name
        else:
            assert actual is MeasureSupport.NOT_IMPLEMENTED, name
            not_implemented.add(name)
        looped += 1
    assert looped == len(leaves) > 0
    assert not_implemented == {
        "TREASURY_NOTE", "TREASURY_BOND", "SOVEREIGN_BOND", "CORP_BOND", "AGENCY", "MUNI_BOND", "TIPS",
        "TREASURY_FRN", "TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF"}
