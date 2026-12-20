"""Undo LM-584 for earlier items' freeze tests.

LM-584 adds MeasureProto.Z_SPREAD = 36, G_SPREAD = 37 and CS01 = 38 (their
measure.proto blocks and catalog entries). Earlier items freeze measure.proto,
the catalogs and the MeasureProto values; their tests drop the LM-584
additions and then run their own check unchanged. lm585_undo applies this
first, and every earlier undo reaches lm585_undo (through lm581_undo), so it
can run twice on one text: a block already dropped is left alone.
test_lm584_credit_spreads.py checks that the undo gives back main's
measure.proto and catalogs byte for byte
(test-fixtures/catalog/lm-584-before.json, main at 33592d96, after LM-585).
"""
import copy
import json
import re
from pathlib import Path

import lm591_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-584-before.json").read_text())
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-584.json").read_text())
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
    """measure.proto text without the Z_SPREAD, G_SPREAD and CS01 blocks (and
    the blank line above each). Earlier tests also pass a single other block:
    each part is undone only when the text declares it. LM-591's later
    comment swaps are undone first (lm591_undo)."""
    text = lm591_undo.undo_proto(text)
    for name in NAMES:
        if _declares(text, name):
            added = "\n" + block(text, name)
            assert text.count(added) == 1, name
            text = text.replace(added, "")
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without the LM-584 entries. An entry
    already dropped is left alone; a name listed twice fails. LM-591's later
    comment swap is undone first (lm591_undo)."""
    undone = lm591_undo.undo_catalog(catalog)
    for name in NAMES:
        matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == name]
        assert len(matches) <= 1, (name, matches)
        if matches:
            del undone["measures"][matches[0]]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-584 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}
