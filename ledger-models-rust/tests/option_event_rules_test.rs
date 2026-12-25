//! LM-688: the option event child shapes and the position_effect rule in
//! `validate_transaction`, the same cases as Java OptionEventRulesTest, Python
//! test_option_event_rules.py and JS option_event_rules.test.ts. See
//! docs/adr/option_events_and_position_effect.md.

mod common;
use common::decimal;

use ledger_models::fintekkers::models::security::option_details_proto::{ExerciseStyle, OptionType, SettlementType};
use ledger_models::fintekkers::models::security::security_proto::NonBondDetails;
use ledger_models::fintekkers::models::security::{OptionDetailsProto, ProductTypeProto, SecurityProto};
use ledger_models::fintekkers::models::transaction::{PositionEffectProto, TransactionProto, TransactionTypeProto};
use ledger_models::fintekkers::models::util::{LocalDateProto, UuidProto};
use ledger_models::fintekkers::requests::util::errors::FieldViolationProto;
use ledger_models::fintekkers::wrappers::models::transaction::{
    require_valid_transaction, validate_transaction, OPTION_EVENT_EXTRA_LEG, OPTION_EVENT_LEG_MISSING,
    OPTION_EXPIRY_HAS_CHILD, POSITION_EFFECT_OPEN_NOT_OPTION, PREMIUM_ADJUSTMENT_MISSING,
    PREMIUM_ADJUSTMENT_NOT_ALLOWED,
};
use ledger_models::fintekkers::wrappers::models::transaction_type::transaction_direction;
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use prost::Message;

const EVENT: u8 = 1;
const STOCK: u8 = 2;
const CASH: u8 = 3;
const EXTRA: u8 = 4;
const EVENT_TYPES: [TransactionTypeProto; 2] =
    [TransactionTypeProto::OptionExercise, TransactionTypeProto::OptionAssignment];

fn uuid(n: u8) -> UuidProto {
    UuidProto { raw_uuid: vec![n; 16] }
}

fn equity() -> SecurityProto {
    SecurityProto { uuid: Some(uuid(0xe1)), product_type: ProductTypeProto::CommonStock as i32, ..Default::default() }
}

fn usd() -> SecurityProto {
    SecurityProto { uuid: Some(uuid(0xc1)), product_type: ProductTypeProto::Currency as i32, ..Default::default() }
}

/// The LM-686 Amazon 265 call expiring 2026-10-16, multiplier 100.
fn amazon_call() -> SecurityProto {
    SecurityProto {
        uuid: Some(uuid(0xf1)),
        product_type: ProductTypeProto::EquityVanilla as i32,
        issuer_name: "AMZN 261016C00265000".to_string(),
        non_bond_details: Some(NonBondDetails::OptionDetails(Box::new(OptionDetailsProto {
            option_type: OptionType::Call as i32,
            strike: Some(decimal("265")),
            expiry_date: Some(LocalDateProto { year: 2026, month: 10, day: 16 }),
            exercise_style: ExerciseStyle::American as i32,
            multiplier: Some(decimal("100")),
            settlement_type: SettlementType::Physical as i32,
            underlier: Some(Box::new(SecurityProto { is_link: true, uuid: Some(uuid(0xa1)), ..Default::default() })),
            root_symbol: "AMZN".to_string(),
            underlier_product_type: ProductTypeProto::CommonStock as i32,
        }))),
        ..Default::default()
    }
}

fn leg(id: u8, security: SecurityProto, kind: TransactionTypeProto) -> TransactionProto {
    TransactionProto {
        uuid: Some(uuid(id)),
        security: Some(security),
        transaction_type: kind as i32,
        ..Default::default()
    }
}

/// An underlier leg carries premium_basis_adjustment (LM-690); zero is allowed.
fn stock_leg(id: u8) -> TransactionProto {
    TransactionProto { premium_basis_adjustment: Some(decimal("0")), ..leg(id, equity(), TransactionTypeProto::Buy) }
}

fn cash_leg(id: u8) -> TransactionProto {
    leg(id, usd(), TransactionTypeProto::Withdrawal)
}

fn event(kind: TransactionTypeProto, children: Vec<TransactionProto>) -> TransactionProto {
    TransactionProto { child_transactions: children, ..leg(EVENT, amazon_call(), kind) }
}

