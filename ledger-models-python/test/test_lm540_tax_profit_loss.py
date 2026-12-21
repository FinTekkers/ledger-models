"""LM-540: MeasureProto.TAX_PROFIT_LOSS = 32, tax P&L against the adjusted
basis. Every catalog copy carries one identical entry, implemented true since
LM-543, with ADJUSTED_COST_BASIS's applies_to; the PROFIT_LOSS and
TAX_PROFIT_LOSS comments name each other and state their accrued-interest
treatment; both carry the 90 / 95 / 93 worked example. wire-diff.py allows exactly value 32, and undoing
LM-540 (lm540_undo) gives back main's measure.proto and catalogs byte for byte.

Comment checks are block-scoped: only the `//` lines directly above the enum
line count.
"""
import hashlib
import importlib.util
import json
import re
from pathlib import Path

import acb_mbs_undo
import lm540_undo
import lm581_undo
import pytest

from fintekkers.models.position.measure_pb2 import MeasureProto

REPO_ROOT = Path(__file__).resolve().parents[2]
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
BEFORE = lm540_undo.BEFORE
NAME = "TAX_PROFIT_LOSS"
MEASURE = ".fintekkers.models.position.MeasureProto"

_spec = importlib.util.spec_from_file_location("wire_diff", REPO_ROOT / "scripts" / "checks" / "wire-diff.py")
wire_diff = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wire_diff)


def _entry(path: Path, name: str = NAME) -> dict:
    matches = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(matches) == 1, (path, name, len(matches))
    return matches[0]


def _block(name: str) -> str:
    # LM-581's later settlement-lag text is undone first.
    return lm540_undo.block(lm581_undo.undo_proto(MEASURE_PROTO.read_text()), name)


def _comment(name: str) -> str:
    """The comment above `name`, markers dropped and joined into one line, so
    a sentence may wrap."""
    lines = _block(name).splitlines()[:-1]
    return " ".join(re.sub(r"^\s*//\s*", "", line) for line in lines if line.strip() != "//")


# ---------- metric 1: the generated constant ----------

def test_generated_constant_is_32():
    assert MeasureProto.TAX_PROFIT_LOSS == 32
    assert "  TAX_PROFIT_LOSS = 32;\n" in _block(NAME)


# ---------- metric 2: one identical catalog entry everywhere ----------

def test_every_catalog_copy_has_the_identical_entry():
    entries = [_entry(path) for path in CATALOGS]
    assert all(e == entries[0] for e in entries[1:])


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_entry_is_32_with_acb_applies_to(path):
    entry = _entry(path)
    assert entry["enum_value"] == 32
    # LM-543 flipped this from False.
    assert entry["implemented"] is True
    assert entry["computed_by"] == "valuation-service"
    # VS-232 later added MORTGAGE_BACKED to ADJUSTED_COST_BASIS only.
    acb = acb_mbs_undo.undo_catalog(json.loads(path.read_text()))
    (acb_entry,) = [m for m in acb["measures"] if m["name"] == "ADJUSTED_COST_BASIS"]
    assert entry["applies_to"] == acb_entry["applies_to"]
    assert entry["applies_to"], "empty applies_to"
    for key in ("description", "formula", "units", "model_assumptions", "depends_on"):
        assert entry[key], key


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_description_names_every_input(path):
    description = _entry(path)["description"]
    for needed in ("CostBasisInput", "elections", "CPI-U", "fixings", "security terms", "clean price"):
        assert needed in description, needed


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_depends_on_covers_acb_and_clean_price(path):
    depends_on = set(_entry(path)["depends_on"])
    acb = set(_entry(path, "ADJUSTED_COST_BASIS")["depends_on"])
    assert depends_on >= acb | {"ADJUSTED_COST_BASIS", "CLEAN_PRICE"}


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_entry_states_accrued_exclusion_and_absent_never_zero(path):
    text = " ".join(_entry(path)["model_assumptions"])
    assert "Accrued interest is excluded on both sides" in text
    assert "never 0" in text
    assert "unrealised only" in text


# ---------- metric 3: each comment names the other ----------

