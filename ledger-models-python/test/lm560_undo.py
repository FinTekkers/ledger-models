"""Undo LM-560 for earlier items' freeze tests.

LM-560 rewrites the BOND_EQUIVALENT_YIELD formula and model assumptions (the
31 CFR 356 Appendix B, VI.D rule) in measure.proto and its description,
formula and model_assumptions in every catalog copy. Earlier items freeze
measure.proto and the catalogs; lm563_undo applies this first, so their
tests see main's text at 8e3fb3b7 and run their own check unchanged.
test_lm560_bey_text.py checks that the undo gives back main's catalog
(test-fixtures/catalog/lm-560-before.json) and measure.proto byte for byte.

LM-572's UNADJUSTED_COST_BASIS text is swapped back first (lm572_undo), so
these helpers still give the text as LM-560 left it.
"""
import copy
import json
from pathlib import Path

import lm572_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
# A missing file fails at import: never skipped.
BEFORE = json.loads((REPO_ROOT / "test-fixtures" / "catalog" / "lm-560-before.json").read_text())
NAME = "BOND_EQUIVALENT_YIELD"
FIELDS = ("description", "formula", "model_assumptions")

# The BOND_EQUIVALENT_YIELD comment lines (as LM-560 left them, as main had
# them at 8e3fb3b7).
PROTO_AFTER = (
    "  // Formula (31 CFR 356 Appendix B, VI.D):\n"
    "  //   Bills of not more than one half-year to maturity:\n"
    "  //     BondEquivalentYield = (F - P) / P × y / r\n"
    "  //   Bills of more than one half-year to maturity:\n"
    "  //     BondEquivalentYield = (-b + sqrt(b² - 4ac)) / (2a)\n"
    "  //     where a = r / (2y) - 0.25, b = r / y, c = (P - F) / P\n"
    "  //   Where F = face value (par), P = dollar price,\n"
    "  //   r = days from settlement to maturity,\n"
    "  //   y = 365, or 366 when the year following the issue date contains\n"
    "  //   29 February.\n"
    "  //\n"
    "  // Example: 13W TBill 912797TW7 priced at 99.082, r = 91, y = 365:\n"
    "  //   BEY = (100 - 99.082) / 99.082 × 365 / 91 = 0.0371 = 3.71%\n"
    "  //\n"
    "  // Distinct from DISCOUNT_YIELD which uses 360-day simple discount; BEY's\n"
    "  // dividing-by-P (not F) makes it directly comparable to YTM on a\n"
    "  // coupon-bearing Treasury Note of equivalent tenor. The Treasury calls\n"
    "  // this the \"investment rate\" on auction results. See #209.\n"
    "  //\n"
    "  // Model assumptions:\n"
    "  //   - Two regimes: the simple form for bills of not more than one\n"
    "  //     half-year to maturity; the quadratic (which allows for a\n"
    "  //     semiannual coupon) for bills of more than one half-year.\n"
    "  //   - y = 365, or 366 when the year following the issue date contains\n"
    "  //     29 February. y is set from the issue date, not the settlement date.\n"
)
PROTO_BEFORE = (
    "  // Formula:\n"
    "  //   BondEquivalentYield = (F - P) / P × 365 / days_to_maturity\n"
    "  //   Where F = face value (par), P = dollar price, day count is Actual/365.\n"
    "  //\n"
    "  // Example: 13W TBill 912797TW7 priced at 99.082, days_to_maturity=91:\n"
    "  //   BEY = (100 - 99.082) / 99.082 × 365 / 91 = 0.0371 = 3.71%\n"
    "  //\n"
    "  // Distinct from DISCOUNT_YIELD which uses 360-day simple discount; BEY's\n"
    "  // dividing-by-P (not F) and 365-day basis make it directly comparable to\n"
    "  // YTM on a coupon-bearing Treasury Note of equivalent tenor. The Treasury\n"
    "  // calls this the \"investment rate\" on auction results. See #209.\n"
    "  //\n"
    "  // Model assumptions:\n"
    "  //   - Simple (non-compounded) basis.\n"
    "  //   - 365-day year (Actual/365 day count).\n"
)


def _before_entry() -> dict:
    matches = [m for m in BEFORE["measures"] if m["name"] == NAME]
    assert len(matches) == 1, matches
    return matches[0]


def undo_proto(text: str) -> str:
    """measure.proto text with the BOND_EQUIVALENT_YIELD lines swapped back.
    Earlier tests also pass a single other block: the swap is made only when
    the text carries LM-560's lines."""
    text = lm572_undo.undo_proto(text)
    if PROTO_AFTER in text:
        assert text.count(PROTO_AFTER) == 1
        text = text.replace(PROTO_AFTER, PROTO_BEFORE)
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with the BOND_EQUIVALENT_YIELD
    description, formula and model_assumptions as main had them. A catalog
    without the entry is returned unchanged."""
    undone = lm572_undo.undo_catalog(catalog)
    old = _before_entry()
    for entry in undone["measures"]:
        if entry["name"] == NAME:
            for field in FIELDS:
                entry[field] = copy.deepcopy(old[field])
    return undone
