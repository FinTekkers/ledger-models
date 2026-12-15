"""LM-563: CURRENT_YIELD for TIPS puts coupon and price on one real basis.

The quoted TIPS price is real (unadjusted), so the coupon uses face_value,
not the inflation-adjusted principal: (coupon_rate * face_value) /
(price * face_value / 100). That equals the adjusted coupon over the
adjusted price, so the same price gives the same current yield at any index
ratio. Comment and catalog text only: no field, number or enum change.
"""
import json
import subprocess
from pathlib import Path

import pytest

import lm562_undo
import lm563_undo
from fintekkers.models.position.measure_pb2 import MeasureProto

REPO_ROOT = Path(__file__).resolve().parents[3]

PROTOS = REPO_ROOT / "ledger-models-protos"
MEASURE = "fintekkers/models/position/measure.proto"
# Listed by name, never globbed: a missing copy fails.
CATALOGS = [
    PROTOS / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-java" / "src" / "main" / "resources" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-javascript" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-python" / "fintekkers" / "catalog" / "measures.json",
    REPO_ROOT / "ledger-models-rust" / "catalog" / "measures.json",
]
# main before LM-563.
BASE = "e6a4e1ec"
REAL_FORMULA = "(coupon_rate * face_value) / (price * face_value / 100)"
OLD_PHRASE = "inflation-adjusted principal for TIPS"
ZERO_COUPON_PROTO = (
    "  // Formula (zero-coupon bonds):\n"
    "  //   CurrentYield = (face_value / dollar_price)^(1 / years_to_maturity) - 1\n"
    "  //   This is the annualized investment yield from discount to par.\n"
)


def _proto() -> str:
    return (PROTOS / MEASURE).read_text()


def _current_yield_block(text: str) -> str:
    start = text.index("  // Annual coupon income as a percentage of the current market price.")
    end = text.index("  CURRENT_YIELD = 5;\n", start)
    return text[start:end]


def _entry(catalog: dict) -> dict:
    matches = [m for m in catalog["measures"] if m["name"] == "CURRENT_YIELD"]
    assert len(matches) == 1
    return matches[0]


def _at_base(path: str) -> str:
    try:
        return subprocess.run(
            ["git", "show", f"{BASE}:{path}"], cwd=REPO_ROOT, check=True, capture_output=True, text=True
        ).stdout
    except (subprocess.CalledProcessError, FileNotFoundError) as e:
        pytest.fail(f"cannot read {path} at {BASE}: {e}")


def test_proto_defines_tips_current_yield_on_one_real_basis():
    block = _current_yield_block(_proto())
    assert f"CurrentYield = {REAL_FORMULA}" in block
    assert "real (unadjusted) basis" in block
    assert "adjusted coupon over the adjusted price" in block
    assert "same current yield at any index ratio" in block
    assert OLD_PHRASE not in block
    assert "inflation-adjusted principal for the annual coupon" not in block
    assert "* principal)" not in block


@pytest.mark.parametrize("path", CATALOGS, ids=lambda p: str(p.relative_to(REPO_ROOT)))
def test_catalog_defines_tips_current_yield_on_one_real_basis(path):
    entry = _entry(json.loads(path.read_text()))
    assert entry["formula"].startswith(f"CurrentYield = {REAL_FORMULA}. ")
    assert "adjusted coupon over the adjusted price" in entry["formula"]
    assert "same current yield at any index ratio" in entry["formula"]
    text = json.dumps(entry)
    assert OLD_PHRASE not in text
    assert "inflation-adjusted principal for the annual coupon" not in text
    assert any("real (unadjusted) basis" in line for line in entry["model_assumptions"])


def test_zero_coupon_wording_unchanged():
    assert ZERO_COUPON_PROTO in _current_yield_block(_at_base(f"ledger-models-protos/{MEASURE}"))
    assert ZERO_COUPON_PROTO in _current_yield_block(_proto())
    base = _entry(json.loads(_at_base("ledger-models-protos/catalog/measures.json")))
    zero = base["formula"][base["formula"].index("For zero-coupon:"):]
    for path in CATALOGS:
        assert _entry(json.loads(path.read_text()))["formula"].endswith(" " + zero), path


def test_current_yield_enum_value_unchanged():
    assert MeasureProto.Value("CURRENT_YIELD") == 5


def test_undo_gives_back_main():
    # LM-562's later TIPS deflation-floor text is swapped back first.
    assert lm563_undo.undo_proto(lm562_undo.undo_proto(_proto())) == _at_base(f"ledger-models-protos/{MEASURE}")
    base = json.loads(_at_base("ledger-models-protos/catalog/measures.json"))
    for path in CATALOGS:
        undone = lm563_undo.undo_catalog(lm562_undo.undo_catalog(json.loads(path.read_text())))
        assert undone == base, path


def test_undo_is_idempotent():
    once = lm563_undo.undo_proto(_proto())
    assert lm563_undo.undo_proto(once) == once
    catalog = lm563_undo.undo_catalog(json.loads(CATALOGS[0].read_text()))
    assert lm563_undo.undo_catalog(catalog) == catalog
