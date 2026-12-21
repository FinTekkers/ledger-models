//! LM-585 — the P&L contract on the wire.
//!
//! P&L warnings on PositionProto.warnings round-trip equal (metric 2). Since
//! the 21 Dec owner ruling (LS-131) each warning is a WarningProto in the
//! warnings of the position it is about, with measure set to the measure it
//! is about, or unset when it is about the whole position. Measures and codes
//! are named, never numbered.
//! (WarningProto.position_warning and PositionProto.price_used were removed on
//! 21 Dec, fields 3 and 23 reserved.)

mod common;

use ledger_models::fintekkers::models::position::{MeasureProto, PositionProto};
use ledger_models::fintekkers::requests::util::errors::{ErrorCode, WarningProto};
use prost::Message;

const CODES: [&str; 6] = [
    "STALE_PRICE",
    "NO_PRICE",
    "ZERO_COST",
    "UNSUPPORTED_IN_VIEW",
    "TIPS_NO_CPI",
    "FRN_NO_FIXING",
];

fn code(name: &str) -> ErrorCode {
    ErrorCode::from_str_name(name).unwrap_or_else(|| panic!("{name} is not an ErrorCode"))
}

fn warning(code_name: &str, measure: Option<MeasureProto>) -> WarningProto {
    WarningProto {
        code: code(code_name) as i32,
        measure: measure.map_or(0, |m| m as i32),
        ..Default::default()
    }
}

fn position(warnings: Vec<WarningProto>) -> PositionProto {
    PositionProto { warnings, ..Default::default() }
}

fn roundtrip<M: Message + Default>(message: &M) -> M {
    M::decode(message.encode_to_vec().as_slice()).expect("decode")
}

#[test]
fn position_warnings_roundtrip_for_each_code() {
    for name in CODES {
        let p = position(vec![warning(name, Some(MeasureProto::ProfitLoss))]);
        let back = roundtrip(&p);
        assert_eq!(back, p, "{name}");
        assert_eq!(back.warnings.len(), 1, "{name}");
        assert_eq!(back.warnings[0].code(), code(name), "{name}");
        assert_eq!(back.warnings[0].measure(), MeasureProto::ProfitLoss, "{name}");
    }
}

#[test]
fn warning_with_and_without_a_measure_roundtrip() {
    let p = position(vec![
        warning("UNSUPPORTED_IN_VIEW", Some(MeasureProto::RealizedProfitLoss)),
        warning("NO_PRICE", None),
    ]);
    let back = roundtrip(&p);
    assert_eq!(back, p);
    assert_eq!(back.warnings[0].code(), ErrorCode::UnsupportedInView);
    assert_eq!(back.warnings[0].measure(), MeasureProto::RealizedProfitLoss);
    // Unset: about the whole position.
    assert_eq!(back.warnings[1].code(), ErrorCode::NoPrice);
    assert_eq!(back.warnings[1].measure(), MeasureProto::UnknownMeasure);
}

#[test]
fn no_warnings_reads_back_empty() {
    let back = roundtrip(&PositionProto::default());
    assert!(back.warnings.is_empty());
}
