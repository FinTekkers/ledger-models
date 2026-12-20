//! LM-551 — the call yields contract.
//!
//! The golden cb7 response (four redemption candidates, maturity last) keeps
//! call_yields (70), every entry's redemption_date, price, call_type and
//! redemption_yield in order, and yield_to_worst_date (71) through a
//! round-trip. A CALLABLE_WITHOUT_SCHEDULE response round-trips with no
//! call_yields and no worst date. ledger-models computes no yield: the values
//! are the approved golden cases, as VS-199 writes them.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::position::{MeasureMapEntry, MeasureProto};
use ledger_models::fintekkers::models::security::bond::CallTypeProto;
use ledger_models::fintekkers::models::util::LocalDateProto;
use ledger_models::fintekkers::requests::util::errors::{
    ErrorCode, ErrorProto, Message as Detail, SummaryProto, WarningProto,
};
use ledger_models::fintekkers::requests::valuation::{CallYieldProto, ValuationResponseProto};
use prost::Message;

fn date(year: u32, month: u32, day: u32) -> LocalDateProto {
    LocalDateProto { year, month, day }
}

fn entry(
    redemption_date: LocalDateProto,
    price: &str,
    call_type: CallTypeProto,
    redemption_yield: &str,
) -> CallYieldProto {
    CallYieldProto {
        redemption_date: Some(redemption_date),
        price: Some(decimal(price)),
        call_type: call_type as i32,
        redemption_yield: Some(decimal(redemption_yield)),
    }
}

/// Golden cb7: yields 6.257405%, 5.694154%, 5.53459%, 5.722651% as 0-1 decimals.
const CB7: [(&str, &str, CallTypeProto, &str); 4] = [
    ("2027-12-15", "103.5", CallTypeProto::OneTime, "0.06257405"),
    ("2028-12-15", "101.75", CallTypeProto::OneTime, "0.05694154"),
    ("2029-12-15", "100", CallTypeProto::OneTime, "0.0553459"),
    (
        "2030-06-15",
        "100",
        CallTypeProto::UnknownCallType,
        "0.05722651",
    ),
];

fn parse_date(iso: &str) -> LocalDateProto {
    let parts: Vec<u32> = iso
        .split('-')
        .map(|p| p.parse().expect("date part"))
        .collect();
    date(parts[0], parts[1], parts[2])
}

fn iso(d: &LocalDateProto) -> String {
    format!("{:04}-{:02}-{:02}", d.year, d.month, d.day)
}

fn cb7_response() -> ValuationResponseProto {
    ValuationResponseProto {
        measure_results: vec![
            MeasureMapEntry {
                measure: MeasureProto::YieldToWorst as i32,
                measure_decimal_value: Some(decimal("0.0553459")),
            },
            MeasureMapEntry {
                measure: MeasureProto::YieldToNextCall as i32,
                measure_decimal_value: Some(decimal("0.06257405")),
            },
        ],
        call_yields: CB7
            .iter()
            .map(|(d, p, t, y)| entry(parse_date(d), p, *t, y))
            .collect(),
        yield_to_worst_date: Some(date(2029, 12, 15)),
        summary: Some(SummaryProto {
            warnings: vec![WarningProto {
                code: ErrorCode::NoCallAfterSettlement as i32,
                detail: None,
                ..Default::default()
            }],
            ..Default::default()
        }),
        ..Default::default()
    }
}

#[test]
fn measure_and_error_code_numbers() {
    assert_eq!(MeasureProto::YieldToWorst as i32, 33);
    assert_eq!(MeasureProto::YieldToNextCall as i32, 34);
    assert_eq!(
        MeasureProto::from_i32(32),
        Some(MeasureProto::TaxProfitLoss)
    );
    assert_eq!(MeasureProto::from_i32(31), None);
    assert_eq!(ErrorCode::CallableWithoutSchedule as i32, 2);
    assert_eq!(ErrorCode::NoCallAfterSettlement as i32, 3);
}

