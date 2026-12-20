"""Undo LM-590 for earlier items' freeze tests.

LM-590 adds MeasureProto.WEIGHTED_AVERAGE_LIFE = 39 (its measure.proto block
and catalog entry) and names MBS_POOL_HISTORY and PREPAYMENT_ASSUMPTION in the
catalog _doc input vocabulary. Earlier items freeze measure.proto, the
catalogs and the MeasureProto values; lm591_undo applies this first, and every
earlier undo reaches lm591_undo, so it can run twice on one text: an undo
already made is left alone. test_lm590_undo.py checks the undo gives back
main's measure.proto and catalogs byte for byte
(test-fixtures/catalog/lm-590-before.json, main at 2660cf62, after LM-591).

LM-571's later CLEAN_PRICE text is swapped back first (lm571_undo), so these
helpers still give the text as LM-590 left it.
"""
import json
import re
from pathlib import Path

import lm571_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-590-before.json").read_text())
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-590.json").read_text())
MEASURE = ".fintekkers.models.position.MeasureProto"
NAMES = tuple(v["name"] for v in SPEC["added_values"] if v["enum"] == MEASURE)


def _block(text: str, name: str) -> str:
    """The `//` comment lines directly above `name = N;`, plus that line and
    its newline, as in the file (as lm584_undo.block; not imported, since
    lm584_undo reaches this module through lm591_undo)."""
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
    """measure.proto text without the WEIGHTED_AVERAGE_LIFE block (and the
    blank line above it). Earlier tests also pass a single other block: the
    block is dropped only when the text declares it."""
    text = lm571_undo.undo_proto(text)
    for name in NAMES:
        if _declares(text, name):
            added = "\n" + _block(text, name)
            assert text.count(added) == 1, name
            text = text.replace(added, "")
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without the LM-590 entry and with
    main's _doc. An entry already dropped is left alone; a name listed twice
    fails."""
    undone = lm571_undo.undo_catalog(catalog)
    swap = BEFORE["catalog_doc_swap"]
    if undone.get("_doc") == swap["after"]:
        undone["_doc"] = swap["before"]
    for name in NAMES:
        matches = [i for i, m in enumerate(undone["measures"]) if m["name"] == name]
        assert len(matches) <= 1, (name, matches)
        if matches:
            del undone["measures"][matches[0]]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-590 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}
