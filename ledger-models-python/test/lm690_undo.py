"""Undo LM-690 for earlier items' freeze tests.

LM-690 adds one option exercise and assignment paragraph (IRS Pub 550) to the
equity rules of the ADJUSTED_COST_BASIS comment in measure.proto, after the
return-of-capital rule. No other line changes, and no catalog entry changes.
This takes it out. lm688_undo.undo_proto applies it first, so every earlier
undo reaches it. It runs only when LM-690's text is present, so it can run
twice on one text.

The later LM-707 valuation-date rewording is undone first (lm707_undo).
"""
import lm707_undo

ADJUSTED_COST_BASIS_ADDED = """  //   Option exercise and assignment (LM-690; IRS Pub 550;
  //   docs/adr/option_events_and_position_effect.md): the option premium
  //   moves into the stock's cost or proceeds. The stock leg carries it as
  //   TransactionProto.premium_basis_adjustment:
  //     cost (BUY) or proceeds (SELL) = strike x shares
  //                                     + premium_basis_adjustment
  //   A call gives +premium and a put -premium. Long call exercised: +premium
  //   to cost. Long put exercised: -premium from proceeds. Short call
  //   assigned: +premium to proceeds. Short put assigned: -premium from cost.
  //   Example: one 200 put written at 3.00, multiplier 100, assigned: BUY 100
  //   at 200, cost 20,000 - 300 = 19,700. A partial event takes the premium
  //   of the contracts it closes, cents per contract with the remainder on
  //   the last. The lot opened by that BUY starts at this cost, so this
  //   measure applies no further premium rule. Fees stay a separate FEE.
"""


def undo_proto(text: str) -> str:
    """measure.proto text with the ADJUSTED_COST_BASIS comment as before LM-690."""
    text = lm707_undo.undo_proto(text)
    assert text.count(ADJUSTED_COST_BASIS_ADDED) <= 1, ADJUSTED_COST_BASIS_ADDED
    return text.replace(ADJUSTED_COST_BASIS_ADDED, "")