/// Field numbers 1-4 and 70/71 on the wire: each tag is (number << 3) | 2.
#[test]
fn field_numbers_on_the_wire() {
    let one = CallYieldProto {
        redemption_date: Some(date(2027, 12, 15)),
        ..Default::default()
    };
    assert_eq!(one.encode_to_vec()[0], (1 << 3) | 2);
    let price = CallYieldProto {
        price: Some(decimal("100")),
        ..Default::default()
    };
    assert_eq!(price.encode_to_vec()[0], (2 << 3) | 2);
    // call_type is a varint (wire type 0).
    let call_type = CallYieldProto {
        call_type: CallTypeProto::OneTime as i32,
        ..Default::default()
    };
    assert_eq!(call_type.encode_to_vec(), vec![3 << 3, 1]);
    let yld = CallYieldProto {
        redemption_yield: Some(decimal("0.05")),
        ..Default::default()
    };
    assert_eq!(yld.encode_to_vec()[0], (4 << 3) | 2);

    let yields = ValuationResponseProto {
        call_yields: vec![CallYieldProto::default()],
        ..Default::default()
    };
    assert_eq!(yields.encode_to_vec(), vec![0xB2, 0x04, 0x00]); // field 70, empty entry
    let worst = ValuationResponseProto {
        yield_to_worst_date: Some(LocalDateProto::default()),
        ..Default::default()
    };
    assert_eq!(worst.encode_to_vec(), vec![0xBA, 0x04, 0x00]); // field 71
}

#[test]
fn cb7_call_yields_round_trip_in_order_with_maturity_last() {
    let response = cb7_response();
    let decoded = ValuationResponseProto::decode(response.encode_to_vec().as_slice()).unwrap();
    assert_eq!(decoded, response);

    assert_eq!(decoded.call_yields.len(), CB7.len());
    for (i, (e, (d, p, t, y))) in decoded.call_yields.iter().zip(CB7.iter()).enumerate() {
        assert_eq!(
            iso(e.redemption_date.as_ref().expect("date")),
            *d,
            "date {i}"
        );
        assert_eq!(
            e.price.as_ref().expect("price").canonical(),
            *p,
            "price {i}"
        );
        assert_eq!(e.call_type, *t as i32, "call_type {i}");
        assert_eq!(
            e.redemption_yield.as_ref().expect("yield").canonical(),
            *y,
            "redemption_yield {i}"
        );
    }
    let last = decoded.call_yields.last().expect("maturity entry");
    assert_eq!(last.redemption_date, Some(date(2030, 6, 15)));
    assert_eq!(last.call_type, CallTypeProto::UnknownCallType as i32);

    assert_eq!(decoded.yield_to_worst_date, Some(date(2029, 12, 15)));
    let warnings = &decoded.summary.as_ref().expect("summary").warnings;
    assert_eq!(warnings[0].code, ErrorCode::NoCallAfterSettlement as i32);
}

#[test]
fn callable_without_schedule_response_round_trips() {
    let response = ValuationResponseProto {
        summary: Some(SummaryProto {
            errors: vec![ErrorProto {
                code: ErrorCode::CallableWithoutSchedule as i32,
                detail: Some(Detail {
                    message_for_developer: "callable bond has no usable call schedule".to_string(),
                    ..Default::default()
                }),
                ..Default::default()
            }],
            ..Default::default()
        }),
        ..Default::default()
    };
    let decoded = ValuationResponseProto::decode(response.encode_to_vec().as_slice()).unwrap();
    let errors = &decoded.summary.as_ref().expect("summary").errors;
    assert_eq!(errors.len(), 1);
    assert_eq!(errors[0].code, ErrorCode::CallableWithoutSchedule as i32);
    assert!(decoded.call_yields.is_empty());
    assert!(decoded.measure_results.is_empty());
    assert_eq!(decoded.yield_to_worst_date, None);
}
