"""LM-584: Z_SPREAD = 36, G_SPREAD = 37 and CS01 = 38, and their catalog
entries (LM-585 merged first and took 35 for REALIZED_PROFIT_LOSS). ledger-models only carries the contract; valuation-service computes
the measures, so every entry is implemented: false.

- Metric 1: the three numbers; every value 1-35 keeps its number and name;
  31 maps to no name and stays reserved (LM-514 guards its reserved name).
- Metric 2: each entry once, applies_to exactly CORP_BOND, MUNI_BOND and
  AGENCY, implemented false, depends_on exactly DIRTY_PRICE and
  TREASURY_PRICES. model_assumptions state the callable rule and that
  CONVERTIBLE_BOND and COCO are unsupported in v1 (metric 5).
- Guardrails: all five catalog copies are byte-identical, BOND keeps
  requires: [] in hierarchy.json, wire-diff allows exactly the three values
  and rejects a new field on SecurityBasedCurveInput or BondInput or a
  renumbered MeasureProto value, and lm584_undo gives main back.

The parent-chain and measure_support checks are in
test/wrappers/models/security/test_measure_support.py.
"""
import hashlib
import importlib.util
import json
from pathlib import Path

import lm584_undo
import lm586_undo
import lm590_undo
import lm668_undo
import lm676_undo
import lm689_undo
import pytest
from google.protobuf import descriptor_pb2

from fintekkers.models.position import measure_pb2
from fintekkers.models.position.measure_pb2 import MeasureProto

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
SOURCE = PROTOS / "catalog" / "measures.json"
# Listed by name, never globbed: a missing copy fails.
MIRRORS = [
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOGS = [SOURCE, *MIRRORS]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]

NEW = {"Z_SPREAD": 36, "G_SPREAD": 37, "CS01": 38}
# Every MeasureProto value before LM-584, by number (31 is reserved).
EXISTING = {
    0: "UNKNOWN_MEASURE", 1: "DIRECTED_QUANTITY", 2: "MARKET_VALUE", 3: "UNADJUSTED_COST_BASIS",
    4: "ADJUSTED_COST_BASIS", 5: "CURRENT_YIELD", 7: "YIELD_TO_MATURITY", 8: "MACAULAY_DURATION",
    9: "PRESENT_VALUE", 10: "REAL_YIELD", 11: "INFLATION_ADJUSTED_PRINCIPAL", 12: "PRESENT_VALUE_CASHFLOWS",
    13: "DISCOUNT_MARGIN", 14: "SPREAD_DURATION", 15: "PAR_YIELD", 16: "SPOT_YIELD", 17: "FORWARD_YIELD",
    18: "PROFIT_LOSS", 19: "PROFIT_LOSS_PERCENT", 20: "ACCRUED_INTEREST", 21: "CONVEXITY", 22: "DIRTY_PRICE",
    23: "CLEAN_PRICE", 24: "MODIFIED_DURATION", 25: "DV01", 26: "DISCOUNT_YIELD", 27: "BOND_EQUIVALENT_YIELD",
    28: "REFERENCE_CPI", 29: "INDEX_RATIO", 30: "INFLATION_COMPENSATION", 32: "TAX_PROFIT_LOSS",
    33: "YIELD_TO_WORST", 34: "YIELD_TO_NEXT_CALL", 35: "REALIZED_PROFIT_LOSS",
}
LEAVES = ["CORP_BOND", "MUNI_BOND", "AGENCY"]
CATEGORY = {"Z_SPREAD": "yield", "G_SPREAD": "yield", "CS01": "risk"}
UNSUPPORTED = "CONVERTIBLE_BOND and COCO: unsupported in v1"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _entries(path: Path) -> dict:
    measures = json.loads(path.read_text())["measures"]
    return {name: [m for m in measures if m["name"] == name] for name in NEW}


# ---------- metric 1: the enum values ----------

def test_new_values_are_36_37_38():
    for name, number in NEW.items():
        assert MeasureProto.Value(name) == number, name
        assert MeasureProto.Name(number) == name


def test_existing_values_keep_number_and_name():
    current = {v.number: v.name for v in MeasureProto.DESCRIPTOR.values}
    assert {n: current[n] for n in EXISTING} == EXISTING
    # LM-590 appended WEIGHTED_AVERAGE_LIFE after these (lm590_undo), and
    # LM-668 MATURITY_PROFIT_LOSS and COUPON_INCOME (lm668_undo), LM-676
    # DIVIDEND_INCOME (lm676_undo), and LM-689 the option measures
    # (lm689_undo).
    later = {n for n, _ in lm590_undo.added_values(".fintekkers.models.position.MeasureProto")}
    later |= {n for n, _ in lm668_undo.added_values(".fintekkers.models.position.MeasureProto")}
    later |= {n for n, _ in lm676_undo.added_values(".fintekkers.models.position.MeasureProto")}
    later |= {n for n, _ in lm689_undo.added_values(".fintekkers.models.position.MeasureProto")}
    assert set(current) - later == set(EXISTING) | set(NEW.values())


def test_31_maps_to_no_name_and_stays_reserved():
    with pytest.raises(ValueError):
        MeasureProto.Name(31)
    assert MeasureProto.DESCRIPTOR.values_by_number.get(31) is None
    proto = descriptor_pb2.FileDescriptorProto.FromString(measure_pb2.DESCRIPTOR.serialized_pb)
    (enum,) = [e for e in proto.enum_type if e.name == "MeasureProto"]
    assert [(r.start, r.end) for r in enum.reserved_range] == [(31, 31)]


