"""Undo the LM-635 PRESENT_VALUE_CASHFLOWS MBS switch-on for earlier items' freeze tests.

valuation-service VS-251 returns the MBS pool schedule for
PRESENT_VALUE_CASHFLOWS, so MORTGAGE_BACKED joins that entry's applies_to in
the catalogs and one MBS passage is appended to its description. No other key
or entry changes; measure.proto is unchanged. This sets both back.
lm676_undo.undo_catalog applies undo_catalog first, so every earlier undo
reaches it. An entry without LM-635's text is left alone, so it can run twice
on one catalog. The later LM-689 option entries are removed first
(lm689_undo), so callers pass the shipped catalog.
"""
import lm689_undo

NAME = "PRESENT_VALUE_CASHFLOWS"
PRODUCT = "MORTGAGE_BACKED"
MBS_PASSAGE = (
    " MBS (MORTGAGE_BACKED, LM-635; valuation-service VS-251): the cashflows are the projected pool schedule on "
    "the current face. Each month is a coupon row and a principal row (scheduled principal plus prepayment); "
    "coupon_rate is the pass-through rate, not the WAC. pv_amount is absent, never 0, when the request has no "
    "price (MbsInput.clean_price or model_yield); with one, sum(pv_amounts) == dirty price × current face / 100."
)


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json without MORTGAGE_BACKED in the
    PRESENT_VALUE_CASHFLOWS applies_to and without the MBS description
    passage. A name listed twice or missing fails."""
    undone = lm689_undo.undo_catalog(catalog)
    matches = [m for m in undone["measures"] if m["name"] == NAME]
    assert len(matches) == 1, (NAME, len(matches))
    entry = matches[0]
    entry["applies_to"] = [p for p in entry["applies_to"] if p != PRODUCT]
    assert entry["description"].count(MBS_PASSAGE) <= 1
    entry["description"] = entry["description"].replace(MBS_PASSAGE, "")
    return undone
