from fintekkers.models.transaction.transaction_type_pb2 import TransactionTypeProto

# Same directions as Java TransactionType.getDirectionMultiplier and JS
# TransactionType.getDirectionMultiplier; see docs/adr/cash_settlement_lifecycle.md.
_DIRECTION = {
    TransactionTypeProto.BUY: 1,
    TransactionTypeProto.SELL: -1,
    TransactionTypeProto.DEPOSIT: 1,
    TransactionTypeProto.WITHDRAWAL: -1,
    TransactionTypeProto.MATURATION: -1,
    TransactionTypeProto.MATURATION_OFFSET: 1,
    TransactionTypeProto.PRINCIPAL_PAYDOWN: -1,
    TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET: 1,
    TransactionTypeProto.FEE: -1,
    # LM-688 option events; see docs/adr/option_events_and_position_effect.md.
    TransactionTypeProto.OPTION_EXERCISE: -1,  # removes a long option
    TransactionTypeProto.OPTION_ASSIGNMENT: 1,  # removes a short option
    # -1 is for a long lot. For a short lot the ledger takes the side from the
    # lots it closes (LS-331), so this sign is wrong for a short-lot expiry.
    TransactionTypeProto.OPTION_EXPIRY: -1,
}


def transaction_direction(transaction_type: int) -> int:
    """+1 when the transaction adds to the holding, -1 when it takes away.

    Raises ValueError for UNKNOWN or a number this build does not know, as JS
    throws. Java returns null and Rust returns None instead (see the ADR).
    """
    if transaction_type not in _DIRECTION:
        raise ValueError(f"no direction for transaction type {transaction_type}")
    return _DIRECTION[transaction_type]
