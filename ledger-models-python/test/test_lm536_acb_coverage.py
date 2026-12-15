"""LM-536: ADJUSTED_COST_BASIS covers TBILL, STRIPS, SOFR / FED_FUNDS FRNs and
equities. Every catalog copy lists the new products and names the SOFR and
FED_FUNDS FRN assumptions; the old "other indices" line is gone from all of
them. FED_FUNDS_SERIES sits in hierarchy.json next to SOFR_SERIES. Swapping the
LM-536 text back (lm536_undo) gives main's measure.proto and catalogs byte for
byte, and election fields 10-12 keep main's lines exactly.

The proto comment checks (block-scoped) live in
scripts/checks/lm536-proto-comments.sh.
"""
import hashlib
import json
import re
from pathlib import Path

import lm529_undo
import lm536_undo
import lm562_undo
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE_PROTO = PROTOS / "fintekkers" / "models" / "position" / "measure.proto"
ELECTIONS_PROTO = PROTOS / "fintekkers" / "models" / "portfolio" / "amortisation_elections.proto"
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm536_undo.BEFORE

NEW_PRODUCTS = ["TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF"]
# SOFR and FED_FUNDS FRNs are CORP_BOND or AGENCY with frn_extension: no FRN
# product type per index exists.
FRN_CARRIERS = ["CORP_BOND", "AGENCY"]
REMOVED = "not defined yet"


def _entry(path: Path) -> dict:
    return next(m for m in json.loads(path.read_text())["measures"] if m["name"] == "ADJUSTED_COST_BASIS")


# ---------- metric 2: applies_to and the named FRN assumptions ----------

@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_applies_to_lists_the_new_products_and_frn_carriers(path):
    applies_to = _entry(path)["applies_to"]
    for product in NEW_PRODUCTS + FRN_CARRIERS:
        assert applies_to.count(product) == 1, (product, applies_to)


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
@pytest.mark.parametrize("prefix", ["SOFR FRN (", "FED_FUNDS FRN ("])
def test_named_frn_assumption_is_present(path, prefix):
    assumptions = _entry(path)["model_assumptions"]
    assert [a for a in assumptions if a.startswith(prefix)], prefix


# ---------- metric 1: the "other indices" line is gone everywhere ----------

def test_other_indices_line_is_gone_from_measure_proto():
    assert "Other indices (e.g. SOFR): not defined yet" not in MEASURE_PROTO.read_text()


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_other_indices_line_is_gone_from_catalog(path):
    text = path.read_text()
    assert "other indices (e.g. SOFR): not defined yet" not in text
    assert "Other indices (e.g. SOFR): not defined yet" not in text
    assert REMOVED not in json.dumps(_entry(path))


# ---------- metric 5: the FED_FUNDS_SERIES leaf ----------

def test_fed_funds_series_leaf_is_placed_next_to_sofr_series():
    hierarchy = json.loads((PROTOS / "hierarchy.json").read_text())
    leaf = hierarchy["product_types"]["FED_FUNDS_SERIES"]
    assert leaf["status"] == "active"
    assert (leaf["parent"], leaf["asset_class"], leaf["instrument_type"]) == ("INDEX", "RATES", "REFERENCE_INDEX")
    assert hierarchy["default_price_types"]["FED_FUNDS_SERIES"] == "RATE"
    assert "FED_FUNDS_SERIES" not in hierarchy["default_day_count"]


# ---------- guardrail 4: existing ACB rules keep their text ----------

def test_undo_gives_main_measure_proto():
    undone = lm536_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm536_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


def test_undo_through_lm529_still_strips_lm536_first():
    text = MEASURE_PROTO.read_text()
    assert lm529_undo.undo_proto(text) == lm529_undo.undo_proto(lm536_undo.undo_proto(text))


def test_every_line_of_mains_block_is_kept_in_order_except_the_replaced_ones():
    """Only additions, plus the replaced "other indices" line and the extended
    applicability line."""
    replaced = {"  //   Other indices (e.g. SOFR): not defined yet.\n",
                "  //   AGENCY, MUNI_BOND, TIPS, TREASURY_FRN.\n"}
    old = [line for line in BEFORE["measure_proto_block"].splitlines(keepends=True) if line not in replaced]
    assert len(old) == len(BEFORE["measure_proto_block"].splitlines()) - len(replaced)
    # LM-562 rewrote the deflation-floor line; swap it back first.
    rest = iter(lm536_undo.block(lm562_undo.undo_proto(MEASURE_PROTO.read_text())).splitlines(keepends=True))
    assert all(line in rest for line in old)


# ---------- guardrail 1: election fields 10-12 keep their lines ----------

@pytest.mark.parametrize("number", ["10", "11", "12"])
def test_election_field_line_is_byte_identical(number):
    lines = [line for line in ELECTIONS_PROTO.read_text().splitlines(keepends=True)
             if re.search(rf"= {number};", line)]
    assert lines == [BEFORE["election_field_lines"][number]]
