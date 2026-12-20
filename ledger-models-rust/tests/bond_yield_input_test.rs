//! LM-571: `BondInput.yield_to_maturity` (3), an optional decimal in the units
//! of YIELD_TO_MATURITY. `None` is distinct from `Some(0)`, on the wire too; a
//! yield-only request passes `check_product_input`; both `clean_price` and the
//! yield set is one field-level `Validation` violation. TipsInput, FrnInput and
//! MbsInput carry no yield: a struct literal naming one would not compile.
//! See docs/adr/bond_yield_input.md.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::position::TaxLotProto;
use ledger_models::fintekkers::models::price::PriceProto;
use ledger_models::fintekkers::models::security::{
    BondDetailsProto, CouponFrequencyProto, CouponTypeProto, ProductTypeProto, SecurityProto,
};
use ledger_models::fintekkers::models::util::UuidProto;
use ledger_models::fintekkers::requests::valuation::product_input::Input;
use ledger_models::fintekkers::requests::valuation::{BondInput, CostBasisInput, ProductInput};
use ledger_models::fintekkers::wrappers::models::product_inputs::{
    check_product_input, for_security, MarketData, ProductInputError,
};
use prost::Message;

const FIELD: &str = "product_input.bond.yield_to_maturity";

fn security_uuid() -> UuidProto {
    let mut raw = vec![0u8; 16];
    raw[14] = 0x02;
    raw[15] = 0x3b; // 571
    UuidProto { raw_uuid: raw }
}

fn treasury_note() -> SecurityProto {
    SecurityProto {
        uuid: Some(security_uuid()),
        product_type: ProductTypeProto::TreasuryNote.into(),
        issuer_name: "LM-571".to_string(),
        bond_details: Some(BondDetailsProto {
            coupon_rate: Some(decimal("9.25")),
            coupon_type: CouponTypeProto::Fixed.into(),
            coupon_frequency: CouponFrequencyProto::Semiannually.into(),
            face_value: Some(decimal("100")),
            ..Default::default()
        }),
        ..Default::default()
    }
}

fn lots() -> CostBasisInput {
    CostBasisInput { lots: vec![TaxLotProto::default()], ..Default::default() }
}

fn bond(input: BondInput) -> ProductInput {
    ProductInput { input: Some(Input::Bond(input)) }
}

#[test]
fn unset_is_distinct_from_zero() {
    assert!(BondInput::default().yield_to_maturity.is_none());
    let zero = BondInput { yield_to_maturity: Some(decimal("0")), ..Default::default() };
    assert_eq!(zero.yield_to_maturity.as_ref().map(|d| d.canonical()), Some("0".to_string()));
}

#[test]
fn zero_yield_survives_the_wire() {
    let zero = bond(BondInput {
        security: Some(treasury_note()),
        yield_to_maturity: Some(decimal("0")),
        ..Default::default()
    });
    let back = ProductInput::decode(zero.encode_to_vec().as_slice()).unwrap();
    let Some(Input::Bond(b)) = back.input else { panic!("want bond") };
    assert_eq!(b.yield_to_maturity.map(|d| d.canonical()), Some("0".to_string()));

    let unset = bond(BondInput {
        security: Some(treasury_note()),
        clean_price: Some(decimal("85")),
        ..Default::default()
    });
    let back = ProductInput::decode(unset.encode_to_vec().as_slice()).unwrap();
    let Some(Input::Bond(b)) = back.input else { panic!("want bond") };
    assert!(b.yield_to_maturity.is_none());
}

#[test]
fn yield_only_request_passes() {
    let only = BondInput {
        security: Some(treasury_note()),
        yield_to_maturity: Some(decimal("0.152529")),
        ..Default::default()
    };
    check_product_input(&bond(only.clone())).unwrap();
    check_product_input(&bond(BondInput { cost_basis: Some(lots()), ..only })).unwrap();
}

#[test]
fn both_set_is_one_validation_violation() {
    for (price, yld) in [("85", "0.152529"), ("0", "0")] {
        let both = bond(BondInput {
            security: Some(treasury_note()),
            clean_price: Some(decimal(price)),
            yield_to_maturity: Some(decimal(yld)),
            ..Default::default()
        });
        match check_product_input(&both) {
            Err(ProductInputError::Validation(v)) => {
                assert_eq!(v.len(), 1);
                assert_eq!(v[0].field, FIELD);
                assert_eq!(v[0].object_id, Some(security_uuid()));
                assert!(v[0].message.contains("clean_price and yield_to_maturity are both set"));
            }
            other => panic!("want Validation, got {other:?}"),
        }
    }
}

#[test]
fn price_requests_keep_their_meaning() {
    let price = PriceProto { price: Some(decimal("85")), ..Default::default() };
    let built = for_security(&treasury_note(), &price, &MarketData::default()).unwrap();
    let Some(Input::Bond(b)) = built.input.clone() else { panic!("want bond") };
    assert!(b.clean_price.is_some());
    assert!(b.yield_to_maturity.is_none());
    check_product_input(&bond(BondInput { cost_basis: Some(lots()), ..b })).unwrap();
}
