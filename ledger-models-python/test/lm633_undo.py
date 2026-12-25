"""Undo LM-633 for earlier items' freeze tests.

LM-633 adds EquityDetailsProto.first_trade_date = 1 (with its comment, in
place of the "no fields yet" comment) and points the BondDetailsProto
issue_date comment at it. Earlier items freeze security.proto by hash;
lm569_undo.undo_security_proto applies this first, so their tests still see
security.proto as main had it before LM-633. Each swap is made only when its
text is present, and never more than once.
"""
import lm685_undo

SECURITY_PROTO_SWAPS = [
    {
        "after": """  // coupon schedule rule above BondDetailsProto).
  // For an equity (equity_details set), issue-date readers use
  // equity_details.first_trade_date instead and never read this field (LM-633).
  fintekkers.models.util.LocalDateProto issue_date = 6;
""",
        "before": """  // coupon schedule rule above BondDetailsProto).
  fintekkers.models.util.LocalDateProto issue_date = 6;
""",
    },
    {
        "after": """message EquityDetailsProto {
  // first_trade_date: the IPO date. If the stock never had an IPO (direct
  // listing, spin-off), it is the first date it traded on an exchange.
  // Example: AAPL 1980-12-12. Unset means unknown: there is no placeholder
  // date (no 1970-01-01). A security is an equity when equity_details is set
  // (not merely product_type COMMON_STOCK); its issue-date readers (Java
  // getIssueDate / getField(ISSUE_DATE), JS getIssueDate, Python
  // get_issue_date, Rust issue_date) return this field and never
  // bond_details.issue_date (LM-633).
  fintekkers.models.util.LocalDateProto first_trade_date = 1;
}
""",
        "before": """message EquityDetailsProto {
  // No equity-specific fields exist yet. This message serves as a type marker
  // in the oneof and a home for future equity-specific fields.
}
""",
    },
]


def undo_security_proto(text: str) -> str:
    """security.proto text with LM-633's comment and first_trade_date field
    swapped back to main's. LM-685's later option additions are removed
    first (lm685_undo)."""
    text = lm685_undo.undo_security_proto(text)
    for swap in SECURITY_PROTO_SWAPS:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text
