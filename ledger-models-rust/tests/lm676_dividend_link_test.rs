//! LM-676 metric 4: TransactionProto.dividend_id = 31 round-trips, unset
//! reads as absent, and a transaction from before LM-676 decodes unchanged.
//! Parity with Java TransactionRoundTripTest and Python
//! test_lm676_link_and_excluded.py.

use ledger_models::fintekkers::models::transaction::{SettlementStatusProto, TransactionProto, TransactionTypeProto};
use ledger_models::fintekkers::models::util::UuidProto;
use prost::Message;
use serde_json::Value;
use uuid::Uuid;

const DIVIDEND: &str = "00000000-0000-4000-8000-000000000676";

fn uuid_proto(id: &str) -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str(id).unwrap().as_bytes().to_vec() }
}

#[test]
fn dividend_id_round_trips() {
    let original = TransactionProto {
        transaction_type: TransactionTypeProto::Deposit as i32,
        settlement_status: SettlementStatusProto::Pending as i32,
        dividend_id: Some(uuid_proto(DIVIDEND)),
        ..Default::default()
    };
    let parsed = TransactionProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(parsed, original);
    assert_eq!(parsed.dividend_id, Some(uuid_proto(DIVIDEND)));
}

#[test]
fn unset_dividend_id_reads_as_absent() {
    let proto = TransactionProto { transaction_type: TransactionTypeProto::Deposit as i32, ..Default::default() };
    assert!(TransactionProto::decode(proto.encode_to_vec().as_slice()).unwrap().dividend_id.is_none());
}

#[test]
fn pre_change_transaction_decodes_unchanged() {
    let path = format!("{}/../ledger-models-protos/fixtures/lm676_pre_change_payloads.json", env!("CARGO_MANIFEST_DIR"));
    let all: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    let c = &all["transaction"];
    let text = c["hex"].as_str().unwrap();
    let bytes: Vec<u8> = (0..text.len()).step_by(2).map(|i| u8::from_str_radix(&text[i..i + 2], 16).unwrap()).collect();
    let parsed = TransactionProto::decode(bytes.as_slice()).unwrap();
    assert!(parsed.dividend_id.is_none());
    assert_eq!(parsed.uuid, Some(uuid_proto(c["uuid"].as_str().unwrap())));
    assert_eq!(parsed.transaction_type().as_str_name(), c["transaction_type"].as_str().unwrap());
    assert_eq!(parsed.settlement_status().as_str_name(), c["settlement_status"].as_str().unwrap());
    assert_eq!(parsed.encode_to_vec(), bytes);
}
