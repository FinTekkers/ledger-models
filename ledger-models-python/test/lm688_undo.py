"""Undo LM-688 for earlier items' freeze tests.

LM-688 adds a short-option paragraph to the MARKET_VALUE comment and one to
the REALIZED_PROFIT_LOSS comment in measure.proto (the PROFIT_LOSS comment is
frozen by LM-623). No other line changes, and no
catalog entry changes. This takes them out. lm686_undo.undo_proto applies it
first, so every earlier undo reaches it. Each change runs only when LM-688's
text is present, so it can run twice on one text.
The later LM-690 ADJUSTED_COST_BASIS text is undone first (lm690_undo).
"""
import lm690_undo

MARKET_VALUE_ADDED = """  // Short option (LM-688): a written option, opened with a SELL whose
  //   position_effect is OPEN, has a negative directed_quantity, so its
  //   market value is negative by the same formula: a liability.
  //   Example: 10 Amazon 265 calls written, marked at 1.42, multiplier 100
  //   → MV = 1.42 x -10 x 100 = -1,420.
  //   See docs/adr/option_events_and_position_effect.md.
  //
"""
REALIZED_PROFIT_LOSS_ADDED = """  // Short option (LM-688): a written option has a negative quantity and a
  //   negative MARKET_VALUE. The premium received is cash on the trade date
  //   (the SELL's cash child, +price x quantity x multiplier); it is not P&L
  //   that day. It becomes P&L when the lot closes: by a BUY with
  //   position_effect CLOSE, an OPTION_ASSIGNMENT or an OPTION_EXPIRY.
  //   Example: write 1 call at 1.42, multiplier 100: cash +142 on day one.
  //   Buy it back at 0.50: cash -50, realised P&L 142 - 50 = +92.
  //   Applies to Option, long and short.
  //   See docs/adr/option_events_and_position_effect.md.
  //
"""


def undo_proto(text: str) -> str:
    """measure.proto text with the MARKET_VALUE and REALIZED_PROFIT_LOSS comments as before LM-688."""
    text = lm690_undo.undo_proto(text)
    for added in (MARKET_VALUE_ADDED, REALIZED_PROFIT_LOSS_ADDED):
        assert text.count(added) <= 1, added
        text = text.replace(added, "")
    return text
