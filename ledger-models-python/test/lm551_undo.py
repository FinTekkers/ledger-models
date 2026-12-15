"""Undo LM-551 for earlier items' freeze tests.

LM-551 adds MeasureProto.YIELD_TO_WORST = 33 and YIELD_TO_NEXT_CALL = 34
(their measure.proto blocks and catalog entries). Earlier items freeze
measure.proto, the catalogs and the MeasureProto values; their tests drop the
LM-551 additions and then run their own check unchanged. lm540_undo applies
this first, and this applies lm562_undo and then lm563_undo first.
test_lm551_call_yields.py checks that the undo gives back main's
measure.proto and catalogs byte for byte (test-fixtures/catalog/
lm-551-before.json, main at 1372b22d).

LM-562's TIPS deflation-floor text and LM-563's CURRENT_YIELD text are
swapped back first, so these helpers still give the text as LM-551 left it.
"""
import json
import re
from pathlib import Path

import lm562_undo
import lm563_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-551-before.json").read_text())
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-551.json").read_text())
MEASURE = ".fintekkers.models.position.MeasureProto"
NAMES = tuple(v["name"] for v in SPEC["added_values"] if v["enum"] == MEASURE)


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
    """measure.proto text without the YIELD_TO_WORST and YIELD_TO_NEXT_CALL
    blocks (and the blank line above each). Earlier tests also pass a single
    other block: each part is undone only when the text declares it."""
    text = lm563_undo.undo_proto(lm562_undo.undo_proto(text))
    for name in NAMES:
        if _declares(text, name):
            added = "\n" + block(text, name)
            assert text.count(added) == 1, name
            text = text.replace(added, "")
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without the LM-551 entries (and
    LM-562's and LM-563's text swapped back first)."""
    undone = lm563_undo.undo_catalog(lm562_undo.undo_catalog(catalog))
    for name in NAMES:
        matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == name]
        assert len(matches) == 1, (name, matches)
        del undone["measures"][matches[0]]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-551 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}
