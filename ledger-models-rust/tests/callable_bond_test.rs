//! LM-465: a bond carries `callable` and its first `call_date`. The call date
//! is never the maturity date: `maturity_date()` (the Rust equivalent of
//! Java's `getField(MATURITY_DATE)`) stays the legal final maturity.
//!
//! LM-550: `call_schedule` carries every call provision; `call_date` is
//! deprecated but still stored and read unchanged. These tests build legacy
//! bonds with the deprecated field on purpose.
#![allow(deprecated)]

use std::str::FromStr;

use chrono::NaiveDate;
use ledger_models::fintekkers::models::security::bond::CallTypeProto;
use ledger_models::fintekkers::models::security::{
    BondDetailsProto, IdentifierProto, IdentifierTypeProto, ProductTypeProto, SecurityProto,
};
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::wrappers::models::call_schedule::CallScheduleEntry;
use ledger_models::fintekkers::wrappers::models::raw_datamodel_object::RawDataModelObject;
use ledger_models::fintekkers::wrappers::models::security::{link_of_latest, SecurityWrapper};
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use prost::Message;
use rust_decimal::Decimal;

// 912810CK2, 10 3/8% Bonds of 2004-2009: called 2004-11-15, legal maturity 2009-11-15.
fn call_date() -> NaiveDate {
    NaiveDate::from_ymd_opt(2004, 11, 15).unwrap()
}

fn maturity() -> NaiveDate {
    NaiveDate::from_ymd_opt(2009, 11, 15).unwrap()
}

fn local_date(d: NaiveDate) -> LocalDateProto {
    use chrono::Datelike;
    LocalDateProto { year: d.year() as u32, month: d.month(), day: d.day() }
}

fn bond(callable: bool) -> SecurityProto {
    SecurityProto {
        product_type: ProductTypeProto::TreasuryBond as i32,
        issuer_name: "US Treasury".into(),
        identifiers: vec![IdentifierProto {
            identifier_type: IdentifierTypeProto::Cusip as i32,
            identifier_value: "912810CK2".into(),
            ..Default::default()
        }],
        bond_details: Some(BondDetailsProto {
            maturity_date: Some(local_date(maturity())),
            callable,
            call_date: callable.then(|| local_date(call_date())),
            ..Default::default()
        }),
        ..Default::default()
    }
}

fn decode(bytes: &[u8]) -> SecurityProto {
    SecurityProto::decode(bytes).unwrap()
}

/// Serializes through the wrapper's `encode`, parses the bytes and wraps them again.
fn rewrap(security: &SecurityWrapper) -> SecurityWrapper {
    SecurityWrapper::new(decode(&security.encode()))
}

#[test]
fn callable_bond_wire_round_trip_keeps_all_three_values() {
    let decoded = decode(&bond(true).encode_to_vec());
    let details = decoded.bond_details.as_ref().unwrap();
    assert!(details.callable);
    assert!(details.call_date.is_some());

    let security = SecurityWrapper::new(decoded);
    assert!(security.callable());
    assert_eq!(security.call_date(), Some(call_date()));
    assert_eq!(security.maturity_date(), Some(maturity()));
}

#[test]
fn callable_bond_resaved_through_wrapper_keeps_all_three_values() {
    let security = rewrap(&SecurityWrapper::new(bond(true)));
    assert!(security.callable());
    assert_eq!(security.call_date(), Some(call_date()));
    assert_eq!(security.maturity_date(), Some(maturity()));
}

#[test]
fn maturity_date_is_the_legal_maturity_not_the_call_date() {
    let security = rewrap(&SecurityWrapper::new(bond(true)));
    assert_eq!(security.maturity_date(), Some(maturity()));
    assert_ne!(security.maturity_date(), Some(call_date()));
}

#[test]
fn non_callable_bond_round_trip_leaves_call_date_unset() {
    let decoded = decode(&bond(false).encode_to_vec());
    let details = decoded.bond_details.as_ref().unwrap();
    assert!(!details.callable);
    assert!(details.call_date.is_none());

    let security = rewrap(&SecurityWrapper::new(decoded));
    assert!(!security.callable());
    assert_eq!(security.call_date(), None);
    assert_ne!(security.call_date(), NaiveDate::from_ymd_opt(1970, 1, 1));
    assert_eq!(security.maturity_date(), Some(maturity()));
}

#[test]
fn non_bond_security_is_not_callable_and_has_no_call_date() {
    for product_type in [
        ProductTypeProto::CommonStock,
        ProductTypeProto::Currency,
        ProductTypeProto::EquityIndex,
    ] {
        let proto = SecurityProto { product_type: product_type as i32, ..Default::default() };
        let security = SecurityWrapper::new(decode(&proto.encode_to_vec()));
        assert!(!security.callable(), "{product_type:?}");
        assert_eq!(security.call_date(), None, "{product_type:?}");
    }
}

// ---- LM-550: call_schedule ------------------------------------------------

