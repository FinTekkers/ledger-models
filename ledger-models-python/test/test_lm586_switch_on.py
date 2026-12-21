"""LM-586: Z_SPREAD, G_SPREAD and CS01 are implemented for CORP_BOND,
MUNI_BOND and AGENCY; CONVERTIBLE_BOND, COCO and TREASURY_FRN stay
unsupported. Owner ruling (21 Dec): CONVEXITY, MODIFIED_DURATION, DV01 and
WEIGHTED_AVERAGE_LIFE are implemented for MORTGAGE_BACKED, and an MbsInput
whose request asks only for WEIGHTED_AVERAGE_LIFE passes validation without
a price.

- Metric 1: measure_support SUPPORTED for each measure on each of the 3 leaves.
- Metric 2: CONVERTIBLE_BOND and COCO (planned, no ProductTypeProto value yet)
  are covered by no applies_to name; TREASURY_FRN answers NOT_APPLICABLE.
- Metric 3: DISCOUNT_MARGIN and SPREAD_DURATION are unchanged from main.
- Metric 4: the five catalog copies are byte-identical.

Measure and product names are written out, never read from the catalog.
"""
import hashlib
import json
from pathlib import Path

import lm586_undo
import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.position.position_pb2 import PositionProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.models.util.local_timestamp_pb2 import LocalTimestampProto
from fintekkers.requests.valuation.product_inputs_pb2 import ProductInput
from fintekkers.wrappers.models.errors import ModelValidationError
from fintekkers.wrappers.models.security.measure_support import MeasureSupport, measure_support
from fintekkers.wrappers.models.security.product_inputs import check_product_input
from fintekkers.wrappers.requests.valuation import ValuationRequests

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
SOURCE = PROTOS / "catalog" / "measures.json"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    SOURCE,
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
# A WAL request's MbsInput with no clean_price and no model_yield, shared with
# the Java, JS and Rust tests.
NO_PRICE = REPO_ROOT / "test-fixtures" / "product-inputs" / "mbs-missing-price.json"

CREDIT_SPREADS = ("Z_SPREAD", "G_SPREAD", "CS01")
LEAVES = ("CORP_BOND", "MUNI_BOND", "AGENCY")
PLANNED_UNSUPPORTED = ("CONVERTIBLE_BOND", "COCO")
MBS_SWITCHED_ON = ("CONVEXITY", "MODIFIED_DURATION", "DV01", "WEIGHTED_AVERAGE_LIFE")
UNCHANGED = ("DISCOUNT_MARGIN", "SPREAD_DURATION")


def _catalog(path: Path = SOURCE) -> dict:
    return json.loads(path.read_text())


def _entry(name: str) -> dict:
    (entry,) = [m for m in _catalog()["measures"] if m["name"] == name]
    return entry


def _main_entry(name: str) -> dict:
    (entry,) = [m for m in lm586_undo.undo_catalog(_catalog())["measures"] if m["name"] == name]
    return entry


def _lineage(product: str) -> set:
    types = json.loads((PROTOS / "hierarchy.json").read_text())["product_types"]
    out, node = set(), product
    while node is not None:
        out.add(node)
        node = types[node].get("parent")
    return out


# ---------- metric 1 ----------

@pytest.mark.parametrize("leaf", LEAVES)
def test_credit_spreads_supported_on_leaf(leaf):
    for name in CREDIT_SPREADS:
        actual = measure_support(MeasureProto.Value(name), ProductTypeProto.Value(leaf))
        assert actual is MeasureSupport.SUPPORTED, (name, leaf)


def test_credit_spread_entries_are_implemented_with_the_explicit_leaves():
    for name in CREDIT_SPREADS:
        entry = _entry(name)
        assert entry["implemented"] is True, name
        assert entry["applies_to"] == list(LEAVES), name
        assert "not_implemented_for" not in entry, name


# ---------- metric 2 ----------

@pytest.mark.parametrize("product", PLANNED_UNSUPPORTED)
def test_planned_product_is_not_covered(product):
    assert product not in ProductTypeProto.keys()
    chain = _lineage(product)
    assert {"CREDIT_BOND", "BOND"} <= chain
    for name in CREDIT_SPREADS:
        assert not set(_entry(name)["applies_to"]) & chain, (name, product)


