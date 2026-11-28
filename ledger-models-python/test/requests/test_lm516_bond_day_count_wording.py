"""Accrued follows the bond's day count in the measure docs (LM-516).

Since LM-498 accrued and the stub fraction w use BondDetails.day_count, else
the hierarchy default. No measure.proto comment or catalog copy says
"ACT/ACT accrued" any more; REAL_YIELD names ACT/ACT ICMA as the Treasury
rule for TIPS; the "until LM-498" sentence is gone. The edit is wording only:
undoing it gives back measure.proto byte for byte as LM-514 left it.
"""
import hashlib
import json
from pathlib import Path

import pytest
from lm519_undo import undone_proto

REPO_ROOT = Path(__file__).resolve().parents[3]
MEASURE_PROTO = REPO_ROOT / "ledger-models-protos" / "fintekkers" / "models" / "position" / "measure.proto"
CATALOGS = {
    "protos": REPO_ROOT / "ledger-models-protos" / "catalog" / "measures.json",
    "java": REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    "python": REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    "rust": REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
    "javascript": REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
}

BOND_DAY_COUNT = "the bond's day count (BondDetails.day_count, else its hierarchy default)"
TREASURY_RULE = "ACT/ACT ICMA, the Treasury rule"
# The eight measures whose comments and catalog entries said "ACT/ACT accrued".
BOND_MEASURES = ("YIELD_TO_MATURITY", "MACAULAY_DURATION", "PRESENT_VALUE", "PRESENT_VALUE_CASHFLOWS",
                 "CONVEXITY", "MODIFIED_DURATION", "DV01")

# sha256 of measure.proto as LM-514 left it (8034bfcc), comments included.
LM514_PROTO_SHA256 = "df1f7b8741fd0617b07db0c45177133026a8ce8757afda8a197be90167a50655"
# (LM-514 text, LM-516 text, occurrences) in measure.proto.
PROTO_EDITS = [
    ("  //   Where dirty price = clean price + ACT/ACT accrued per 100 face,\n",
     f"  //   Where dirty price = clean price + accrued per 100 face on\n  //   {BOND_DAY_COUNT},\n", 1),
    ("  //     the discounted flows equal the dirty price (clean + ACT/ACT accrued).\n",
     f"  //     the discounted flows equal the dirty price (clean + accrued on\n  //     {BOND_DAY_COUNT}).\n", 7),
    ("  //   - Day count: ACT/ACT for accrued and for w, with no day-count choice until LM-498.\n",
     f"  //   - Day count: {BOND_DAY_COUNT}\n  //     for accrued and for w.\n", 1),
    ("/ (face_value / 100) − ACT/ACT accrued per 100 face\n",
     f"/ (face_value / 100)\n  //     − accrued per 100 face on {BOND_DAY_COUNT}\n", 1),
    ("  //   (clean + real ACT/ACT accrued) × index_ratio × face / 100 = Σ",
     f"  //   (clean + real accrued on {TREASURY_RULE}) × index_ratio × face / 100 = Σ", 1),
    ("  //   Where clean + real ACT/ACT accrued is the dirty real price per 100 real face,\n",
     "  //   Where clean + real accrued on ACT/ACT ICMA (the Treasury rule for TIPS) is\n"
     "  //   the dirty real price per 100 real face,\n", 1),
    ("  //     (clean + real ACT/ACT accrued) × index_ratio.\n",
     f"  //     (clean + real accrued on {TREASURY_RULE}) × index_ratio.\n", 1),
    ("  //   - Real accrued: ACT/ACT accrued on the real coupon per 100 real face, scaled\n"
     "  //     by index_ratio together with the clean price.\n",
     f"  //   - Real accrued: accrued on {TREASURY_RULE} for TIPS, on the\n"
     "  //     real coupon per 100 real face, scaled by index_ratio together with the\n"
     "  //     clean price.\n", 1),
]


def _entry(path: Path, name: str) -> dict:
    entries = [m for m in json.loads(path.read_text())["measures"] if m["name"] == name]
    assert len(entries) == 1, name
    return entries[0]


def _entry_text(path: Path, name: str) -> str:
    entry = _entry(path, name)
    return "\n".join([entry["formula"]] + entry["model_assumptions"])


def _comment(name: str) -> str:
    """The `//` comment above `name = N;`, prefixes removed, whitespace collapsed."""
    lines = MEASURE_PROTO.read_text().splitlines()
    [end] = [i for i, line in enumerate(lines) if line.split("//")[0].strip().startswith(f"{name} =")]
    start = end
    while start > 0 and lines[start - 1].strip().startswith("//"):
        start -= 1
    return " ".join(" ".join(line.strip().removeprefix("//") for line in lines[start:end]).split())


def test_proto_has_no_act_act_accrued_or_lm498():
    text = MEASURE_PROTO.read_text()
    assert "ACT/ACT accrued" not in text
    assert "until LM-498" not in text


@pytest.mark.parametrize("path", CATALOGS.values(), ids=CATALOGS.keys())
def test_catalog_has_no_act_act_accrued_or_lm498(path):
    text = path.read_text()
    assert "ACT/ACT accrued" not in text
    assert "until LM-498" not in text


@pytest.mark.parametrize("name", BOND_MEASURES)
def test_bond_measures_name_the_bond_day_count(name):
    for text in (_entry_text(CATALOGS["protos"], name), _comment(name)):
        assert f"accrued on {BOND_DAY_COUNT}" in text, name


def test_real_yield_names_the_treasury_rule():
    for text in (_entry_text(CATALOGS["protos"], "REAL_YIELD"), _comment("REAL_YIELD")):
        assert f"real accrued on {TREASURY_RULE}" in text
        assert "Real accrued: accrued on ACT/ACT ICMA, the Treasury rule for TIPS" in text
        assert BOND_DAY_COUNT not in text


def test_catalog_copies_match_golden():
    golden = CATALOGS["protos"].read_text()
    for name, path in CATALOGS.items():
        assert path.read_text() == golden, name


def test_proto_edit_is_wording_only():
    # LM-519's four measure comments are swapped back first (lm519_undo).
    text = undone_proto()
    for before, after, count in PROTO_EDITS:
        assert text.count(after) == count, after
        text = text.replace(after, before)
    assert hashlib.sha256(text.encode()).hexdigest() == LM514_PROTO_SHA256