# ---------- metric 2 and 5: the catalog entries ----------

@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_entries(path):
    # LM-586 switches the three on; its own tests check implemented true.
    measures = lm586_undo.undo_catalog(json.loads(path.read_text()))["measures"]
    for name in NEW:
        entries = [m for m in measures if m["name"] == name]
        assert len(entries) == 1, name
        (entry,) = entries
        assert entry["enum_value"] == NEW[name], name
        assert entry["applies_to"] == LEAVES, name
        assert entry["implemented"] is False, name
        assert entry["computed_by"] == "valuation-service", name
        assert entry["depends_on"] == ["DIRTY_PRICE", "TREASURY_PRICES"], name
        assert entry["category"] == CATEGORY[name], name
        assert f"See MeasureProto.{name} in measure.proto (the spec)." in entry["formula"], name


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_entries_are_appended_last(path):
    # LM-590's later entry is undone first (lm590_undo).
    measures = lm590_undo.undo_catalog(json.loads(path.read_text()))["measures"]
    assert [(m["name"], m["enum_value"]) for m in measures[-3:]] == list(NEW.items())


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_model_assumptions_state_v1_scope_and_callable_rule(path):
    for name, (entry,) in _entries(path).items():
        assumptions = entry["model_assumptions"]
        assert UNSUPPORTED in assumptions, name
        assert any(a.startswith("Callable with an empty or make-whole-only call schedule: absent, with the error "
                                "CALLABLE_WITHOUT_SCHEDULE") for a in assumptions), name
        assert any("YTW workout flows" in a for a in assumptions), name
        assert not any("UNIMPLEMENTED" in a for a in assumptions), name


def test_model_assumptions_name_the_real_dependencies():
    entries = {name: e for name, (e,) in _entries(SOURCE).items()}
    assert any("YIELD_TO_WORST" in a for a in entries["G_SPREAD"]["model_assumptions"])
    assert entries["CS01"]["model_assumptions"][0].startswith("Uses Z_SPREAD")


# ---------- guardrails ----------

@pytest.mark.parametrize("path", MIRRORS, ids=CATALOG_IDS[1:])
def test_mirrors_are_byte_identical(path):
    assert path.read_bytes() == SOURCE.read_bytes()


def test_bond_keeps_requires_empty():
    hierarchy = json.loads((PROTOS / "hierarchy.json").read_text())
    entries = hierarchy["valuation_input_types"]["entries"]
    bond = [e for e in entries if e["node"] == "BOND" and "coupon_types" not in e]
    assert bond == [{"node": "BOND", "input_type": "bond", "requires": []}]


def test_undo_gives_main_measure_proto():
    undone = lm584_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == lm584_undo.BEFORE["main_measure_proto_sha256"]
    assert lm584_undo.undo_proto(undone) == undone


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm584_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == lm584_undo.BEFORE["main_catalog_canonical_sha256"]
    assert lm584_undo.undo_catalog(undone) == undone


# ---------- guardrail 1: wire-diff allows exactly the three values ----------

MEASURE = ".fintekkers.models.position.MeasureProto"
VALUATION = ".fintekkers.requests.valuation"


def _allowed(key: str, old, new) -> bool:
    return any(rule(key, old, new, {}) for rule in wire_diff.ALLOWED)


def test_wire_diff_rule_is_exactly_the_three_values():
    assert wire_diff.lm584 in wire_diff.ALLOWED
    assert wire_diff.LM584 == {f"value {MEASURE} = {n}": name for name, n in NEW.items()}
    for key, name in wire_diff.LM584.items():
        assert wire_diff.lm584(key, None, name, {}), key


def test_wire_diff_rejects_a_new_curve_or_bond_input_field():
    decimal = ".fintekkers.models.util.DecimalValueProto"
    assert not _allowed(f"field {VALUATION}.SecurityBasedCurveInput = 4", None, f"{decimal} spread")
    assert not _allowed(f"field {VALUATION}.SecurityCurvePoint = 3", None, f"{decimal} dirty_price")
    assert not _allowed(f"field {VALUATION}.BondInput = 11", None, f"{VALUATION}.SecurityBasedCurveInput curve")


def test_wire_diff_rejects_a_renumbered_value():
    # Z_SPREAD at 39 instead of 36, G_SPREAD on REALIZED_PROFIT_LOSS's 35,
    # and DV01 moved off 25.
    assert not _allowed(f"value {MEASURE} = 39", None, "Z_SPREAD")
    assert not _allowed(f"value {MEASURE} = 35", None, "G_SPREAD")
    assert not _allowed(f"value {MEASURE} = 35", "REALIZED_PROFIT_LOSS", "Z_SPREAD")
    assert not _allowed(f"value {MEASURE} = 25", "DV01", None)
    assert not _allowed(f"value {MEASURE} = 25", "DV01", "Z_SPREAD")
    # 31 stays reserved: never a value again.
    assert not _allowed(f"value {MEASURE} = 31", None, "Z_SPREAD")
    for key, name in wire_diff.LM584.items():
        assert not wire_diff.lm584(key, name, name, {}), key
        assert not wire_diff.lm584(key, name, None, {}), key
