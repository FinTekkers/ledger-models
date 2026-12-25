"""LM-521: measure_support follows catalog/measures.json applies_to,
implemented and (LM-595) not_implemented_for for every measure, the same rule
as Rust. The expected status is
derived here from ledger-models-protos' catalog and hierarchy.json, never from
a list in code."""

import json
from pathlib import Path
from typing import Set

import lm540_undo
import lm551_undo
import lm584_undo
import lm590_undo
import lm668_undo
import lm676_undo
import lm689_undo
import lm585_undo
import lm586_undo
import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto
from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.wrappers.models.errors import InvalidRegistryError, ModelValidationError
from fintekkers.wrappers.models.security.measure_support import (
    REASON_NOT_APPLICABLE,
    REASON_NOT_IMPLEMENTED,
    MeasureSupport,
    _measure_support_in,
    measure_support,
)
from fintekkers.wrappers.models.security.product_inputs import _measures_for_input_type_in, _shipped_measures


def _protos() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "ledger-models-protos" / "hierarchy.json").exists():
            return parent / "ledger-models-protos"
    raise FileNotFoundError("ledger-models-protos/ not found above this test")


def _read(relative: str) -> dict:
    with (_protos() / relative).open(encoding="utf-8") as f:
        return json.load(f)


def _pre_lm586_measures() -> list:
    """The catalog before LM-586 switched on the credit spreads and MBS risk."""
    return lm586_undo.undo_catalog(_read("catalog/measures.json"))["measures"]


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
        implemented = m["implemented"] and not any(n in covering for n in m.get("not_implemented_for", []))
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
LM551_ADDED = {name for _, name in lm551_undo.added_values(".fintekkers.models.position.MeasureProto")}
LM585_ADDED = {lm585_undo.NAME}
LM584_ADDED = {name for _, name in lm584_undo.added_values(".fintekkers.models.position.MeasureProto")}
LM590_ADDED = {name for _, name in lm590_undo.added_values(".fintekkers.models.position.MeasureProto")}
LM668_ADDED = {name for _, name in lm668_undo.added_values(".fintekkers.models.position.MeasureProto")}
LM676_ADDED = {name for _, name in lm676_undo.added_values(".fintekkers.models.position.MeasureProto")}
LM689_ADDED = {name for _, name in lm689_undo.added_values(".fintekkers.models.position.MeasureProto")}
# LM-604 narrows mbs to MARKET_VALUE and YIELD_TO_MATURITY: these 9 no longer
# reach MORTGAGE_BACKED. Listed by name, never derived from the catalog.
LM604_NOT_APPLICABLE_FOR_MBS = (
    "CURRENT_YIELD", "MACAULAY_DURATION", "PRESENT_VALUE", "PRESENT_VALUE_CASHFLOWS", "ACCRUED_INTEREST",
    "CONVEXITY", "DIRTY_PRICE", "MODIFIED_DURATION", "DV01",
)
# LM-595 lists MBS on these 3 again, with not_implemented_for MORTGAGE_BACKED:
# they answer NOT_IMPLEMENTED for MBS until the MBS engine computes them.
LM595_NOT_IMPLEMENTED_FOR_MBS = ("MODIFIED_DURATION", "CONVEXITY", "DV01")
# LM-635 lists MBS on PRESENT_VALUE_CASHFLOWS again: valuation-service VS-251
# returns the projected pool schedule, so it answers SUPPORTED.
LM635_SUPPORTED_FOR_MBS = ("PRESENT_VALUE_CASHFLOWS",)


def test_pre_lm529_answers_are_unchanged():
    snapshot = LM529_BEFORE["measure_support"]
    assert len(snapshot) == 28 and "AGENCY" not in snapshot
    for product, row in snapshot.items():
        # LM-540 adds TAX_PROFIT_LOSS, LM-551 YIELD_TO_WORST and
        # YIELD_TO_NEXT_CALL, LM-585 REALIZED_PROFIT_LOSS, LM-584 Z_SPREAD,
        # G_SPREAD and CS01, LM-590 WEIGHTED_AVERAGE_LIFE, LM-668
        # MATURITY_PROFIT_LOSS and COUPON_INCOME, LM-676 DIVIDEND_INCOME and
        # LM-689 the option measures after the snapshot; tested below (LM-590: test_lm590_mbs_input.py;
        # LM-668: test_lm668_maturity_coupon_income.py).
        assert set(row) == (set(MeasureProto.keys()) - LM540_ADDED - LM551_ADDED - LM585_ADDED - LM584_ADDED
                            - LM590_ADDED - LM668_ADDED - LM676_ADDED - LM689_ADDED), product
        for name, expected in row.items():
            if name == "ADJUSTED_COST_BASIS" and product in LM536_ACB_LEAVES:
                continue
            # VS-232: ADJUSTED_COST_BASIS applies to MBS (tested below).
            if name == "ADJUSTED_COST_BASIS" and product == "MORTGAGE_BACKED":
                continue
            if product == "MORTGAGE_BACKED" and name in LM604_NOT_APPLICABLE_FOR_MBS:
                continue
            # 20 Dec P&L revert: MBS dropped from PROFIT_LOSS and
            # PROFIT_LOSS_PERCENT, as LM-604 did (test_pnl_computed_by_revert.py).
            if product == "MORTGAGE_BACKED" and name in ("PROFIT_LOSS", "PROFIT_LOSS_PERCENT"):
                continue
            actual = measure_support(MeasureProto.Value(name), ProductTypeProto.Value(product))
            assert actual.value == expected, (product, name)