def test_tax_profit_loss_comment_names_profit_loss_and_excludes_accrued():
    comment = _comment(NAME)
    # PROFIT_LOSS itself, never PROFIT_LOSS_PERCENT or TAX_PROFIT_LOSS.
    assert re.search(r"(?<![A-Z_])PROFIT_LOSS\b(?!_)", comment)
    assert "Tax P&L against the adjusted basis" in comment
    assert "basic P&L against what was paid" in comment
    assert "excluded on both sides" in comment
    assert "never 0" in comment
    assert "unrealised only" in comment


def test_profit_loss_comment_names_tax_profit_loss_and_includes_accrued():
    comment = _comment("PROFIT_LOSS")
    assert re.search(r"\bTAX_PROFIT_LOSS\b", comment)
    assert "Basic P&L against what was paid" in comment
    assert "Tax P&L against the adjusted basis" in comment
    assert "included on both sides" in comment


# ---------- metric 5: the worked example ----------

EXAMPLE = ("bought at 90", "now 95 clean", "ACB 93", "TAX_PROFIT_LOSS = 95 - 93 = +2 per 100")


def test_proto_block_carries_the_worked_example():
    comment = _comment(NAME)
    for part in EXAMPLE:
        assert part in comment, part


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_catalog_carries_the_worked_example(path):
    examples = [a for a in _entry(path)["model_assumptions"] if a.startswith("Example:")]
    assert len(examples) == 1
    for part in EXAMPLE:
        assert part in examples[0], part


# ---------- guardrails 1 and 4: additive only, one value ----------

def _key(number: int) -> str:
    return f"value {MEASURE} = {number}"


def test_wire_diff_allows_exactly_the_addition():
    assert lm540_undo.added_values(MEASURE) == {(32, NAME)}
    assert [v["enum"] for v in lm540_undo.ADDED] == [MEASURE]
    assert wire_diff.lm540(_key(32), None, NAME, {})
    assert wire_diff.lm540 in wire_diff.ALLOWED


def test_wire_diff_rejects_another_number_name_enum_or_field():
    assert not wire_diff.lm540(_key(31), None, NAME, {})
    assert not wire_diff.lm540(_key(33), None, NAME, {})
    assert not wire_diff.lm540(_key(32), None, "TAX_PROFIT_LOSS_PERCENT", {})
    assert not wire_diff.lm540("value .fintekkers.models.security.ProductTypeProto = 32", None, NAME, {})
    assert not wire_diff.lm540(
        "field .fintekkers.requests.valuation.CostBasisInput = 3", None, "TaxLotProto sale_lots", {})


def test_wire_diff_rejects_a_rename_or_removal():
    assert not wire_diff.lm540(_key(18), "PROFIT_LOSS", NAME, {})
    assert not wire_diff.lm540(_key(32), NAME, None, {})
    assert not wire_diff.lm540(_key(4), "ADJUSTED_COST_BASIS", None, {})


# ---------- guardrail 2: PROFIT_LOSS and ADJUSTED_COST_BASIS keep their text ----------

def test_profit_loss_block_gains_only_the_two_lines():
    old = BEFORE["profit_loss_block"].splitlines(keepends=True)
    new = _block("PROFIT_LOSS").splitlines(keepends=True)
    assert len(new) == len(old) + 2
    rest = iter(new)
    assert all(line in rest for line in old), "a line from main is missing or out of order"
    added = list(new)
    for line in old:
        added.remove(line)
    assert added == [
        "  // Basic P&L against what was paid. Tax P&L against the adjusted basis is\n",
        "  //   TAX_PROFIT_LOSS. Accrued interest is included on both sides.\n",
    ]
    # Restates the existing rule: main's block already says it (TIPS).
    assert "  //   Accrued interest is included on both sides.\n" in old


def test_undo_gives_main_measure_proto():
    undone = lm540_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm540_undo.undo_catalog(json.loads(path.read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"]


def test_undo_leaves_text_without_lm540_unchanged():
    undone = lm540_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm540_undo.undo_proto(undone) == undone
