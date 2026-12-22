//! LM-644 metric 4 (Rust): `FEE` is a cash payout, direction -1. Parity with
//! Java TransactionSettlementStatusTest, Python test_transaction_type.py and JS
//! transaction_type.test.ts.

use ledger_models::fintekkers::models::transaction::TransactionTypeProto;
use ledger_models::fintekkers::wrappers::models::transaction_type::transaction_direction;

#[test]
fn fee_is_minus_one() {
    assert_eq!(transaction_direction(TransactionTypeProto::Fee), Some(-1));
    assert_eq!(TransactionTypeProto::Fee as i32, 9);
}

#[test]
fn deposit_is_plus_one_and_withdrawal_minus_one() {
    assert_eq!(transaction_direction(TransactionTypeProto::Deposit), Some(1));
    assert_eq!(transaction_direction(TransactionTypeProto::Withdrawal), Some(-1));
}

#[test]
fn unknown_has_no_direction() {
    assert_eq!(transaction_direction(TransactionTypeProto::Unknown), None);
}
