"""Undo LM-644 for earlier items' freeze tests.

LM-644 adds FieldProto SETTLEMENT_STATUS = 33 after TRANSACTION_TYPE = 32.
LM-621 freezes field.proto by hash; lm621_undo.undo_field_proto applies this
first, so its test still sees field.proto as main had it before LM-644. The
swap is made only when its text is present, and never more than once.
The later LM-654 lines are undone first (lm654_undo), so callers pass the
shipped text.
"""
import lm654_undo

FIELD_PROTO_SWAPS = [
    {
        "after": """  TRANSACTION_TYPE = 32; // BUY, SELL, MATURATION, etc (TransactionType.class)
  SETTLEMENT_STATUS = 33; // SettlementStatusProto: PENDING until cash settles, then SETTLED
""",
        "before": """  TRANSACTION_TYPE = 32; // BUY, SELL, MATURATION, etc (TransactionType.class)
""",
    },
]


def undo_field_proto(text: str) -> str:
    """field.proto text with LM-644's SETTLEMENT_STATUS line removed."""
    text = lm654_undo.undo_field_proto(text)
    for swap in FIELD_PROTO_SWAPS:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text
