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
}


def transaction_direction(transaction_type: int) -> int:
    """+1 when the transaction adds to the holding, -1 when it takes away.

    Raises ValueError for UNKNOWN or a number this build does not know, as JS
    throws. Java returns null and Rust returns None instead (see the ADR).
    """
    if transaction_type not in _DIRECTION:
        raise ValueError(f"no direction for transaction type {transaction_type}")
    return _DIRECTION[transaction_type]