def test_lm604_mbs_answers_are_not_applicable():
    for name in LM604_NOT_APPLICABLE_FOR_MBS:
        assert LM529_BEFORE["measure_support"]["MORTGAGE_BACKED"][name] == MeasureSupport.SUPPORTED.value, name
        actual = measure_support(MeasureProto.Value(name), ProductTypeProto.MORTGAGE_BACKED)
        # LM-595 flips its 3 from NOT_APPLICABLE to NOT_IMPLEMENTED, and
        # LM-586 (owner ruling, 21 Dec) to SUPPORTED. LM-635 flips
        # PRESENT_VALUE_CASHFLOWS to SUPPORTED (tested below).
        expected = (MeasureSupport.SUPPORTED if name in LM595_NOT_IMPLEMENTED_FOR_MBS + LM635_SUPPORTED_FOR_MBS
                    else MeasureSupport.NOT_APPLICABLE)
        assert actual is expected, name
    for name in ("MARKET_VALUE", "YIELD_TO_MATURITY"):
        actual = measure_support(MeasureProto.Value(name), ProductTypeProto.MORTGAGE_BACKED)
        assert actual is MeasureSupport.SUPPORTED, name


def test_lm536_leaves_now_support_adjusted_cost_basis():
    for product in LM536_ACB_LEAVES:
        actual = measure_support(MeasureProto.Value("ADJUSTED_COST_BASIS"), ProductTypeProto.Value(product))
        assert actual == MeasureSupport.SUPPORTED, product


def test_vs232_mbs_supports_adjusted_cost_basis():
    actual = measure_support(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.MORTGAGE_BACKED)
    assert actual is MeasureSupport.SUPPORTED


def test_lm635_mbs_supports_present_value_cashflows():
    actual = measure_support(MeasureProto.PRESENT_VALUE_CASHFLOWS, ProductTypeProto.MORTGAGE_BACKED)
    assert actual is MeasureSupport.SUPPORTED


# ---------- LM-540 / LM-543: TAX_PROFIT_LOSS follows ADJUSTED_COST_BASIS ----------

def test_tax_profit_loss_is_measure_proto_32():
    assert MeasureProto.TAX_PROFIT_LOSS == 32


# LM-543: the outcome's product types, written out (never read from
# ADJUSTED_COST_BASIS applies_to): fixed coupon bonds, TIPS, TREASURY_FRN,
# TBILL, STRIPS and equities. SOFR and FED_FUNDS FRNs are CORP_BOND or AGENCY.
TAX_PROFIT_LOSS_LEAVES = {
    "TREASURY_NOTE", "TREASURY_BOND", "SOVEREIGN_BOND", "CORP_BOND", "AGENCY", "MUNI_BOND", "TIPS",
    "TREASURY_FRN", "TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF"}


def _leaves() -> Set[str]:
    types = _read("hierarchy.json")["product_types"]
    parents = {t.get("parent") for t in types.values()}
    return {name for name in types if name not in parents and name in ProductTypeProto.keys()}


def _status(measure: int, product: int):
    """The MeasureSupport, or the violated fields of the ModelValidationError."""
    try:
        return measure_support(measure, product)
    except ModelValidationError as e:
        return [v.field for v in e.violations]


def test_tax_profit_loss_matches_adjusted_cost_basis():
    """LM-543 metric 1: over every ProductTypeProto, TAX_PROFIT_LOSS is
    SUPPORTED exactly where ADJUSTED_COST_BASIS is; a non-leaf gives the same
    product_type error for both. VS-232 later added MORTGAGE_BACKED to
    ADJUSTED_COST_BASIS only, so MBS is the one exception."""
    leaves = _leaves()
    looped = 0
    supported = set()
    for name in ProductTypeProto.keys():
        product = ProductTypeProto.Value(name)
        acb = _status(MeasureProto.ADJUSTED_COST_BASIS, product)
        actual = _status(MeasureProto.TAX_PROFIT_LOSS, product)
        if name == "MORTGAGE_BACKED":
            assert acb is MeasureSupport.SUPPORTED and actual is MeasureSupport.NOT_APPLICABLE
        elif name in leaves:
            assert isinstance(actual, MeasureSupport), name
            assert (actual is MeasureSupport.SUPPORTED) == (acb is MeasureSupport.SUPPORTED), name
            if actual is MeasureSupport.SUPPORTED:
                supported.add(name)
        else:
            assert actual == acb == ["product_type"], name
        looped += 1
    assert looped == len(ProductTypeProto.keys()) > len(leaves) > 0
    assert supported


