"""Undo LM-676 for earlier items' freeze tests.

LM-676 appends MeasureProto DIVIDEND_INCOME = 42 (with its spec comment)
after COUPON_INCOME = 41 and one catalog entry for it, and in the equity
ADJUSTED_COST_BASIS rule (measure.proto and the catalog's equity line)
replaces "Return of capital and spin-offs are still open" with "Spin-offs
are still open" and the return-of-capital rule. No other line or entry
changes. This sets them back. lm668_undo.undo_proto and
lm668_undo.undo_catalog apply these first, so every earlier undo reaches
them. Each change runs only when LM-676's text is present, so any of them can
run twice on one text. The later LM-635 PRESENT_VALUE_CASHFLOWS MBS switch-on
is undone first (pvc_mbs_undo), so callers pass the shipped catalog. The later
LM-689 option measures are undone first (lm689_undo), so callers pass the
shipped measure.proto. The later LM-686 MARKET_VALUE option text is undone
first too (lm686_undo), in both measure.proto and the catalog.
"""
import json
from pathlib import Path

import lm686_undo
import lm689_undo
import pvc_mbs_undo

REPO_ROOT = Path(__file__).resolve().parents[2]
SPEC = json.loads((REPO_ROOT / "test-fixtures" / "field-changes" / "lm-676.json").read_text())

MEASURE_START = "\n  // Dividend income (LM-676):"
MEASURE_END = "  DIVIDEND_INCOME = 42;\n"
ACB_BEFORE = """  //   restated per-share cost, and the measure does no split maths. Return
  //   of capital and spin-offs are still open.
"""
ACB_AFTER = """  //   restated per-share cost, and the measure does no split maths.
  //   Spin-offs are still open.
  //   Return of capital (LM-676; owner ruling, 23 Dec 2026;
  //   docs/adr/dividend.md): a RETURN_OF_CAPITAL tax split on a dividend
  //   (DividendProto.tax_splits) lowers basis by its amount_per_share for
  //   each share held, never below zero:
  //     AdjustedCostBasis = max(UNADJUSTED_COST_BASIS
  //                             - sum of return of capital per share, 0)
  //   The excess (return of capital above the remaining basis) is a taxable
  //   gain, is already counted as cash in DIVIDEND_INCOME, and is not added
  //   to REALIZED_PROFIT_LOSS. UNADJUSTED_COST_BASIS is unchanged.
  //   Return of capital changes only the tax measures: this one and,
  //   through it, TAX_PROFIT_LOSS. PROFIT_LOSS and REALIZED_PROFIT_LOSS keep
  //   the original trade cost, so total return is the same with or without
  //   a tax split.
"""
CATALOG_BEFORE = "and the measure does no split maths. Return of capital and spin-offs are still open"
CATALOG_AFTER = (
    "and the measure does no split maths. Spin-offs are still open. Return of capital (LM-676; owner ruling, "
    "23 Dec 2026): a RETURN_OF_CAPITAL tax split lowers basis by its amount_per_share for each share held, never "
    "below zero: max(UNADJUSTED_COST_BASIS - sum of return of capital per share, 0). The excess is a taxable gain, "
    "is already counted as cash in DIVIDEND_INCOME, and is not added to REALIZED_PROFIT_LOSS. UNADJUSTED_COST_BASIS "
    "is unchanged"
)
NAMES = ("DIVIDEND_INCOME",)


def undo_proto(text: str) -> str:
    """measure.proto text without DIVIDEND_INCOME and with the equity
    ADJUSTED_COST_BASIS rule as before LM-676."""
    text = lm686_undo.undo_proto(lm689_undo.undo_proto(text))
    assert text.count(MEASURE_START) <= 1 and text.count(MEASURE_END) <= 1
    if MEASURE_START in text:
        start = text.index(MEASURE_START)
        end = text.index(MEASURE_END) + len(MEASURE_END)
        assert start < end
        text = text[:start] + text[end:]
    else:
        assert MEASURE_END not in text, MEASURE_END
    assert text.count(ACB_AFTER) <= 1
    return text.replace(ACB_AFTER, ACB_BEFORE)


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without DIVIDEND_INCOME and with the
    ADJUSTED_COST_BASIS equity line as before LM-676."""
    undone = pvc_mbs_undo.undo_catalog(lm686_undo.undo_catalog(catalog))
    undone["measures"] = [m for m in undone["measures"] if m["name"] not in NAMES]
    for m in undone["measures"]:
        if m["name"] == "ADJUSTED_COST_BASIS":
            m["model_assumptions"] = [line.replace(CATALOG_AFTER, CATALOG_BEFORE) for line in m["model_assumptions"]]
    return undone


def added_values(enum: str) -> set:
    """{(number, name)} LM-676 added to `enum` (a full name with the leading dot)."""
    return {(v["number"], v["name"]) for v in SPEC["added_values"] if v["enum"] == enum}


# position.proto: (LM-676 text, text before LM-676), each present at most once.
POSITION_SWAPS = (
    ("""  LookthroughLineKindProto line_kind = 2;

  // LM-676: why look-through did not derive this line's holdings. Set only
  // on EXCLUDED lines; unset (UNKNOWN_EXCLUSION_REASON) on every other line
  // kind and on rows from before LM-676.
  LookthroughExclusionReasonProto excluded_reason = 3;
}

// Why a holding in an ETF's composition is on an EXCLUDED line (LM-676).
enum LookthroughExclusionReasonProto {
  // Unset. Never written on an EXCLUDED line.
  UNKNOWN_EXCLUSION_REASON = 0;
  // No security matched the holding by ticker.
  UNRESOLVED_HOLDING = 1;
  // The holding is an instrument look-through does not derive, e.g. an
  // equity-linked note, a swap, a future or an option.
  UNSUPPORTED_INSTRUMENT = 2;
}
""", """  LookthroughLineKindProto line_kind = 2;
}
"""),
    ("""// The kind of a look-through line. On DERIVED, CASH_AND_OTHER,
// PREMIUM_DISCOUNT and EXCLUDED (LM-676) lines,
// P&L and cost-basis measures are absent, not zero.
""", """// The kind of a look-through line. On DERIVED, CASH_AND_OTHER and
// PREMIUM_DISCOUNT lines, P&L and cost-basis measures are absent, not zero.
"""),
    ("""  // LM-676: when the ETF row also has EXCLUDED lines, the residual is
  // ETF qty × NAV − Σ derived MV − Σ excluded MV. Excluded value is never
  // folded into CASH_AND_OTHER. With no EXCLUDED line it is as before.
""", ""),
    ("""
  // LM-676: composition holdings of via_security that look-through does not
  // derive (see LookthroughExclusionReasonProto). One line per via_security
  // and excluded_reason. SECURITY field and DIRECTED_QUANTITY unset;
  // MARKET_VALUE only: the line's own total, the excluded holdings' market
  // value attributed to the ETF row. Clients must include EXCLUDED lines to
  // reconcile to the ETF MV: Σ derived MV + Cash & other + Σ excluded MV +
  // premium/discount = ETF MV. See docs/adr/etf_lookthrough.md.
  EXCLUDED = 5;
""", ""),
)


def undo_position_proto(text: str) -> str:
    """position.proto text without LM-676's excluded_reason, its enum and
    EXCLUDED, and with the line-kind comments as before LM-676."""
    for after, before in POSITION_SWAPS:
        assert text.count(after) <= 1, after
        text = text.replace(after, before)
    return text
