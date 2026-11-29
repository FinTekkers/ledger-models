"""Undo LM-519 for earlier items' freeze tests.

LM-519 rewrites the MARKET_VALUE, UNADJUSTED_COST_BASIS, PROFIT_LOSS and
PROFIT_LOSS_PERCENT proto comments and catalog entries. Earlier items freeze
those texts; their tests swap the LM-519 text back to the snapshot in
test-fixtures/catalog/lm-519-before.json (main at 3021f7e5) and then run
their own check unchanged. test_lm519_full_market_value.py checks that the
swap gives back main's measure.proto and catalogs byte for byte.

LM-529's later edit to the ADJUSTED_COST_BASIS applicability is swapped back
first (lm529_undo), so these helpers still give the text as LM-519 left it.
"""
import copy
import json
import re
from pathlib import Path

import lm529_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-519-before.json").read_text())
NAMES = tuple(BEFORE["measure_proto_blocks"])


def block(text: str, name: str) -> str:
    """The `//` comment lines directly above `name = N;`, plus that line and
    its newline, as in the file."""
    lines = text.splitlines(keepends=True)
    pattern = re.compile(rf"^\s+{re.escape(name)} = \d+;")
    matches = [i for i, line in enumerate(lines) if pattern.match(line)]
    assert len(matches) == 1, (name, matches)
    end = start = matches[0]
    while start > 0 and lines[start - 1].lstrip().startswith("//"):
        start -= 1
    return "".join(lines[start:end + 1])


def undo_proto(text: str) -> str:
    """measure.proto text with each LM-519 block swapped for its snapshot
    (and LM-529's applicability line swapped back first)."""
    text = lm529_undo.undo_proto(text)
    for name in NAMES:
        current = block(text, name)
        assert text.count(current) == 1, name
        text = text.replace(current, BEFORE["measure_proto_blocks"][name])
    return text


def undone_proto() -> str:
    return undo_proto(MEASURE_PROTO.read_text())


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with each LM-519 entry swapped for its
    snapshot (and LM-529's applies_to edit taken back first)."""
    undone = lm529_undo.undo_catalog(catalog)
    for i, entry in enumerate(undone["measures"]):
        if entry["name"] in BEFORE["catalog"]:
            undone["measures"][i] = copy.deepcopy(BEFORE["catalog"][entry["name"]])
    return undone


def undone_catalog(path: Path) -> dict:
    return undo_catalog(json.loads(path.read_text()))
