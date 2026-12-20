"""Undo LM-585 for earlier items' freeze tests.

LM-585 adds MeasureProto.REALIZED_PROFIT_LOSS (its measure.proto block and
catalog entry), a position-views line in the UNADJUSTED_COST_BASIS comment and
a warnings paragraph in the PROFIT_LOSS and PROFIT_LOSS_PERCENT comments, and
in the catalogs sets the display_name and computed_by of PROFIT_LOSS and
PROFIT_LOSS_PERCENT and adds one model_assumptions line to each of the three.
Earlier items freeze that text; their tests undo it to the snapshot in
test-fixtures/catalog/lm-585-before.json (main at 2072cdb7, after LM-581) and
then run their own check unchanged. lm581_undo applies this first, and every
earlier undo reaches it through lm581_undo, so it can run twice on one text:
an undo already made is left alone.
test_lm585_undo.py checks the undo gives back main's measure.proto and
catalogs byte for byte.

LM-584's later Z_SPREAD, G_SPREAD and CS01 blocks and catalog entries are
undone first (lm584_undo), so these helpers still give the text as LM-585
left it.

error.proto and position.proto are not undone: no earlier item freezes their
bytes, and LM-585 only appends to them.
"""
import copy
import json
import re
from pathlib import Path

import lm584_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-585-before.json").read_text())
NAME = BEFORE["added_measure"]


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
    """measure.proto text without the REALIZED_PROFIT_LOSS block (and the
    blank line above it), and with LM-585's comment lines swapped back to
    main's. Earlier tests also pass a single other block: each part is undone
    only when its text is present, and never more than once."""
    text = lm584_undo.undo_proto(text)
    if _declares(text, NAME):
        added = "\n" + block(text, NAME)
        assert text.count(added) == 1, NAME
        text = text.replace(added, "")
    for swap in BEFORE["proto_swaps"]:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without the REALIZED_PROFIT_LOSS entry
    and with LM-585's keys set back to main's. A list key that still holds
    any LM-585 line must hold LM-585's list exactly: a drifted entry fails
    here. A key with no LM-585 value was already undone (and maybe since
    swapped by an earlier item's undo) and is left alone."""
    undone = lm584_undo.undo_catalog(catalog)
    undone["measures"] = [m for m in undone["measures"] if m["name"] != NAME]
    for swap in BEFORE["catalog_swaps"]:
        matches = [m for m in undone["measures"] if m["name"] == swap["measure"]]
        assert len(matches) == 1, (swap["measure"], len(matches))
        value = matches[0][swap["key"]]
        if isinstance(swap["after"], list):
            added = [line for line in swap["after"] if line not in swap["before"]]
            if not any(line in value for line in added):
                continue
            assert value == swap["after"], (swap["measure"], swap["key"])
        elif value != swap["after"]:
            continue
        matches[0][swap["key"]] = copy.deepcopy(swap["before"])
    return undone