fn assert_violation(v: &FieldViolationProto, field: &str, prefix: &str) {
    assert_eq!(v.field, field);
    assert!(v.message.starts_with(&format!("{prefix}: ")), "{}", v.message);
    assert_eq!(v.object_id, Some(uuid(EVENT)));
}

// ── Metric 1: exercise and assignment ───────────────────────────────────────

#[test]
fn stock_and_cash_legs_in_either_order_pass() {
    for kind in EVENT_TYPES {
        assert!(validate_transaction(&event(kind, vec![stock_leg(STOCK), cash_leg(CASH)])).is_empty());
        assert!(validate_transaction(&event(kind, vec![cash_leg(CASH), stock_leg(STOCK)])).is_empty());
    }
}

#[test]
fn no_children_violates_both_missing_legs() {
    for kind in EVENT_TYPES {
        let out = validate_transaction(&event(kind, vec![]));
        assert_eq!(out.len(), 2, "{out:?}");
        assert_violation(&out[0], "child_transactions", OPTION_EVENT_LEG_MISSING);
        assert!(out[0].message.ends_with("no underlier leg"));
        assert_violation(&out[1], "child_transactions", OPTION_EVENT_LEG_MISSING);
        assert!(out[1].message.ends_with("no cash leg"));
    }
}

#[test]
fn lone_cash_leg_violates_missing_underlier() {
    for kind in EVENT_TYPES {
        let out = validate_transaction(&event(kind, vec![cash_leg(CASH)]));
        assert_eq!(out.len(), 1, "{out:?}");
        assert_violation(&out[0], "child_transactions", OPTION_EVENT_LEG_MISSING);
        assert!(out[0].message.ends_with("no underlier leg"));
    }
}

#[test]
fn lone_stock_leg_violates_missing_cash() {
    for kind in EVENT_TYPES {
        let out = validate_transaction(&event(kind, vec![stock_leg(STOCK)]));
        assert_eq!(out.len(), 1, "{out:?}");
        assert_violation(&out[0], "child_transactions", OPTION_EVENT_LEG_MISSING);
        assert!(out[0].message.ends_with("no cash leg"));
    }
}

#[test]
fn two_stock_legs_violates_the_second_and_missing_cash() {
    for kind in EVENT_TYPES {
        let out = validate_transaction(&event(kind, vec![stock_leg(STOCK), stock_leg(EXTRA)]));
        assert_eq!(out.len(), 2, "{out:?}");
        assert_violation(&out[0], "child_transactions[1]", OPTION_EVENT_EXTRA_LEG);
        assert_violation(&out[1], "child_transactions", OPTION_EVENT_LEG_MISSING);
    }
}

#[test]
fn third_child_violates_the_third() {
    for kind in EVENT_TYPES {
        let out = validate_transaction(&event(kind, vec![stock_leg(STOCK), cash_leg(CASH), stock_leg(EXTRA)]));
        assert_eq!(out.len(), 1, "{out:?}");
        assert_violation(&out[0], "child_transactions[2]", OPTION_EVENT_EXTRA_LEG);
    }
}

// ── Metric 2: expiry ────────────────────────────────────────────────────────

#[test]
fn expiry_no_children_passes_any_child_violates() {
    assert!(validate_transaction(&event(TransactionTypeProto::OptionExpiry, vec![])).is_empty());

    let out = validate_transaction(&event(TransactionTypeProto::OptionExpiry, vec![cash_leg(CASH)]));
    assert_eq!(out.len(), 1, "{out:?}");
    assert_violation(&out[0], "child_transactions[0]", OPTION_EXPIRY_HAS_CHILD);
}

// ── Metric 3: position_effect ───────────────────────────────────────────────

fn trade(security: SecurityProto, effect: Option<PositionEffectProto>) -> TransactionProto {
    TransactionProto {
        position_effect: effect.map_or(0, |e| e as i32),
        ..leg(EVENT, security, TransactionTypeProto::Sell)
    }
}

#[test]
fn open_on_equity_violates_position_effect() {
    let out = validate_transaction(&trade(equity(), Some(PositionEffectProto::Open)));
    assert_eq!(out.len(), 1, "{out:?}");
    assert_violation(&out[0], "position_effect", POSITION_EFFECT_OPEN_NOT_OPTION);
}

#[test]
fn open_on_option_close_on_equity_and_unset_pass() {
    assert!(validate_transaction(&trade(amazon_call(), Some(PositionEffectProto::Open))).is_empty());
    assert!(validate_transaction(&trade(equity(), Some(PositionEffectProto::Close))).is_empty());
    assert!(validate_transaction(&trade(equity(), None)).is_empty());
}