def test_tax_profit_loss_supported_on_listed_types_only():
    """LM-543 metric 2: SUPPORTED on exactly the listed leaves, NOT_APPLICABLE
    on every other leaf, a product_type error on every non-leaf."""
    leaves = _leaves()
    assert TAX_PROFIT_LOSS_LEAVES <= leaves
    supported = set()
    for name in ProductTypeProto.keys():
        actual = _status(MeasureProto.TAX_PROFIT_LOSS, ProductTypeProto.Value(name))
        if name not in leaves:
            assert actual == ["product_type"], name
        elif name in TAX_PROFIT_LOSS_LEAVES:
            assert actual is MeasureSupport.SUPPORTED, name
            supported.add(name)
        else:
            assert actual is MeasureSupport.NOT_APPLICABLE, name
    assert supported == TAX_PROFIT_LOSS_LEAVES


# ---------- LM-551: YIELD_TO_WORST (33) and YIELD_TO_NEXT_CALL (34) ----------

CREDIT_BOND_LEAVES = {"CORP_BOND", "MUNI_BOND", "AGENCY"}


@pytest.mark.parametrize("name, number", [("YIELD_TO_WORST", 33), ("YIELD_TO_NEXT_CALL", 34)])
def test_call_yield_measures_supported_for_credit_bond(name, number):
    """LM-551 metric 1: the catalog lists the measure for CREDIT_BOND,
    implemented; measure_support answers SUPPORTED on every CREDIT_BOND leaf
    and NOT_APPLICABLE on every other leaf."""
    assert MeasureProto.Value(name) == number
    entries = [m for m in _read("catalog/measures.json")["measures"] if m["name"] == name]
    assert len(entries) == 1
    assert entries[0]["enum_value"] == number
    assert entries[0]["applies_to"] == ["CREDIT_BOND"]
    assert entries[0]["implemented"] is True
    leaves = _leaves()
    credit = {leaf for leaf in leaves if "CREDIT_BOND" in _lineage(leaf)}
    assert credit == CREDIT_BOND_LEAVES
    for leaf in leaves:
        actual = measure_support(number, ProductTypeProto.Value(leaf))
        expected = MeasureSupport.SUPPORTED if leaf in credit else MeasureSupport.NOT_APPLICABLE
        assert actual is expected, (name, leaf)


# ---------- LM-585, LM-622: REALIZED_PROFIT_LOSS, implemented by ledger-service ----------

def test_realized_profit_loss_supported_where_profit_loss_applies():
    """SUPPORTED on every leaf PROFIT_LOSS applies to (LM-622: implemented,
    computed by ledger-service), NOT_APPLICABLE on every other leaf, a
    product_type error on every non-leaf."""
    leaves = _leaves()
    supported = set()
    for name in ProductTypeProto.keys():
        product = ProductTypeProto.Value(name)
        actual = _status(MeasureProto.Value("REALIZED_PROFIT_LOSS"), product)
        if name not in leaves:
            assert actual == ["product_type"], name
        elif _status(MeasureProto.PROFIT_LOSS, product) is MeasureSupport.SUPPORTED:
            assert actual is MeasureSupport.SUPPORTED, name
            supported.add(name)
        else:
            assert actual is MeasureSupport.NOT_APPLICABLE, name
    assert supported


# ---------- LM-584: Z_SPREAD (36), G_SPREAD (37) and CS01 (38) ----------

CREDIT_SPREADS = {"Z_SPREAD": 36, "G_SPREAD": 37, "CS01": 38}
CREDIT_SPREAD_LEAVES = ["CORP_BOND", "MUNI_BOND", "AGENCY"]
UNSUPPORTED_IN_V1 = ("CONVERTIBLE_BOND", "COCO")


@pytest.mark.parametrize("name, number", CREDIT_SPREADS.items())
def test_credit_spreads_skip_convertibles_and_cocos(name, number):
    """LM-584 metric 3: the catalog entry covers neither CONVERTIBLE_BOND nor
    COCO through the hierarchy parent chain. Each lineage holds CREDIT_BOND
    and BOND, so applies_to: ["CREDIT_BOND"] would fail here."""
    (entry,) = [m for m in _read("catalog/measures.json")["measures"] if m["name"] == name]
    assert entry["enum_value"] == number
    for leaf in UNSUPPORTED_IN_V1:
        chain = _lineage(leaf)
        assert {leaf, "CREDIT_BOND", "BOND"} <= chain, leaf
        assert not set(entry["applies_to"]) & chain, (name, leaf)