def test_credit_spreads_not_applicable_on_treasury_frn():
    for name in CREDIT_SPREADS:
        actual = measure_support(MeasureProto.Value(name), ProductTypeProto.TREASURY_FRN)
        assert actual is MeasureSupport.NOT_APPLICABLE, name


def test_model_assumptions_still_say_convertibles_and_cocos_unsupported():
    for name in CREDIT_SPREADS:
        assert "CONVERTIBLE_BOND and COCO: unsupported in v1" in _entry(name)["model_assumptions"], name


# ---------- metric 3 ----------

@pytest.mark.parametrize("name", UNCHANGED)
def test_entry_unchanged_from_main(name):
    assert name not in lm586_undo.BEFORE["catalog_entries"]
    assert _entry(name) == _main_entry(name)


# ---------- metric 4 ----------

@pytest.mark.parametrize("path", CATALOGS[1:], ids=CATALOG_IDS[1:])
def test_copy_is_byte_identical_to_source(path):
    assert hashlib.sha256(path.read_bytes()).hexdigest() == hashlib.sha256(SOURCE.read_bytes()).hexdigest()


def test_undo_gives_main_catalog():
    for path in CATALOGS:
        undone = lm586_undo.undo_catalog(_catalog(path))
        canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
        assert hashlib.sha256(canonical.encode()).hexdigest() == lm586_undo.BEFORE["main_catalog_canonical_sha256"]
        assert lm586_undo.undo_catalog(undone) == undone


# ---------- owner ruling: MBS ----------

@pytest.mark.parametrize("name", MBS_SWITCHED_ON)
def test_mbs_measure_supported(name):
    assert measure_support(MeasureProto.Value(name), ProductTypeProto.MORTGAGE_BACKED) is MeasureSupport.SUPPORTED


def test_mbs_entries_are_implemented_with_no_not_implemented_for():
    for name in MBS_SWITCHED_ON:
        entry = _entry(name)
        assert entry["implemented"] is True, name
        assert entry["computed_by"] == "valuation-service", name
        assert "MORTGAGE_BACKED" in entry["applies_to"], name
        assert "not_implemented_for" not in entry, name
        assert not any("Not implemented for MBS" in a for a in entry["model_assumptions"]), name


def test_no_entry_keeps_not_implemented_for():
    assert not [m["name"] for m in _catalog()["measures"] if "not_implemented_for" in m]


# ---------- owner ruling: a WAL-only MbsInput needs no price ----------

def _mbs_without_price() -> ProductInput:
    case = json.loads(NO_PRICE.read_text())
    product_input = ProductInput.FromString(bytes.fromhex(case["typed"]["product_input_hex"]))
    assert not product_input.mbs.HasField("clean_price") and not product_input.mbs.HasField("model_yield")
    return product_input


def test_wal_only_passes_without_a_price():
    check_product_input(_mbs_without_price(), [MeasureProto.WEIGHTED_AVERAGE_LIFE])


def test_no_measures_still_needs_a_price():
    with pytest.raises(ModelValidationError) as raised:
        check_product_input(_mbs_without_price())
    assert [v.field for v in raised.value.violations] == ["mbs.model_yield"]


@pytest.mark.parametrize("measures", [
    [MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.MARKET_VALUE],
    [MeasureProto.DV01],
    [],
])
def test_any_price_measure_still_needs_a_price(measures):
    with pytest.raises(ModelValidationError) as raised:
        check_product_input(_mbs_without_price(), measures)
    assert [v.field for v in raised.value.violations] == ["mbs.model_yield"]


def test_typed_request_for_wal_only_needs_no_price():
    request = ValuationRequests.typed(LocalTimestampProto(), _mbs_without_price(), PositionProto(),
                                      iter([MeasureProto.WEIGHTED_AVERAGE_LIFE]))
    assert list(request.measures) == [MeasureProto.WEIGHTED_AVERAGE_LIFE]


def test_typed_request_for_a_price_measure_still_needs_a_price():
    with pytest.raises(ModelValidationError):
        ValuationRequests.typed(LocalTimestampProto(), _mbs_without_price(), PositionProto(),
                                [MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.MARKET_VALUE])