fn ymd(y: i32, m: u32, d: u32) -> NaiveDate {
    NaiveDate::from_ymd_opt(y, m, d).unwrap()
}

fn dec(s: &str) -> Decimal {
    Decimal::from_str(s).unwrap()
}

/// CoreWeave 9.25% notes due 2030: make-whole at T+50 until the first call,
/// then steps of 104.625, 102.313 and par.
fn coreweave_schedule() -> Vec<CallScheduleEntry> {
    vec![
        CallScheduleEntry::new(Some(ymd(2025, 5, 27)), Some(dec("100")), CallTypeProto::MakeWhole, Some(dec("50"))),
        CallScheduleEntry::new(Some(ymd(2027, 6, 1)), Some(dec("104.625")), CallTypeProto::FromDate, None),
        CallScheduleEntry::new(Some(ymd(2028, 6, 1)), Some(dec("102.313")), CallTypeProto::FromDate, None),
        CallScheduleEntry::new(Some(ymd(2029, 6, 1)), Some(dec("100")), CallTypeProto::ParCall, None),
    ]
}

#[test]
fn call_schedule_round_trip() {
    let mut security = SecurityWrapper::new(bond(false));
    security.set_call_schedule(&coreweave_schedule()).unwrap();

    let read = rewrap(&security).call_schedule();
    assert_eq!(read.len(), 4);
    let expected = [
        (ymd(2025, 5, 27), "100", CallTypeProto::MakeWhole, Some("50")),
        (ymd(2027, 6, 1), "104.625", CallTypeProto::FromDate, None),
        (ymd(2028, 6, 1), "102.313", CallTypeProto::FromDate, None),
        (ymd(2029, 6, 1), "100", CallTypeProto::ParCall, None),
    ];
    for (i, (start, price, call_type, spread)) in expected.into_iter().enumerate() {
        let e = &read[i];
        assert_eq!(e.start_date, Some(start), "entry {i}");
        // Exact decimal, scale kept: 102.313 is never 102.31299...
        assert_eq!(e.price.map(|p| p.to_string()), Some(price.to_string()), "entry {i}");
        assert_eq!(e.call_type, call_type, "entry {i}");
        // Unset stays unset (None), never 0.
        assert_eq!(e.make_whole_spread_bps.map(|p| p.to_string()), spread.map(str::to_string), "entry {i}");
    }
    assert_eq!(read, coreweave_schedule());
}

#[test]
fn call_schedule_entry_with_no_start_date_or_price_round_trips_unset() {
    let mut security = SecurityWrapper::new(bond(false));
    security
        .set_call_schedule(&[CallScheduleEntry::new(None, None, CallTypeProto::OneTime, None)])
        .unwrap();

    let decoded = decode(&security.encode());
    let raw = &decoded.bond_details.as_ref().unwrap().call_schedule[0];
    assert!(raw.start_date.is_none());
    assert!(raw.price.is_none());
    assert!(raw.make_whole_spread_bps.is_none());

    let read = SecurityWrapper::new(decoded).call_schedule();
    assert_eq!(read, vec![CallScheduleEntry::new(None, None, CallTypeProto::OneTime, None)]);
}

#[test]
fn set_call_schedule_on_a_link_is_a_typed_input_error() {
    let mut link = SecurityWrapper::new(link_of_latest(uuid::Uuid::new_v4()));
    let err = link.set_call_schedule(&coreweave_schedule()).unwrap_err();
    assert!(matches!(err, Error::Validation(_)), "{err:?}");
    assert_eq!(err.violations()[0].field, "bond_details.call_schedule");
    // Nothing was written to the link.
    assert!(link.proto.bond_details.is_none());
}

#[test]
fn legacy_call_date_only() {
    let original = bond(true).encode_to_vec();

    let security = SecurityWrapper::new(decode(&original));
    assert_eq!(security.call_date(), Some(call_date()));
    assert!(security.call_schedule().is_empty());
    // Stored bonds read back unchanged: the getters write nothing.
    assert_eq!(security.encode(), original);
}

#[test]
fn call_date_and_call_schedule_never_derive_from_each_other() {
    let mut proto = bond(true);
    proto.bond_details.as_mut().unwrap().call_date = Some(local_date(ymd(2027, 1, 1)));
    let mut security = SecurityWrapper::new(proto);
    security
        .set_call_schedule(&[CallScheduleEntry::new(Some(ymd(2028, 6, 1)), Some(dec("100")), CallTypeProto::ParCall, None)])
        .unwrap();

    let read = rewrap(&security);
    assert_eq!(read.call_date(), Some(ymd(2027, 1, 1)));
    let schedule = read.call_schedule();
    assert_eq!(schedule.len(), 1);
    assert_eq!(schedule[0].call_type, CallTypeProto::ParCall);
    assert_eq!(schedule[0].start_date, Some(ymd(2028, 6, 1)));
}
