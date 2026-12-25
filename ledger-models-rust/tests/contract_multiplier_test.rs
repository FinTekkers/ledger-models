//! LM-686: `contract_multiplier` is 1 for every non-option and the option's
//! multiplier for an option; an option with no usable multiplier is the
//! typed input error. Also: `PriceProto.source_reference` and
//! `ProductInput.option` round-trip through bytes.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::price::PriceProto;
use ledger_models::fintekkers::models::security::option_details_proto::{ExerciseStyle, OptionType, SettlementType};
use ledger_models::fintekkers::models::security::security_proto::NonBondDetails;
use ledger_models::fintekkers::models::security::{
    BondDetailsProto, CashDetailsProto, EquityDetailsProto, OptionDetailsProto, ProductTypeProto, SecurityProto,
};
use ledger_models::fintekkers::models::util::{DecimalValueProto, LocalDateProto, UuidProto};
use ledger_models::fintekkers::requests::valuation::product_input::Input;
use ledger_models::fintekkers::requests::valuation::{OptionInput, ProductInput};
use ledger_models::fintekkers::wrappers::models::contract_multiplier::{
    contract_multiplier, OPTION_MULTIPLIER_INVALID,
};
use ledger_models::fintekkers::wrappers::models::option_rules::OPTION_MULTIPLIER_MISSING;
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use prost::Message;
use rust_decimal::Decimal;

fn uuid(n: u8) -> UuidProto {
    UuidProto { raw_uuid: vec![n; 16] }
}

/// The AMZN 265 call expiring 2026-10-16, with `multiplier`.
fn amazon_call(multiplier: Option<DecimalValueProto>) -> SecurityProto {
    SecurityProto {
        uuid: Some(uuid(7)),
        product_type: ProductTypeProto::EquityVanilla as i32,
        non_bond_details: Some(NonBondDetails::OptionDetails(Box::new(OptionDetailsProto {
            option_type: OptionType::Call as i32,
            strike: Some(decimal("265")),
            expiry_date: Some(LocalDateProto { year: 2026, month: 10, day: 16 }),
            exercise_style: ExerciseStyle::American as i32,
            multiplier,
            settlement_type: SettlementType::Physical as i32,
            underlier: Some(Box::new(SecurityProto { is_link: true, uuid: Some(uuid(9)), ..Default::default() })),
            root_symbol: "AMZN".to_string(),
            underlier_product_type: ProductTypeProto::CommonStock as i32,
        }))),
        ..Default::default()
    }
}

fn assert_one(security: SecurityProto) {
    assert_eq!(contract_multiplier(&security).expect("non-option"), Decimal::ONE);
}

#[test]
fn equity_bond_and_cash_return_one() {
    assert_one(SecurityProto {
        product_type: ProductTypeProto::CommonStock as i32,
        non_bond_details: Some(NonBondDetails::EquityDetails(EquityDetailsProto::default())),
        ..Default::default()
    });
    assert_one(SecurityProto {
        product_type: ProductTypeProto::TreasuryNote as i32,
        bond_details: Some(BondDetailsProto { face_value: Some(decimal("1000")), ..Default::default() }),
        ..Default::default()
    });
    assert_one(SecurityProto {
        product_type: ProductTypeProto::Currency as i32,
        non_bond_details: Some(NonBondDetails::CashDetails(CashDetailsProto::default())),
        ..Default::default()
    });
}

#[test]
fn option_returns_its_multiplier() {
    assert_eq!(contract_multiplier(&amazon_call(Some(decimal("100")))).unwrap(), Decimal::from(100));
    assert_eq!(contract_multiplier(&amazon_call(Some(decimal("102")))).unwrap(), Decimal::from(102));
}

/// The code of the typed input error's one violation, on option_details.multiplier.
fn only_violation_code(security: &SecurityProto) -> String {
    match contract_multiplier(security) {
        Err(Error::Validation(v)) => {
            assert_eq!(v.len(), 1, "{v:?}");
            assert_eq!(v[0].field, "option_details.multiplier");
            assert_eq!(v[0].object_id, Some(uuid(7)));
            assert!(!v[0].message.is_empty());
            v[0].code.clone()
        }
        other => panic!("expected Error::Validation, got {other:?}"),
    }
}

#[test]
fn option_with_no_multiplier_is_the_typed_input_error() {
    assert_eq!(only_violation_code(&amazon_call(None)), OPTION_MULTIPLIER_MISSING);
    assert_eq!(only_violation_code(&amazon_call(Some(DecimalValueProto::default()))), OPTION_MULTIPLIER_MISSING);
    // An option product type with no option_details.
    let mut no_details = amazon_call(Some(decimal("100")));
    no_details.non_bond_details = None;
    assert_eq!(only_violation_code(&no_details), OPTION_MULTIPLIER_MISSING);
}

#[test]
fn zero_or_negative_multiplier_is_the_same_typed_input_error() {
    for value in ["0", "0.00", "-100"] {
        assert_eq!(only_violation_code(&amazon_call(Some(decimal(value)))), OPTION_MULTIPLIER_INVALID, "{value}");
    }
}

#[test]
fn source_reference_round_trips_and_reads_unset_without_it() {
    let price = PriceProto {
        price: Some(decimal("1.42")),
        source_reference: Some("broker ticket 4417".to_string()),
        ..Default::default()
    };
    let back = PriceProto::decode(price.encode_to_vec().as_slice()).unwrap();
    assert_eq!(back.source_reference.as_deref(), Some("broker ticket 4417"));
    assert_eq!(back, price);

    let none = PriceProto { price: Some(decimal("1.42")), ..Default::default() };
    assert_eq!(PriceProto::decode(none.encode_to_vec().as_slice()).unwrap().source_reference, None);
}

#[test]
fn option_input_round_trips() {
    let input = ProductInput {
        input: Some(Input::Option(OptionInput {
            security: Some(amazon_call(Some(decimal("100")))),
            unit_price: Some(decimal("1.42")),
            ..Default::default()
        })),
    };
    let back = ProductInput::decode(input.encode_to_vec().as_slice()).unwrap();
    match &back.input {
        Some(Input::Option(o)) => assert_eq!(o.unit_price.as_ref().unwrap().canonical(), "1.42"),
        other => panic!("expected the option input type, got {other:?}"),
    }
    assert_eq!(back, input);
}