@pytest.mark.parametrize("name, number", CREDIT_SPREADS.items())
def test_credit_spreads_not_implemented_on_the_three_leaves(name, number):
    """LM-584: listed for CORP_BOND, MUNI_BOND and AGENCY with implemented
    false, so measure_support answers NOT_IMPLEMENTED there and
    NOT_APPLICABLE on every other leaf. Checked on the catalog as LM-584 left
    it: LM-586 switches them on."""
    assert MeasureProto.Value(name) == number
    measures = _pre_lm586_measures()
    for leaf in _leaves():
        actual = _measure_support_in(measures, number, ProductTypeProto.Value(leaf))
        expected = MeasureSupport.NOT_IMPLEMENTED if leaf in CREDIT_SPREAD_LEAVES else MeasureSupport.NOT_APPLICABLE
        assert actual is expected, (name, leaf)


# ---------- LM-595: WEIGHTED_AVERAGE_LIFE and the MBS risk measures ----------

def test_lm595_wal_and_mbs_risk_statuses():
    # The catalog as LM-595 left it: LM-586 switches MBS on.
    measures = _pre_lm586_measures()
    wal = MeasureProto.WEIGHTED_AVERAGE_LIFE
    assert _measure_support_in(measures, wal, ProductTypeProto.MORTGAGE_BACKED) is MeasureSupport.NOT_IMPLEMENTED
    assert _measure_support_in(measures, wal, ProductTypeProto.TREASURY_NOTE) is MeasureSupport.NOT_APPLICABLE
    for name in LM595_NOT_IMPLEMENTED_FOR_MBS:
        measure = MeasureProto.Value(name)
        assert _measure_support_in(measures, measure, ProductTypeProto.MORTGAGE_BACKED) \
            is MeasureSupport.NOT_IMPLEMENTED, name
        assert _measure_support_in(measures, measure, ProductTypeProto.TREASURY_NOTE) is MeasureSupport.SUPPORTED, name


def test_lm595_mbs_input_type_measures_unchanged():
    expected = _read("../test-fixtures/catalog/measures-for-input-type.json")["input_types"]["mbs"]
    actual = [MeasureProto.Name(m) for m in _measures_for_input_type_in(_shipped_measures(), "mbs")]
    assert actual == expected


def _with_not_implemented_for(name: str, value) -> list:
    measures = json.loads(json.dumps(_shipped_measures()))
    (entry,) = [m for m in measures if m["name"] == name]
    entry["not_implemented_for"] = value
    return measures


@pytest.mark.parametrize("name, value", [
    ("DV01", "MORTGAGE_BACKED"),                       # not a list
    ("WEIGHTED_AVERAGE_LIFE", ["TREASURY_NOTE"]),      # not covered by applies_to
])
def test_lm595_malformed_not_implemented_for_is_a_registry_error(name, value):
    measures = _with_not_implemented_for(name, value)
    for product in (ProductTypeProto.MORTGAGE_BACKED, ProductTypeProto.TREASURY_NOTE):
        with pytest.raises(InvalidRegistryError):
            _measure_support_in(measures, MeasureProto.Value(name), product)
    with pytest.raises(InvalidRegistryError):
        _measures_for_input_type_in(measures, "mbs")


# ---------- LM-676: DIVIDEND_INCOME (42) ----------

def test_lm676_dividend_income_is_42_and_not_implemented_on_stock():
    """LM-676 metric 3: DIVIDEND_INCOME = 42 is in the catalog, implemented
    false (ledger-service computes it), so a service that asks for it on a
    stock gets NOT_IMPLEMENTED, and NOT_APPLICABLE on a bond."""
    assert MeasureProto.Value("DIVIDEND_INCOME") == 42
    catalog = _read("catalog/measures.json")
    (entry,) = [m for m in catalog["measures"] if m["name"] == "DIVIDEND_INCOME"]
    assert (entry["enum_value"], entry["computed_by"], entry["implemented"]) == (42, "ledger-service", False)
    for stock in ("COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF"):
        assert measure_support(MeasureProto.Value("DIVIDEND_INCOME"), ProductTypeProto.Value(stock)) \
            == MeasureSupport.NOT_IMPLEMENTED, stock
    assert measure_support(MeasureProto.Value("DIVIDEND_INCOME"), ProductTypeProto.Value("TBILL")) \
        == MeasureSupport.NOT_APPLICABLE
