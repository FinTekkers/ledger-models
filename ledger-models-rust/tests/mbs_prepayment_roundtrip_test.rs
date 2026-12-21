//! LM-597 — the PSA speed override and the model yield are LM-590's
//! `MbsInput` `prepayment = 11` (convention PSA, source USER) and
//! `model_yield = 15`; LM-597 adds `ValuationResponseProto`
//! `psa_speed_used = 90` (`DecimalValueProto`). WAL is LM-595's
//! `WEIGHTED_AVERAGE_LIFE`: `MeasureProto` has exactly one average-life
//! measure. Nothing defaults a speed, a yield or `psa_speed_used`. Parity with Python test_lm597_mbs_prepayment.py, Java
//! MbsPrepaymentInputsRoundtripTest and JS mbs_prepayment.test.ts.
//! Reads the checked-in descriptor set, so runs only with
//! `cargo test --features test-utils`.

mod common;
use common::{decimal, Canonical};

use std::collections::BTreeMap;

use ledger_models::fintekkers::models::security::{MbsExtensionProto, ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::proto::LEDGER_MODELS_PROTO_FILE_DESCRIPTOR_SET;
use ledger_models::fintekkers::requests::valuation::{
    product_input::Input, MbsInput, PrepaymentAssumptionProto, PrepaymentConventionProto, PrepaymentSourceProto,
    ProductInput, ValuationResponseProto,
};
use prost::Message;
use prost_reflect::{DescriptorPool, Kind, MessageDescriptor};

const MBS_INPUT: &str = "fintekkers.requests.valuation.MbsInput";
const RESPONSE: &str = "fintekkers.requests.valuation.ValuationResponseProto";
const DECIMAL: &str = "fintekkers.models.util.DecimalValueProto";
const PREPAYMENT: &str = "fintekkers.requests.valuation.PrepaymentAssumptionProto";

fn pool() -> DescriptorPool {
    DescriptorPool::decode(LEDGER_MODELS_PROTO_FILE_DESCRIPTOR_SET).expect("descriptor set")
}

fn message(pool: &DescriptorPool, name: &str) -> MessageDescriptor {
    pool.get_message_by_name(name).unwrap_or_else(|| panic!("no message {name}"))
}

fn number(pool: &DescriptorPool, msg: &str, field: &str) -> u32 {
    message(pool, msg).get_field_by_name(field).unwrap_or_else(|| panic!("{msg} has no {field}")).number()
}

fn mbs_security() -> SecurityProto {
    SecurityProto {
        product_type: ProductTypeProto::MortgageBacked as i32,
        mbs_extension: Some(MbsExtensionProto {
            pool_number: "FN AS1234".to_string(),
            current_factor: Some(decimal("0.8125")),
            ..Default::default()
        }),
        ..Default::default()
    }
}

// ---------- metric 1: both inputs round-trip, numbered in 10-19 ----------

#[test]
fn mbs_inputs_round_trip_and_are_numbered_10_to_19() {
    let original = ProductInput {
        input: Some(Input::Mbs(MbsInput {
            security: Some(mbs_security()),
            prepayment: Some(PrepaymentAssumptionProto {
                convention: PrepaymentConventionProto::Psa as i32,
                speed: Some(decimal("150")),
                source: PrepaymentSourceProto::User as i32,
            }),
            model_yield: Some(decimal("5.1")),
            ..Default::default()
        })),
    };

    let parsed = ProductInput::decode(original.encode_to_vec().as_slice()).expect("decode");

    let Some(Input::Mbs(mbs)) = &parsed.input else { panic!("not mbs: {parsed:?}") };
    let prepayment = mbs.prepayment.as_ref().expect("prepayment");
    assert_eq!(prepayment.convention, PrepaymentConventionProto::Psa as i32);
    assert_eq!(prepayment.source, PrepaymentSourceProto::User as i32);
    assert_eq!(prepayment.speed.as_ref().expect("speed").canonical(), "150");
    assert_eq!(mbs.model_yield.as_ref().expect("model_yield").canonical(), "5.1");
    assert_eq!(parsed, original);
    let pool = pool();
    assert!((10..=19).contains(&number(&pool, MBS_INPUT, "prepayment")));
    assert!((10..=19).contains(&number(&pool, MBS_INPUT, "model_yield")));
}

// ---------- R3: exact numbers and types; existing numbers unchanged ----------

#[test]
fn fields_have_exact_numbers_and_types() {
    let pool = pool();
    for (msg, field, expected, type_name) in [
        (MBS_INPUT, "prepayment", 11, PREPAYMENT),
        (MBS_INPUT, "model_yield", 15, DECIMAL),
        (RESPONSE, "psa_speed_used", 90, DECIMAL),
    ] {
        let f = message(&pool, msg).get_field_by_name(field).unwrap_or_else(|| panic!("{msg} has no {field}"));
        assert_eq!(f.number(), expected, "{msg}.{field}");
        match f.kind() {
            Kind::Message(m) => assert_eq!(m.full_name(), type_name, "{msg}.{field}"),
            other => panic!("{msg}.{field} is {other:?}"),
        }
    }
}

#[test]
fn existing_mbs_input_numbers_unchanged() {
    let by_name: BTreeMap<String, u32> =
        message(&pool(), MBS_INPUT).fields().map(|f| (f.name().to_string(), f.number())).collect();
    let expected: BTreeMap<String, u32> = [
        ("security", 1),
        ("clean_price", 2),
        ("history", 10),
        ("prepayment", 11),
        ("pass_through_rate", 12),
        ("payment_delay_days", 13),
        ("program", 14),
        ("model_yield", 15),
        ("cost_basis", 20),
    ]
    .into_iter()
    .map(|(n, v)| (n.to_string(), v))
    .collect();
    assert_eq!(by_name, expected);
}

// ---------- metric 2: psa_speed_used round-trips unchanged ----------

#[test]
fn psa_speed_used_round_trips() {
    let original = ValuationResponseProto { psa_speed_used: Some(decimal("150")), ..Default::default() };

    let parsed = ValuationResponseProto::decode(original.encode_to_vec().as_slice()).expect("decode");

    assert_eq!(parsed.psa_speed_used.as_ref().expect("psa_speed_used").canonical(), "150");
    assert_eq!(parsed, original);
}

// ---------- R4: unset stays unset (no default speed, yield or speed used) ----------

#[test]
fn unset_speed_and_yield_stay_unset() {
    let original = ProductInput {
        input: Some(Input::Mbs(MbsInput {
            security: Some(mbs_security()),
            clean_price: Some(decimal("101.5")),
            ..Default::default()
        })),
    };

    let parsed = ProductInput::decode(original.encode_to_vec().as_slice()).expect("decode");

    let Some(Input::Mbs(mbs)) = &parsed.input else { panic!("not mbs: {parsed:?}") };
    assert_eq!(mbs.clean_price.as_ref().expect("clean_price").canonical(), "101.5");
    assert_eq!(mbs.prepayment, None);
    assert_eq!(mbs.model_yield, None);
}

#[test]
fn fresh_response_has_no_psa_speed_used() {
    let parsed =
        ValuationResponseProto::decode(ValuationResponseProto::default().encode_to_vec().as_slice()).expect("decode");

    assert_eq!(parsed.psa_speed_used, None);
}

// ---------- metric 3 + R5: WAL is LM-595's WEIGHTED_AVERAGE_LIFE ----------

#[test]
fn measure_proto_has_exactly_one_average_life_measure() {
    let measure = pool().get_enum_by_name("fintekkers.models.position.MeasureProto").expect("MeasureProto");
    let names: Vec<String> = measure
        .values()
        .map(|v| v.name().to_string())
        .filter(|n| n.contains("AVERAGE_LIFE") || n.contains("WAL"))
        .collect();
    assert_eq!(names, vec!["WEIGHTED_AVERAGE_LIFE".to_string()]);
}
