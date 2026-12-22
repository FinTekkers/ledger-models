"""Undo LM-654 for earlier items' freeze tests.

LM-654 adds FieldProto TRADE_NAME = 34 after SETTLEMENT_STATUS = 33, and
comment lines above STRATEGY = 11 stating the STRATEGY filter rule. LM-621
freezes field.proto by hash; lm644_undo.undo_field_proto applies this first,
so its test still sees field.proto as main had it before LM-654. The swap is
made only when its text is present, and never more than once.
"""

FIELD_PROTO_SWAPS = [
    {
        "after": """  EFFECTIVE_DATE = 10; //LocalDate.class, packed as fintekkers.models.util.LocalDateProto
  // STRATEGY: grouping, STRATEGY_VIEW and a position's fields carry the
  // StrategyAllocationProto. As a filter value (LM-654) it is a strategy UUID
  // or a strategy name (a string):
  // - EQUALS matches a row when ANY strategy in its allocation has that UUID,
  //   or exactly that strategy_name (case-sensitive; not the parent path). A
  //   string that parses as a UUID matches by UUID or by name.
  // - Strategy names are not unique: a name filter matches EVERY strategy with
  //   that name, never one picked arbitrarily.
  // - NOT_EQUALS keeps a row only when NO strategy in its allocation matches.
  // - A row with no allocation is dropped for both operators; an empty
  //   allocation fails EQUALS and passes NOT_EQUALS.
  // - Only EQUALS and NOT_EQUALS are allowed; any other operator is an input
  //   error (INVALID_ARGUMENT).
  STRATEGY = 11; //common.model.strategy.Strategy.class
""",
        "before": """  EFFECTIVE_DATE = 10; //LocalDate.class, packed as fintekkers.models.util.LocalDateProto
  STRATEGY = 11; //common.model.strategy.Strategy.class
""",
    },
    {
        "after": """  SETTLEMENT_STATUS = 33; // SettlementStatusProto: PENDING until cash settles, then SETTLED
  // TRADE_NAME: String, the transaction's trade_name (LM-654). An unnamed
  // trade has "". Exact, case-sensitive match. Only EQUALS and NOT_EQUALS
  // are allowed; any other operator is an input error (INVALID_ARGUMENT).
  TRADE_NAME = 34;
""",
        "before": """  SETTLEMENT_STATUS = 33; // SettlementStatusProto: PENDING until cash settles, then SETTLED
""",
    },
]


def undo_field_proto(text: str) -> str:
    """field.proto text with LM-654's STRATEGY comment and TRADE_NAME lines removed."""
    for swap in FIELD_PROTO_SWAPS:
        count = text.count(swap["after"])
        assert count <= 1, swap["after"]
        if count:
            text = text.replace(swap["after"], swap["before"])
    return text
