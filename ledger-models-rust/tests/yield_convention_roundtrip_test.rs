//! LM-522, moved by LM-527 — the yield convention contract.
//!
//! `BondInput.yield_convention` (30) is a `YieldConventionProto` with
//! COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, an unset
//! field reads COMPOUNDED, and request bytes written by v1.1.62 (before
//! LM-522) decode with `product_input.bond` reading COMPOUNDED.

use ledger_models::fintekkers::requests::valuation::product_input::Input;
use ledger_models::fintekkers::requests::valuation::{BondInput, ValuationRequestProto, YieldConventionProto};
use prost::Message;

const OLD_REQUEST_HEX: &str = include_str!("../../test-fixtures/wire/lm-509-request-v1.1.62.hex");

fn from_hex(hex: &str) -> Vec<u8> {
    let hex = hex.trim();
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("fixture is hex"))
        .collect()
}

#[test]
fn enum_numbers() {
    assert_eq!(YieldConventionProto::Compounded as i32, 0);
    assert_eq!(YieldConventionProto::Street as i32, 1);
    assert_eq!(YieldConventionProto::from_str_name("STREET"), Some(YieldConventionProto::Street));
    assert_eq!(YieldConventionProto::Compounded.as_str_name(), "COMPOUNDED");
}

#[test]
fn street_round_trips_on_bond_input() {
    let mut bond = BondInput::default();
    bond.set_yield_convention(YieldConventionProto::Street);
    let decoded = BondInput::decode(bond.encode_to_vec().as_slice()).unwrap();
    assert_eq!(decoded.yield_convention(), YieldConventionProto::Street);
    assert_eq!(decoded.yield_convention, 1);
}

#[test]
fn unset_reads_compounded() {
    let decoded = BondInput::decode(BondInput::default().encode_to_vec().as_slice()).unwrap();
    assert_eq!(decoded.yield_convention(), YieldConventionProto::Compounded);
    assert_eq!(decoded.yield_convention, 0);
}

#[test]
fn v1_1_62_request_bytes_decode_as_compounded() {
    let decoded = ValuationRequestProto::decode(from_hex(OLD_REQUEST_HEX).as_slice()).unwrap();
    let Some(Input::Bond(bond)) = decoded.product_input.and_then(|p| p.input) else {
        panic!("fixture carries product_input.bond");
    };
    assert_eq!(bond.yield_convention(), YieldConventionProto::Compounded);
    assert_eq!(bond.yield_convention, 0);
}
