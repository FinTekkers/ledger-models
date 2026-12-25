//! LM-699 metric 2 (Rust): `QueryTransactionRequestProto.order_by` (field 25)
//! set to `TradeDateNewestFirst` survives encode and decode with `limit`.
//! Parity with Java TransactionOrderByTest, Python test_transaction_order_by.py
//! and JS transaction-order-by.test.ts. See docs/adr/transaction_order_by.md.

use ledger_models::fintekkers::requests::transaction::{
    QueryTransactionRequestProto, TransactionOrderByProto,
};
use prost::Message;

#[test]
fn newest_first_with_limit_round_trips() {
    let mut request = QueryTransactionRequestProto {
        limit: 10,
        ..Default::default()
    };
    request.set_order_by(TransactionOrderByProto::TradeDateNewestFirst);

    let parsed = QueryTransactionRequestProto::decode(request.encode_to_vec().as_slice())
        .expect("a request with order_by decodes");

    assert_eq!(parsed.order_by(), TransactionOrderByProto::TradeDateNewestFirst);
    assert_eq!(parsed.order_by, 1);
    assert_eq!(parsed.limit, 10);
}

#[test]
fn a_request_without_order_by_decodes_as_unset() {
    let request = QueryTransactionRequestProto {
        limit: 10,
        ..Default::default()
    };

    let parsed = QueryTransactionRequestProto::decode(request.encode_to_vec().as_slice())
        .expect("a request without order_by decodes");

    assert_eq!(parsed.order_by(), TransactionOrderByProto::TransactionOrderByUnset);
}

#[test]
fn the_enum_values_are_the_proto_numbers() {
    assert_eq!(TransactionOrderByProto::TransactionOrderByUnset as i32, 0);
    assert_eq!(TransactionOrderByProto::TradeDateNewestFirst as i32, 1);
    assert_eq!(TransactionOrderByProto::TradeDateOldestFirst as i32, 2);
    assert_eq!(
        TransactionOrderByProto::TradeDateNewestFirst.as_str_name(),
        "TRADE_DATE_NEWEST_FIRST"
    );
}
