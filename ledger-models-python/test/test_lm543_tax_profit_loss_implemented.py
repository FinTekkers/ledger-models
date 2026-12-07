"""LM-543: TAX_PROFIT_LOSS is implemented: true. Against the snapshot of
ledger-models-protos/catalog/measures.json on main at 80ffaf26, before LM-543
(test-fixtures/catalog/lm-543-before.json, a byte copy), only that one flag
differs, in every catalog copy; the formula and absent rules are unchanged;
and all five copies are the same bytes (one shared source).
"""
import copy
import json
from pathlib import Path

import lm551_undo
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE_PATH = REPO_ROOT / "test-fixtures" / "catalog" / "lm-543-before.json"
BEFORE = json.loads(BEFORE_PATH.read_text(encoding="utf-8"))
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
CATALOG_IDS = [str(p.relative_to(REPO_ROOT)) for p in CATALOGS]
NAME = "TAX_PROFIT_LOSS"


def _entry(catalog: dict, name: str = NAME) -> dict:
    matches = [m for m in catalog["measures"] if m["name"] == name]
    assert len(matches) == 1, (name, len(matches))
    return matches[0]


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


# ---------- the snapshot is main before the flip ----------

def test_snapshot_is_main_before_the_flip():
    assert _entry(BEFORE)["implemented"] is False
    # LM-551 appends YIELD_TO_WORST and YIELD_TO_NEXT_CALL; undone here.
    current = lm551_undo.undo_catalog(_load(CATALOGS[0]))
    assert [m["name"] for m in BEFORE["measures"]] == [m["name"] for m in current["measures"]]
    for old, new in zip(BEFORE["measures"], current["measures"]):
        if old["name"] != NAME:
            assert old == new, old["name"]
    assert {k: v for k, v in BEFORE.items() if k != "measures"} == {
        k: v for k, v in current.items() if k != "measures"}


# ---------- guardrail 3: only the implemented flag differs ----------

@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_only_the_implemented_flag_differs(path):
    current = lm551_undo.undo_catalog(_load(path))
    assert _entry(current)["implemented"] is True
    undone = copy.deepcopy(current)
    _entry(undone)["implemented"] = False
    assert undone == BEFORE
    # Key order too: json dicts compare unordered.
    assert json.dumps(undone) == json.dumps(BEFORE)


# ---------- metric 3: formula and absent rules unchanged ----------

@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_tax_profit_loss_formula_and_absent_rules_unchanged(path):
    entry, before = _entry(_load(path)), _entry(BEFORE)
    assert entry["formula"] == before["formula"]
    # The absent rules ("absent with an issue, never 0") live here.
    assert entry["model_assumptions"] == before["model_assumptions"]
    assert any("never 0" in a for a in entry["model_assumptions"])


# ---------- guardrail 4: one shared source ----------

def test_copies_are_byte_identical():
    golden = CATALOGS[0].read_bytes()
    for path in CATALOGS[1:]:
        assert path.read_bytes() == golden, path
