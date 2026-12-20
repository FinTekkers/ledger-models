"""UNADJUSTED_COST_BASIS is derived from the open lots when no input price is
sent (LM-572).

measure.proto, all five measures.json copies and the ADR entry state one
rule: sum(open_quantity_i*price_i)/sum(open_quantity_i) over the open lots,
by the shared weighted-average helper at 12 dp, half-even; the input price
wins when both are sent; and name the two requests that still fail.

lm519_undo swaps the MARKET_VALUE, UNADJUSTED_COST_BASIS, PROFIT_LOSS and
PROFIT_LOSS_PERCENT texts back wholesale, so older freeze tests cannot see an
edit to them. test-fixtures/catalog/lm-572-before.json freezes the three
other than UNADJUSTED_COST_BASIS as main left them (2c95c0f3). The next item
that edits one of those blocks updates that snapshot or undoes its edit
before comparing.

Comments are found by the name they document, never by line number.
"""
import hashlib
import json
import re
import subprocess
from pathlib import Path

import lm572_undo
import lm581_undo
import pytest

from lm519_undo import block

REPO_ROOT = Path(__file__).resolve().parents[3]
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
CATALOGS = {
    "protos": REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    "java": REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    "python": REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    "rust": REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
    "javascript": REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
}
ADR = REPO_ROOT / "docs" / "adr" / "measure_semantics_and_purchase_price.md"
BEFORE_PATH = REPO_ROOT / "test-fixtures" / "catalog" / "lm-572-before.json"
# A missing file fails at import: never skipped.
BEFORE = json.loads(BEFORE_PATH.read_text())
NAME = "UNADJUSTED_COST_BASIS"
SOURCES = ["proto", *CATALOGS, "adr"]

RULE = [
    "sum(open_quantity_i*price_i)/sum(open_quantity_i)",
    "weighted-average helper",
    "12 dp, half-even",
    "input price wins",
]
FAILS = [
    "Neither lots nor an input price",
    "typed input error, never a divide-by-zero",
    "sum to zero quantity",
]
# Lower-cased: it starts a sentence in some sources.
NO_POSITIVE_LOT = "no open lot with open_quantity > 0"
RAISED_BY = "the valuation request turns that into a typed input error"
PNL = "PROFIT_LOSS for Bond, TIPS and FRN"

# Files this item may change (R5): text, catalogs, ADR, regenerated bindings,
# and its own test and snapshot.
ALLOWED = {
    "ledger-models-protos/fintekkers/models/position/measure.proto",
    *(str(path.relative_to(REPO_ROOT)) for path in CATALOGS.values()),
    "docs/adr/measure_semantics_and_purchase_price.md",
    "ledger-models-java/generated-src/main/java/fintekkers/models/position/MeasureProto.java",
    "ledger-models-rust/fintekkers.models.position.rs",
    "ledger-models-rust/ledger_models_file_descriptor_set_v_todo.bin",
    "ledger-models-python/test/requests/test_lm572_ucb_from_lots.py",
    "test-fixtures/catalog/lm-572-before.json",
    # The undo layer for earlier items' freeze tests, and the chain heads
    # that apply it first.
    "ledger-models-python/test/lm572_undo.py",
    "ledger-models-python/test/lm560_undo.py",
    "ledger-models-python/test/lm569_undo.py",
}


def _prose(text: str) -> str:
    """Comment markers dropped, whitespace collapsed."""
    return " ".join(text.replace("//", " ").split())


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, name
    return entries[0]


def _adr_entry() -> str:
    """The ADR's UNADJUSTED_COST_BASIS section, up to the next heading."""
    text = ADR.read_text()
    heading = "#### UNADJUSTED_COST_BASIS (LM-572)"
    assert text.count(heading) == 1
    section = text.split(heading, 1)[1]
    return re.split(r"^#{1,4} ", section, maxsplit=1, flags=re.MULTILINE)[0]


def _text(source: str) -> str:
    if source == "proto":
        return _prose(block(MEASURE_PROTO.read_text(), NAME))
    if source == "adr":
        return _prose(_adr_entry().replace("`", ""))
    entry = _entry(CATALOGS[source], NAME)
    return _prose(" ".join([entry["formula"], *entry["model_assumptions"]]))


# ── Metrics 1 and 4: one rule, one precedence, everywhere ─────────────────

@pytest.mark.parametrize("source", SOURCES)
def test_rule_stated(source):
    text = _text(source)
    for phrase in RULE:
        assert phrase in text, (source, phrase)
    assert "cost_basis.lots is sent and no input price is" in text, source


# ── Metric 3: the two requests that still fail, worded the same way ───────

@pytest.mark.parametrize("source", SOURCES)
def test_failing_requests_named(source):
    text = _text(source)
    for phrase in FAILS:
        assert phrase in text, (source, phrase)
    assert NO_POSITIVE_LOT in text.lower(), source
    # +100 and -100 sum to zero but are not an error: the helper skips the -100.
    assert "Lots of +100 and -100 also sum to zero, but give the +100 lot's price" in text, source


