"""Undo LM-707 for earlier items' freeze tests.

LM-707 rewords four measure.proto comments (ADJUSTED_COST_BASIS's TIPS index
ratio, REFERENCE_CPI twice and INFLATION_COMPENSATION): the valuation date is
the date of asof_datetime in asof_datetime.time_zone, no longer "the UTC
date" (docs/adr/local_timestamp_meaning.md), and drops "and on warnings not
attached to a position" from the WarningProto.measure comment in error.proto.
No other line changes, and no catalog entry changes. This swaps the old text
back. lm690_undo.undo_proto and lm668_undo.undo_error_proto apply it first,
so every earlier undo reaches it. It runs only when LM-707's text is present,
so it can run twice on one text.
"""
REWORDED = (
    ("""  //   IndexRatio(valuation date): INDEX_RATIO for the date of
  //     ValuationRequestProto.asof_datetime in asof_datetime.time_zone (UTC
  //     when time_zone is empty; see LocalTimestampProto). It uses only the m-3 and m-2
""", """  //   IndexRatio(valuation date): INDEX_RATIO for the UTC date of
  //     ValuationRequestProto.asof_datetime. It uses only the m-3 and m-2
"""),
    ("""  // The reference CPI of a TIPS for the settlement date (the date of
  // ValuationRequestProto.asof_datetime in asof_datetime.time_zone, UTC when
  // time_zone is empty; see LocalTimestampProto), the numerator of
  // INDEX_RATIO.
""", """  // The reference CPI of a TIPS for the settlement date (the UTC date of
  // ValuationRequestProto.asof_datetime), the numerator of INDEX_RATIO.
"""),
    ("""  //   Where m is the settlement month, the month of the date of
  //   ValuationRequestProto.asof_datetime in asof_datetime.time_zone (UTC
  //   when time_zone is empty; see LocalTimestampProto), d the settlement
  //   day of month,
""", """  //   Where m is the settlement month, the month of the UTC date of
  //   ValuationRequestProto.asof_datetime (asof_datetime.timestamp in UTC;
  //   time_zone is not used), d the settlement day of month,
"""),
    ("""  //   date (the date of ValuationRequestProto.asof_datetime in
  //   asof_datetime.time_zone, UTC when time_zone is empty; see
  //   LocalTimestampProto).
""", """  //   date (the UTC date of ValuationRequestProto.asof_datetime).
"""),
)


def undo_proto(text: str) -> str:
    """measure.proto text with the valuation-date comments as before LM-707."""
    for added, before in REWORDED:
        assert text.count(added) <= 1, added
        text = text.replace(added, before)
    return text


WARNING_MEASURE_AFTER = """  //Unset when the warning is about the whole position (e.g. NO_PRICE).
  fintekkers.models.position.MeasureProto measure = 4;
"""
WARNING_MEASURE_BEFORE = """  //Unset when the warning is about the whole position (e.g. NO_PRICE), and
  //on warnings not attached to a position.
  fintekkers.models.position.MeasureProto measure = 4;
"""


def undo_error_proto(text: str) -> str:
    """error.proto text with the WarningProto.measure comment as before LM-707."""
    assert text.count(WARNING_MEASURE_AFTER) <= 1, WARNING_MEASURE_AFTER
    return text.replace(WARNING_MEASURE_AFTER, WARNING_MEASURE_BEFORE)
