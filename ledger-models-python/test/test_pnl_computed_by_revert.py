"""20 Dec revert: PROFIT_LOSS and PROFIT_LOSS_PERCENT are computed_by
valuation-service again, because ledger-service still requests per-lot
PROFIT_LOSS from valuation-service. LS-131 moves P&L to ledger-service and
flips them back. MBS does not list them (LM-604 kept mbs to MARKET_VALUE and
YIELD_TO_MATURITY)."""
import json
from pathlib import Path

import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, measure_support
from fintekkers.wrappers.models.security.product_inputs import measures_for_input_type

REPO = Path(__file__).resolve().parents[2]
CATALOGS = [
    REPO / "ledger-models-protos" / "catalog" / "measures.json",
    REPO / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO / "ledger-models-rust" / "catalog" / "measures.json",
]
PNL = ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT")


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO)))
def test_pnl_is_computed_by_valuation_service(path):
    entries = {m["name"]: m for m in json.loads(path.read_text())["measures"]}
    for name in PNL:
        assert entries[name]["computed_by"] == "valuation-service", name
    assert entries["REALIZED_PROFIT_LOSS"]["computed_by"] == "ledger-service"


def test_bond_lists_pnl_and_mbs_does_not():
    names = lambda t: {MeasureProto.Name(m) for m in measures_for_input_type(t)}
    assert set(PNL) <= names("bond")
    assert not set(PNL) & names("mbs")


def test_mbs_pnl_is_not_applicable():
    for name in PNL:
        assert measure_support(MeasureProto.Value(name), ProductTypeProto.MORTGAGE_BACKED) is MeasureSupport.NOT_APPLICABLE, name