@pytest.mark.parametrize("source", ["proto", "adr"])
def test_valuation_request_raises_the_error(source):
    text = _text(source)
    assert "the helper returns empty" in text, source
    assert RAISED_BY in text, source


def test_proto_scope_is_one_sentence():
    text = _text("proto")
    assert "Scope: this rule applies to valuation requests." in text
    for detail in ("TaxLotSummary", "gate-5", "MathContext"):
        assert detail not in text, detail
    assert "TaxLotSummary.getMeasure(UNADJUSTED_COST_BASIS) is unchanged" in _text("adr")


# ── Metrics 4 and 5: the ADR entry; P&L does not use the measure ──────────

def test_adr_entry_replaces_pending():
    pending = [p for p in ADR.read_text().split("\n\n") if p.startswith("Pending.")]
    assert len(pending) == 1
    assert "except `UNADJUSTED_COST_BASIS` below" in pending[0]


@pytest.mark.parametrize("source", SOURCES)
def test_pnl_does_not_use_it(source):
    text = _text(source)
    assert PNL in text, source
    if source == "adr":
        assert "Bond PROFIT_LOSS does not use this measure" in text
    else:
        assert f"{PNL} does not use it" in text, source


# ── Guardrail: only UNADJUSTED_COST_BASIS changed among the LM-519 blocks ─

@pytest.mark.parametrize("name", list(BEFORE["measure_proto_blocks"]))
def test_other_lm519_blocks_unchanged(name):
    # LM-581's later settlement-lag text in PROFIT_LOSS is undone first.
    assert block(lm581_undo.undo_proto(MEASURE_PROTO.read_text()), name) == BEFORE["measure_proto_blocks"][name]
    for source, path in CATALOGS.items():
        catalog = lm581_undo.undo_catalog(json.loads(path.read_text()))
        entries = [m for m in catalog["measures"] if m["name"] == name]
        assert entries == [BEFORE["catalog"][name]], (source, name)


def test_snapshot_covers_the_blocks_lm519_undo_hides():
    assert set(BEFORE["measure_proto_blocks"]) == {"MARKET_VALUE", "PROFIT_LOSS", "PROFIT_LOSS_PERCENT"}
    assert set(BEFORE["catalog"]) == set(BEFORE["measure_proto_blocks"])


def test_catalog_entry_fields_unchanged():
    for source, path in CATALOGS.items():
        entry = _entry(path, NAME)
        assert entry["applies_to"] == ["BOND", "TIPS", "TREASURY_FRN", "STOCK", "CASH_INSTRUMENT"], source
        assert entry["units"] == "Quoted price (% of par for bonds; dollar price for equities)", source
        assert entry["computed_by"] == "ledger-service", source
        assert entry["depends_on"] == ["TAX_LOTS"], source


# ── Guardrail: undoing LM-572 gives back main byte for byte ──────────────

def test_undo_gives_main_measure_proto():
    undone = lm572_undo.undo_proto(MEASURE_PROTO.read_text())
    assert hashlib.sha256(undone.encode()).hexdigest() == BEFORE["main_measure_proto_sha256"]
    assert lm572_undo.undo_proto(undone) == undone


@pytest.mark.parametrize("source", list(CATALOGS))
def test_undo_gives_main_catalog(source):
    undone = lm572_undo.undo_catalog(json.loads(CATALOGS[source].read_text()))
    canonical = json.dumps(undone, sort_keys=True, ensure_ascii=False)
    assert hashlib.sha256(canonical.encode()).hexdigest() == BEFORE["main_catalog_canonical_sha256"], source
    assert lm572_undo.undo_catalog(undone) == undone


# ── Guardrail: text and catalog only (R5) ─────────────────────────────────

def _git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=REPO_ROOT, check=True, capture_output=True, text=True).stdout


def test_only_allowed_files_changed():
    """While LM-572 is unmerged (its snapshot is added on this branch), the
    branch changes only ALLOWED files. Once merged, the snapshot is on main
    and later branches are not held to this list."""
    base = None
    for ref in ("origin/main", "main"):
        try:
            base = _git("merge-base", "HEAD", ref).strip()
            break
        except subprocess.CalledProcessError:
            continue
    if base is None:
        pytest.skip("no main ref to diff against")
    snapshot = str(BEFORE_PATH.relative_to(REPO_ROOT))
    committed = _git("diff", "--name-only", "--diff-filter=A", base, "HEAD").split()
    if snapshot not in committed and snapshot not in _git("status", "--porcelain").split():
        pytest.skip("LM-572 is on main; the allowlist applies to its branch only")
    changed = set(_git("diff", "--name-only", base).split())
    changed |= {line[3:] for line in _git("status", "--porcelain", "--untracked-files=all").splitlines()}
    assert changed - ALLOWED == set()
