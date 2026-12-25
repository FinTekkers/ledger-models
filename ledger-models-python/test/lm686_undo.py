"""Undo LM-686 for earlier items' freeze tests.

LM-686 adds the option formula, example and applicability lines to the
MARKET_VALUE comment in measure.proto, and in each catalog's MARKET_VALUE
entry appends an Option passage to formula, one option example to
model_assumptions and OPTION to applies_to. No other line or entry changes.
This sets them back. lm676_undo.undo_proto and lm676_undo.undo_catalog apply
these first, so every earlier undo reaches them. Each change runs only when
LM-686's text is present, so it can run twice on one text.
The later LM-688 short-option text is undone first (lm688_undo).
"""
import copy

import lm688_undo

NAME = "MARKET_VALUE"
PRODUCT = "OPTION"
PROTO_ADDED = """  // Formula (Option, LM-686): MarketValue = unit_price x quantity x multiplier
  //   Where unit_price is OptionInput.unit_price, per share of the underlier;
  //   quantity is directed_quantity in contracts; and multiplier is
  //   contractMultiplier(security): OptionDetailsProto.multiplier, shares
  //   per contract. A missing, zero or negative multiplier is a typed input
  //   error on option_details.multiplier, never a guessed 100.
  // Example (Option): 10 Amazon 265 calls at 1.42, multiplier 100
  //   → MV = 1.42 x 10 x 100 = 1,420.
  //
"""
APPLICABILITY_ADDED = (
    "  // Applicability (LM-686): Option (OptionInput.unit_price per share, scaled by the multiplier).\n")
FORMULA_PASSAGE = (
    "; Option (LM-686): MarketValue = unit_price * directed_quantity * multiplier (unit_price per share of the "
    "underlier, OptionInput.unit_price; directed_quantity in contracts; multiplier = contractMultiplier(security), "
    "OptionDetailsProto.multiplier in shares per contract)"
)
EXAMPLE = (
    "Example (Option, LM-686): 10 Amazon 265 calls at 1.42, multiplier 100 -> MV = 1.42 * 10 * 100 = 1,420; a "
    "missing, zero or negative multiplier is a typed input error on option_details.multiplier, never a guessed 100"
)


def undo_proto(text: str) -> str:
    """measure.proto text with the MARKET_VALUE comment as before LM-686."""
    text = lm688_undo.undo_proto(text)
    for added in (PROTO_ADDED, APPLICABILITY_ADDED):
        assert text.count(added) <= 1, added
        text = text.replace(added, "")
    return text


def undo_catalog(catalog: dict) -> dict:
    """A copy of a parsed measures.json with the MARKET_VALUE entry as before
    LM-686. A name listed twice or missing fails."""
    undone = copy.deepcopy(catalog)
    matches = [m for m in undone["measures"] if m["name"] == NAME]
    assert len(matches) == 1, (NAME, len(matches))
    entry = matches[0]
    entry["applies_to"] = [p for p in entry["applies_to"] if p != PRODUCT]
    assert entry["formula"].count(FORMULA_PASSAGE) <= 1
    entry["formula"] = entry["formula"].replace(FORMULA_PASSAGE, "")
    entry["model_assumptions"] = [line for line in entry["model_assumptions"] if line != EXAMPLE]
    return undone

