//! LM-588 — MBS pool-month metrics and program conventions. `MbsProgramProto`,
//! `MbsExtensionProto.program`, hierarchy.json `mbs_program_conventions` and
//! the `mbs_program` loader. Parity with Python test_mbs_program.py, Java
//! MbsProgramsTest and JS mbs_program.test.ts.
//!
//! Expected values are the LM-588 metric's literals and
//! ledger-models-protos/fixtures/mbs_program_cases.json, never the code under
//! test. Only the crate's public paths are used.

use ledger_models::fintekkers::models::security::bond::AgencyProto;
use ledger_models::fintekkers::models::security::{
    DayCountConventionProto, MbsExtensionProto, MbsProgramProto, ProductTypeProto, SecurityMetricTypeProto,
    SecurityProto,
};
use ledger_models::fintekkers::wrappers::models::day_count::default_day_count_for;
use ledger_models::fintekkers::wrappers::models::mbs_program::{
    convention_for, convention_for_security, parse_mbs_program_conventions, shipped_mbs_program_conventions,
};
use ledger_models::fintekkers::wrappers::models::mortgage_backed_security::MortgageBackedSecurity;
use ledger_models::fintekkers::wrappers::models::product_inputs::ProductInputError;
use prost::Message;
use serde_json::{json, Value};

fn read_json(relative: &str) -> Value {
    let path = format!("{}/{relative}", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("parse {path}: {e}"))
}

fn mbs(ext: MbsExtensionProto) -> SecurityProto {
    SecurityProto {
        product_type: ProductTypeProto::MortgageBacked as i32,
        mbs_extension: Some(ext),
        ..Default::default()
    }
}

fn program(p: MbsProgramProto) -> MbsExtensionProto {
    MbsExtensionProto { program: p as i32, ..Default::default() }
}

fn row(delay: i64, day_count: &str) -> Value {
    json!({"payment_delay_days": delay, "record_date_rule": "LAST_BUSINESS_DAY_PRIOR_MONTH", "day_count": day_count})
}

fn assert_input_error<T: std::fmt::Debug>(result: Result<T, ProductInputError>, field: &str) {
    match result {
        Err(ProductInputError::Validation(v)) => assert_eq!(v[0].field, field),
        other => panic!("expected a Validation error on {field}, got {other:?}"),
    }
}

// ---------- metric 2: delays, record rule and 30/360 for all five ----------

#[test]
fn shipped_table_has_the_metric_literals() {
    for (p, delay) in [
        (MbsProgramProto::Umbs, 55),
        (MbsProgramProto::Fnma, 55),
        (MbsProgramProto::FhlmcGold, 45),
        (MbsProgramProto::GnmaI, 45),
        (MbsProgramProto::GnmaIi, 50),
    ] {
        let c = convention_for(p as i32).unwrap();
        assert_eq!(c.payment_delay_days, delay, "{p:?}");
        assert_eq!(c.record_date_rule, "LAST_BUSINESS_DAY_PRIOR_MONTH", "{p:?}");
        assert_eq!(c.day_count, DayCountConventionProto::Thirty360Us, "{p:?}");
    }
}

#[test]
fn shipped_table_matches_the_golden_cases() {
    let cases = read_json("../ledger-models-protos/fixtures/mbs_program_cases.json")["cases"].as_array().unwrap().clone();
    assert_eq!(cases.len(), 5);
    for case in cases {
        let p = MbsProgramProto::from_str_name(case["program"].as_str().unwrap()).unwrap();
        let c = convention_for(p as i32).unwrap();
        assert_eq!(u64::from(c.payment_delay_days), case["payment_delay_days"].as_u64().unwrap());
        assert_eq!(c.record_date_rule, case["record_date_rule"].as_str().unwrap());
        assert_eq!(Some(c.day_count), DayCountConventionProto::from_str_name(case["day_count"].as_str().unwrap()));
    }
}

#[test]
fn every_program_has_a_row_and_there_are_exactly_five() {
    let table = shipped_mbs_program_conventions().unwrap();
    for n in 1..=5 {
        let p = MbsProgramProto::from_i32(n).unwrap();
        assert!(table.entries().contains_key(&p), "{p:?}");
    }
    // The enum has exactly UNKNOWN_MBS_PROGRAM plus the five.
    assert!(MbsProgramProto::from_i32(6).is_none());
    assert_eq!(table.entries().len(), 5);
}

// ---------- metric 3: MORTGAGE_BACKED default day count ----------

#[test]
fn mortgage_backed_default_is_thirty_360_and_agrees_with_every_row() {
    assert_eq!(read_json("../ledger-models-protos/hierarchy.json")["default_day_count"]["MORTGAGE_BACKED"], "THIRTY_360_US");
    let generic = default_day_count_for(&SecurityProto {
        product_type: ProductTypeProto::MortgageBacked as i32,
        ..Default::default()
    })
    .unwrap();
    assert_eq!(generic, DayCountConventionProto::Thirty360Us);
    for c in shipped_mbs_program_conventions().unwrap().entries().values() {
        assert_eq!(c.day_count, generic);
    }
}

// ---------- metric 4: no program is the typed input error ----------

