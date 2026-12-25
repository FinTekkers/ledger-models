use crate::fintekkers::models::transaction::TransactionTypeProto;

/// +1 when the transaction adds to the holding, -1 when it takes away. Same
/// directions as Java `TransactionType.getDirectionMultiplier` and JS
/// `TransactionType.getDirectionMultiplier`; see
/// docs/adr/cash_settlement_lifecycle.md.
///
/// `Unknown` returns `None`, as Java returns null. The match has no `_` wildcard, so
/// a new `TransactionTypeProto` value fails to compile until it gets a direction.
pub fn transaction_direction(transaction_type: TransactionTypeProto) -> Option<i32> {
    match transaction_type {
        TransactionTypeProto::Unknown => None,
        TransactionTypeProto::Buy => Some(1),
        TransactionTypeProto::Sell => Some(-1),
        TransactionTypeProto::Deposit => Some(1),
        TransactionTypeProto::Withdrawal => Some(-1),
        TransactionTypeProto::Maturation => Some(-1),
        TransactionTypeProto::MaturationOffset => Some(1),
        TransactionTypeProto::PrincipalPaydown => Some(-1),
        TransactionTypeProto::PrincipalPaydownOffset => Some(1),
        TransactionTypeProto::Fee => Some(-1),
        // LM-688 option events; see docs/adr/option_events_and_position_effect.md.
        TransactionTypeProto::OptionExercise => Some(-1), // removes a long option
        TransactionTypeProto::OptionAssignment => Some(1), // removes a short option
        // -1 is for a long lot. For a short lot the ledger takes the side from the
        // lots it closes (LS-331), so this sign is wrong for a short-lot expiry.
        TransactionTypeProto::OptionExpiry => Some(-1),
    }
}
