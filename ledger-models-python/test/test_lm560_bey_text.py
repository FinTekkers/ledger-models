"""LM-560: BOND_EQUIVALENT_YIELD states Treasury's investment-rate rule
(31 CFR 356 Appendix B, VI.D): the simple form for not more than one
half-year to maturity, the quadratic above it, y = 365 or 366 from the issue
date, r = days from settlement to maturity. The proto comment and every
catalog copy carry the same text; only comment and catalog text change, and
undoing LM-560 (lm560_undo) gives back main's measure.proto and catalogs.

Comment checks are block-scoped: only the `//` lines directly above the enum
line count.
"""
import hashlib
import json
import re
from pathlib import Path

import lm551_undo
import lm560_undo
import lm562_undo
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
NAME = "BOND_EQUIVALENT_YIELD"
# measure.proto on main at 8e3fb3b7. LM-562 merged after LM-560: lm562_undo
# swaps its TIPS text back first, so these checks see LM-560's text alone.
MAIN_MEASURE_PROTO_SHA256 = "f582263c42a96cf2e3246603c1e5933856836005c12016684b43bb3487109105"

# The CFR rule, word for word in the proto comment and every catalog entry.
CFR_TEXT = (
    "31 CFR 356 Appendix B, VI.D",
    "Bills of not more than one half-year to maturity: BondEquivalentYield = (F - P) / P × y / r",
    "Bills of more than one half-year to maturity: BondEquivalentYield = (-b + sqrt(b² - 4ac)) / (2a)",
    "a = r / (2y) - 0.25, b = r / y, c = (P - F) / P",
    "r = days from settlement to maturity",
    "y = 365, or 366 when the year following the issue date contains 29 February",
    "Two regimes: the simple form for bills of not more than one half-year to maturity; "
    "the quadratic (which allows for a semiannual coupon) for bills of more than one half-year",
    "y is set from the issue date, not the settlement date",
)
OLD_TEXT = ("Actual/365", "Simple (non-compounded) basis", "365-day basis", "× 365 / days_to_maturity")


def _comment() -> str:
    """The comment above BOND_EQUIVALENT_YIELD, markers dropped and joined into
    one line, so a sentence may wrap."""
    lines = lm551_undo.block(MEASURE_PROTO.read_text(), NAME).splitlines()[:-1]
    return " ".join(re.sub(r"^\s*//\s*", "", line) for line in lines if line.strip() != "//")


def _entry(path: Path) -> dict:
    matches = [m for m in json.loads(path.read_text())["measures"] if m["name"] == NAME]
    assert len(matches) == 1, (path, len(matches))
    return matches[0]


def _entry_text(path: Path) -> str:
    entry = _entry(path)
    return " ".join([entry["description"], entry["formula"], *entry["model_assumptions"]])


def _squash(text: str) -> str:
    # Drop the '.' after a sentence and the spacing a wrapped comment adds.
    return re.sub(r"\s+", " ", text.replace(". ", " ").replace(".", " "))


# ---------- metric 1: one CFR text in the proto comment and every catalog ----------

@pytest.mark.parametrize("phrase", CFR_TEXT)
def test_proto_comment_states_the_cfr_rule(phrase):
    assert _squash(phrase) in _squash(_comment())


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
@pytest.mark.parametrize("phrase", CFR_TEXT)
def test_catalog_entry_states_the_cfr_rule(path, phrase):
    assert _squash(phrase) in _squash(_entry_text(path))


@pytest.mark.parametrize("phrase", OLD_TEXT)
def test_proto_comment_drops_the_simple_365_day_form(phrase):
    assert phrase not in _comment()


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
@pytest.mark.parametrize("phrase", OLD_TEXT)
def test_catalog_entry_drops_the_simple_365_day_form(path, phrase):
    assert phrase not in _entry_text(path)


def test_example_names_y_365():
    assert "Example: 13W TBill 912797TW7 priced at 99.082, r = 91, y = 365:" in _comment()


def test_catalog_copies_are_byte_identical():
    source = CATALOGS[0].read_bytes()
    for path in CATALOGS[1:]:
        assert path.read_bytes() == source, path


@pytest.mark.parametrize("relative", [
    "ledger-models-rust/fintekkers.models.position.rs",
    "ledger-models-java/generated-src/main/java/fintekkers/models/position/MeasureProto.java",
])
def test_generated_comments_carry_the_cfr_rule(relative):
    text = (REPO_ROOT / relative).read_text()
    assert "Formula (31 CFR 356 Appendix B, VI.D):" in text
    assert "day count is Actual/365" not in text


# ---------- guardrail: comment and catalog text only ----------

def test_enum_value_unchanged():
    assert MeasureProto.BOND_EQUIVALENT_YIELD == 27
    assert MeasureProto.Name(27) == NAME


def test_undo_gives_main_measure_proto():
    undone = lm560_undo.undo_proto(lm562_undo.undo_proto(MEASURE_PROTO.read_text()))
    assert hashlib.sha256(undone.encode()).hexdigest() == MAIN_MEASURE_PROTO_SHA256


def test_undo_proto_leaves_other_text_unchanged():
    undone = lm560_undo.undo_proto(MEASURE_PROTO.read_text())
    assert lm560_undo.undo_proto(undone) == undone
    other = lm551_undo.block(MEASURE_PROTO.read_text(), "DISCOUNT_YIELD")
    assert lm560_undo.undo_proto(other) == other


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_undo_gives_main_catalog(path):
    undone = lm560_undo.undo_catalog(lm562_undo.undo_catalog(json.loads(path.read_text())))
    # lm560_undo.BEFORE is test-fixtures/catalog/lm-560-before.json.
    assert undone == lm560_undo.BEFORE


@pytest.mark.parametrize("path", CATALOGS, ids=CATALOG_IDS)
def test_only_the_bey_text_fields_differ(path):
    current = {m["name"]: m for m in lm562_undo.undo_catalog(json.loads(path.read_text()))["measures"]}
    before = {m["name"]: m for m in lm560_undo.BEFORE["measures"]}
    assert list(current) == list(before)
    changed = {
        (name, key)
        for name in before
        for key in set(before[name]) | set(current[name])
        if before[name].get(key) != current[name].get(key)
    }
    assert changed == {(NAME, field) for field in lm560_undo.FIELDS}