#[test]
fn unset_unknown_and_unrecognised_program_raise_the_input_error() {
    assert_input_error(convention_for_security(&mbs(MbsExtensionProto::default())), "mbs_extension.program");
    assert_input_error(
        convention_for_security(&mbs(program(MbsProgramProto::UnknownMbsProgram))),
        "mbs_extension.program",
    );
    assert_input_error(
        convention_for_security(&mbs(MbsExtensionProto { program: 99, ..Default::default() })),
        "mbs_extension.program",
    );
}

#[test]
fn agency_is_never_a_fallback() {
    for agency in [AgencyProto::Gnma, AgencyProto::Fnma] {
        let security = mbs(MbsExtensionProto { agency: agency as i32, ..Default::default() });
        assert_input_error(convention_for_security(&security), "mbs_extension.program");
        let wrapper = MortgageBackedSecurity::from_proto(security).unwrap();
        assert_input_error(wrapper.program_convention(), "mbs_extension.program");
    }
}

#[test]
fn not_an_mbs_raises_the_input_error_on_mbs_extension() {
    let corp = SecurityProto {
        product_type: ProductTypeProto::CorpBond as i32,
        mbs_extension: Some(program(MbsProgramProto::Umbs)),
        ..Default::default()
    };
    assert_input_error(convention_for_security(&corp), "mbs_extension");
    let bare = SecurityProto { product_type: ProductTypeProto::MortgageBacked as i32, ..Default::default() };
    assert_input_error(convention_for_security(&bare), "mbs_extension");
}

// ---------- metric 5: names resolve, and the consumer round trip ----------

#[test]
fn pool_metrics_and_programs_resolve_by_name() {
    for (name, number) in [("POOL_FACTOR", 5), ("POOL_WAC", 6), ("POOL_WAM", 7), ("POOL_WALA", 8), ("POOL_CPR_1M", 9)] {
        assert_eq!(SecurityMetricTypeProto::from_str_name(name).map(|m| m as i32), Some(number), "{name}");
    }
    for (name, number) in [
        ("UNKNOWN_MBS_PROGRAM", 0),
        ("UMBS", 1),
        ("FNMA", 2),
        ("FHLMC_GOLD", 3),
        ("GNMA_I", 4),
        ("GNMA_II", 5),
    ] {
        assert_eq!(MbsProgramProto::from_str_name(name).map(|p| p as i32), Some(number), "{name}");
    }
}

#[test]
fn gnma_ii_round_trips_through_the_wire() {
    let sent = mbs(MbsExtensionProto {
        agency: AgencyProto::Gnma as i32,
        program: MbsProgramProto::GnmaIi as i32,
        ..Default::default()
    });
    let received = SecurityProto::decode(sent.encode_to_vec().as_slice()).unwrap();
    let c = convention_for_security(&received).unwrap();
    assert_eq!(c.payment_delay_days, 50);
    assert_eq!(c.day_count, DayCountConventionProto::Thirty360Us);
    let wrapper = MortgageBackedSecurity::from_proto(received).unwrap();
    assert_eq!(wrapper.program(), MbsProgramProto::GnmaIi);
    assert_eq!(wrapper.program_convention().unwrap(), c);
}

// ---------- guardrails: data, not constants; a missing row ----------

#[test]
fn loader_reads_the_table_not_constants() {
    let table = parse_mbs_program_conventions(&json!({"UMBS": row(99, "ACT_360")}).to_string()).unwrap();
    let c = table.convention_for_security(&mbs(program(MbsProgramProto::Umbs))).unwrap();
    assert_eq!(c.payment_delay_days, 99);
    assert_eq!(c.day_count, DayCountConventionProto::Act360);
}

#[test]
fn a_missing_row_parses_then_fails_on_lookup_as_an_input_error() {
    let four = json!({
        "UMBS": row(45, "THIRTY_360_US"),
        "FNMA": row(45, "THIRTY_360_US"),
        "FHLMC_GOLD": row(45, "THIRTY_360_US"),
        "GNMA_I": row(45, "THIRTY_360_US"),
    });
    let table = parse_mbs_program_conventions(&four.to_string()).unwrap();
    assert_eq!(table.entries().len(), 4);
    // Validation, not InvalidRegistry.
    assert_input_error(table.convention_for_security(&mbs(program(MbsProgramProto::GnmaIi))), "mbs_extension.program");
}

#[test]
fn a_broken_table_is_a_state_error() {
    let mut extra = row(55, "THIRTY_360_US");
    extra["extra"] = json!(1);
    let mut fractional = row(55, "THIRTY_360_US");
    fractional["payment_delay_days"] = json!(55.5);
    let mut rule = row(55, "THIRTY_360_US");
    rule["record_date_rule"] = json!("LAST_DAY");
    for section in [
        json!([]),
        json!({"UNKNOWN_MBS_PROGRAM": row(55, "THIRTY_360_US")}),
        json!({"TBA": row(55, "THIRTY_360_US")}),
        json!({"UMBS": row(0, "THIRTY_360_US")}),
        json!({"UMBS": row(-5, "THIRTY_360_US")}),
        json!({"UMBS": row(55, "UNKNOWN_DAY_COUNT")}),
        json!({"UMBS": fractional}),
        json!({"UMBS": rule}),
        json!({"UMBS": extra}),
    ] {
        match parse_mbs_program_conventions(&section.to_string()) {
            Err(ProductInputError::InvalidRegistry(_)) => {}
            other => panic!("{section}: expected InvalidRegistry, got {other:?}"),
        }
    }
}
