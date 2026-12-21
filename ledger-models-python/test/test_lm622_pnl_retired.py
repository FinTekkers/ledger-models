"""LM-622: REALIZED_PROFIT_LOSS is implemented, valuation-service's P&L retired.

Metric 1: REALIZED_PROFIT_LOSS has implemented true and computed_by
ledger-service. Metric 2: no P&L measure lists valuation-service as its
implementer, and none still carries a deprecated marker. ledger-service
computes them (LS-280, LS-281, LS-282), so no input type lists them for
valuation-service and REALIZED_PROFIT_LOSS is SUPPORTED where PROFIT_LOSS is.

Every catalog copy is checked. No comment or description text is asserted.
"""
import json
from pathlib import Path

import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, measure_support
from fintekkers.wrappers.models.security.product_inputs import measures_for_input_type

REPO = Path(__file__).resolve().parents[2]
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    REPO / "ledger-models-protos" / "catalog" / "measures.json",
    REPO / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO / "ledger-models-rust" / "catalog" / "measures.json",
]
PNL = ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT", "REALIZED_PROFIT_LOSS")
INPUT_TYPES = ("bond", "tips", "frn", "mbs", "equity", "cash")


def _entries(path: Path) -> dict:
    measures = json.loads(path.read_text())["measures"]
    entries = {m["name"]: m for m in measures}
    assert len(entries) == len(measures), path
    return entries


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO)))
def test_realized_profit_loss_implemented_by_ledger_service(path):
    realized = _entries(path)["REALIZED_PROFIT_LOSS"]
    assert realized["implemented"] is True
    assert realized["computed_by"] == "ledger-service"


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO)))
def test_no_pnl_measure_is_computed_by_valuation_service(path):
    entries = _entries(path)
    for name in PNL:
        assert entries[name]["computed_by"] == "ledger-service", name
        assert entries[name]["implemented"] is True, name
        assert "deprecated" not in entries[name], name
    assert not [name for name, m in entries.items() if "deprecated" in m]


@pytest.mark.parametrize("input_type", INPUT_TYPES)
def test_no_input_type_lists_pnl_for_valuation_service(input_type):
    names = {MeasureProto.Name(m) for m in measures_for_input_type(input_type)}
    assert not set(PNL) & names, input_type


@pytest.mark.parametrize("product", ["TREASURY_NOTE", "CORP_BOND", "TIPS", "COMMON_STOCK", "CURRENCY"])
def test_realized_profit_loss_supported(product):
    assert measure_support(MeasureProto.REALIZED_PROFIT_LOSS, ProductTypeProto.Value(product)) \
        is MeasureSupport.SUPPORTED, product