/// Owner ruling: OPEN is checked on every level, so a non-option child leg is refused too.
#[test]
fn open_on_child_equity_leg_violates_the_childs_position_effect() {
    let stock = TransactionProto { position_effect: PositionEffectProto::Open as i32, ..stock_leg(STOCK) };
    let out = validate_transaction(&event(TransactionTypeProto::OptionExercise, vec![stock, cash_leg(CASH)]));
    assert_eq!(out.len(), 1, "{out:?}");
    assert_violation(&out[0], "child_transactions[0].position_effect", POSITION_EFFECT_OPEN_NOT_OPTION);
}

/// Guardrail 2: the refusal is the typed input error, `Error::Validation`.
#[test]
fn require_valid_open_on_equity_is_the_typed_input_error() {
    match require_valid_transaction(&trade(equity(), Some(PositionEffectProto::Open))) {
        Err(Error::Validation(violations)) => assert_eq!(violations[0].field, "position_effect"),
        other => panic!("expected Error::Validation, got {other:?}"),
    }
}

#[test]
fn position_effect_round_trips_and_unset_stays_unset() {
    for effect in [None, Some(PositionEffectProto::Open), Some(PositionEffectProto::Close)] {
        let written = trade(amazon_call(), effect);
        let read = TransactionProto::decode(written.encode_to_vec().as_slice()).expect("decode");
        assert_eq!(read.position_effect, effect.map_or(0, |e| e as i32));
    }
    // Unset writes no bytes: the same encoding as a row from before LM-688.
    let unset = trade(equity(), None);
    let with_close = trade(equity(), Some(PositionEffectProto::Close));
    assert_eq!(with_close.encoded_len(), unset.encoded_len() + 3);
}

// ── Directions ──────────────────────────────────────────────────────────────

#[test]
fn directions_exercise_minus_assignment_plus_expiry_minus_for_a_long_lot() {
    assert_eq!(transaction_direction(TransactionTypeProto::OptionExercise), Some(-1));
    assert_eq!(transaction_direction(TransactionTypeProto::OptionAssignment), Some(1));
    // Pinned: -1 even for a short lot; the ledger takes the short side from the lots it closes (LS-331).
    assert_eq!(transaction_direction(TransactionTypeProto::OptionExpiry), Some(-1));
}

// ── LM-690: premium_basis_adjustment (tag 33); Rust only validates it ───────

#[test]
fn premium_adjustment_zero_on_the_stock_leg_passes() {
    for kind in EVENT_TYPES {
        assert!(validate_transaction(&event(kind, vec![stock_leg(STOCK), cash_leg(CASH)])).is_empty(), "{kind:?}");
    }
}

#[test]
fn premium_adjustment_missing_on_the_stock_leg_violates() {
    for kind in EVENT_TYPES {
        let stock = TransactionProto { premium_basis_adjustment: None, ..stock_leg(STOCK) };
        let out = validate_transaction(&event(kind, vec![stock, cash_leg(CASH)]));
        assert_eq!(out.len(), 1, "{out:?}");
        assert_violation(&out[0], "child_transactions[0].premium_basis_adjustment", PREMIUM_ADJUSTMENT_MISSING);
    }
}

#[test]
fn premium_adjustment_on_a_plain_buy_violates() {
    let buy = TransactionProto {
        premium_basis_adjustment: Some(decimal("142")),
        ..leg(EVENT, equity(), TransactionTypeProto::Buy)
    };
    let out = validate_transaction(&buy);
    assert_eq!(out.len(), 1, "{out:?}");
    assert_violation(&out[0], "premium_basis_adjustment", PREMIUM_ADJUSTMENT_NOT_ALLOWED);
}

#[test]
fn premium_adjustment_on_the_cash_leg_violates() {
    let cash = TransactionProto { premium_basis_adjustment: Some(decimal("0")), ..cash_leg(CASH) };
    let out = validate_transaction(&event(TransactionTypeProto::OptionAssignment, vec![stock_leg(STOCK), cash]));
    assert_eq!(out.len(), 1, "{out:?}");
    assert_violation(&out[0], "child_transactions[1].premium_basis_adjustment", PREMIUM_ADJUSTMENT_NOT_ALLOWED);
}
