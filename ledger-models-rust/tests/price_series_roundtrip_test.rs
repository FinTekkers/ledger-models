//! LM-592: the price-series request, valuation input and response round-trip
//! unchanged. Tolerance is zero: decoded equals the original, decimal scale
//! included. Parity with Java PriceSeriesRoundtripTest, Python
//! test_lm592_price_series.py and JS lm592_price_series.test.ts.

mod common;
use common::{decimal, Canonical};

use ledger_models::fintekkers::models::price::{PriceSeriesBasisProto, PriceSeriesPointProto, PriceSeriesProto};
use ledger_models::fintekkers::models::security::corporate_action::{DividendProto, DividendTypeProto, SplitProto};
use ledger_models::fintekkers::models::security::SecurityProto;
use ledger_models::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, ObjectTypeProto, UuidProto};
use ledger_models::fintekkers::requests::price::{PriceSeriesRequestProto, PriceSeriesResponseProto};
use ledger_models::fintekkers::requests::valuation::PriceSeriesInputProto;
use ledger_models::fintekkers::wrappers::util::object_types::{read_type, stamp_own};
use prost::Message;
use std::collections::HashMap;
use uuid::Uuid;

const BASES: [PriceSeriesBasisProto; 3] =
    [PriceSeriesBasisProto::Raw, PriceSeriesBasisProto::PriceReturn, PriceSeriesBasisProto::TotalReturn];

fn bases() -> Vec<i32> {
    BASES.iter().map(|b| *b as i32).collect()
}

fn security() -> UuidProto {
    UuidProto { raw_uuid: Uuid::parse_str("5f0c6a1e-3b8d-4c2a-9e47-1d2b3c4d5e6f").unwrap().as_bytes().to_vec() }
}

fn id(n: u128) -> UuidProto {
    UuidProto { raw_uuid: Uuid::from_u128(n).as_bytes().to_vec() }
}

fn as_of() -> LocalTimestampProto {
    LocalTimestampProto {
        timestamp: Some(prost_types::Timestamp { seconds: 1_709_683_200, nanos: 500 }),
        time_zone: "America/New_York".to_string(),
    }
}

fn day(d: u32) -> LocalDateProto {
    LocalDateProto { year: 2024, month: 3, day: d }
}

fn point(d: u32, value: &str) -> PriceSeriesPointProto {
    PriceSeriesPointProto { date: Some(day(d)), value: Some(decimal(value)) }
}

fn request() -> PriceSeriesRequestProto {
    stamp_own(PriceSeriesRequestProto {
        security_id: Some(security()),
        start_date: Some(day(1)),
        end_date: Some(day(5)),
        bases: bases(),
        as_of: Some(as_of()),
        ..Default::default()
    })
}

fn input() -> PriceSeriesInputProto {
    let dividend = DividendProto {
        uuid: Some(id(1)),
        as_of: Some(as_of()),
        security_id: Some(security()),
        ex_date: Some(day(5)),
        pay_date: Some(day(20)),
        amount: Some(decimal("0.50")),
        settlement_currency: Some(SecurityProto { is_link: true, uuid: Some(id(2)), ..Default::default() }),
        dividend_type: DividendTypeProto::Regular as i32,
        ..Default::default()
    };
    let split = SplitProto {
        uuid: Some(id(3)),
        as_of: Some(as_of()),
        security_id: Some(security()),
        ex_date: Some(day(4)),
        from_quantity: Some(decimal("1")),
        to_quantity: Some(decimal("2")),
        ..Default::default()
    };
    stamp_own(PriceSeriesInputProto {
        security_id: Some(security()),
        start_date: Some(day(1)),
        end_date: Some(day(5)),
        bases: bases(),
        as_of: Some(as_of()),
        closes: vec![point(1, "100.00"), point(4, "50.50"), point(5, "51.00")],
        dividends: vec![dividend],
        splits: vec![split],
        ..Default::default()
    })
}

fn series(basis: PriceSeriesBasisProto, values: [&str; 3]) -> PriceSeriesProto {
    PriceSeriesProto {
        basis: basis as i32,
        points: vec![point(1, values[0]), point(4, values[1]), point(5, values[2])],
    }
}

fn response() -> PriceSeriesResponseProto {
    stamp_own(PriceSeriesResponseProto {
        security_id: Some(security()),
        series: vec![
            series(PriceSeriesBasisProto::Raw, ["100.00", "50.50", "51.00"]),
            series(PriceSeriesBasisProto::PriceReturn, ["50.000000", "50.50", "51.000000"]),
            series(PriceSeriesBasisProto::TotalReturn, ["50.000000", "50.500000", "51.500000"]),
        ],
        ..Default::default()
    })
}

#[test]
fn request_round_trips_unchanged() {
    let original = request();
    let decoded = PriceSeriesRequestProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(decoded, original);
    assert_eq!(read_type(&decoded), ObjectTypeProto::ObjectTypePriceSeriesRequest);
    assert_eq!(decoded.bases, bases());
}

#[test]
fn input_round_trips_with_real_corporate_actions() {
    let original = input();
    let decoded = PriceSeriesInputProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(decoded, original);
    assert_eq!(read_type(&decoded), ObjectTypeProto::ObjectTypePriceSeriesInput);
    assert_eq!(decoded.bases, bases());
    assert_eq!(decoded.dividends.len(), 1);
    assert_ne!(decoded.dividends[0], DividendProto::default());
    assert_eq!(decoded.dividends[0].amount.as_ref().unwrap().canonical(), "0.50");
    assert_eq!(decoded.splits.len(), 1);
    assert_ne!(decoded.splits[0], SplitProto::default());
    assert_eq!(decoded.splits[0].to_quantity.as_ref().unwrap().canonical(), "2");
}

#[test]
fn response_round_trips_with_one_series_per_basis() {
    let original = response();
    let decoded = PriceSeriesResponseProto::decode(original.encode_to_vec().as_slice()).unwrap();
    assert_eq!(decoded, original);
    assert_eq!(read_type(&decoded), ObjectTypeProto::ObjectTypePriceSeriesResponse);

    assert_eq!(decoded.series.iter().map(|s| s.basis).collect::<Vec<_>>(), bases());
    let by_basis: HashMap<&str, &PriceSeriesProto> = decoded
        .series
        .iter()
        .map(|s| (PriceSeriesBasisProto::from_i32(s.basis).unwrap().as_str_name(), s))
        .collect();
    assert_eq!(by_basis.len(), 3);
    for name in ["RAW", "PRICE_RETURN", "TOTAL_RETURN"] {
        assert!(by_basis[name].points.len() >= 2, "{name}");
    }

    // 50.50 keeps scale 2 after decoding.
    let raw = &by_basis["RAW"].points[1];
    let value = raw.value.as_ref().unwrap();
    assert_eq!(value.scale, 2);
    assert_eq!(value.canonical(), "50.50");
    assert_eq!(raw.date, Some(day(4)));
}
