"""Undo LM-540 for earlier items' freeze tests.

LM-540 adds MeasureProto.TAX_PROFIT_LOSS = 32 (its measure.proto block and
catalog entry) and two lines to the PROFIT_LOSS comment. Earlier items freeze
measure.proto, the catalogs and the MeasureProto values; their tests drop the
LM-540 additions, swap the PROFIT_LOSS block back to the snapshot in
test-fixtures/catalog/lm-540-before.json (main at 8006aa22) and then run their
own check unchanged. lm536_undo applies this first.
test_lm540_tax_profit_loss.py checks that the swap gives back main's
measure.proto and catalogs byte for byte.

LM-551's later YIELD_TO_WORST and YIELD_TO_NEXT_CALL blocks and catalog
entries are undone first (lm551_undo), so these helpers still give the text
as LM-540 left it.
"""
import json
import re
from pathlib import Path

import lm551_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-540-before.json").read_text())
ADDED = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-540.json").read_text())["added_values"]
NAME = "TAX_PROFIT_LOSS"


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


def _declares(text: str, name: str) -> bool:
    return re.search(rf"^\s+{re.escape(name)} = \d+;", text, re.MULTILINE) is not None


def undo_proto(text: str) -> str:
    """measure.proto text without the TAX_PROFIT_LOSS block (and the blank
    line above it), and with the PROFIT_LOSS block swapped back to main's.
    Earlier tests also pass a single other block: each part is undone only
    when the text declares it. test_lm540_tax_profit_loss.py checks the whole
    file comes back byte for byte."""
    text = lm551_undo.undo_proto(text)
    if _declares(text, NAME):
        added = "\n" + block(text, NAME)
        assert text.count(added) == 1, NAME
        text = text.replace(added, "")
    if _declares(text, "PROFIT_LOSS"):
        current = block(text, "PROFIT_LOSS")
        assert text.count(current) == 1, "PROFIT_LOSS"
        text = text.replace(current, BEFORE["profit_loss_block"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without the TAX_PROFIT_LOSS entry
    (and LM-551's entries dropped first)."""
    undone = lm551_undo.undo_catalog(catalog)
    matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == NAME]
    assert len(matches) == 1, matches
    del undone["measures"][matches[0]]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-540 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in ADDED if v["enum"] == enum}
