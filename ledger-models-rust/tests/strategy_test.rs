//! LM-652: StrategyWrapper reads and writes role. Each role survives encode
//! then decode; a strategy saved before field 12 existed
//! (test-fixtures/strategy/no-role.json, shared with Java, Python and JS)
//! loads with role unset and encodes back byte for byte. `create` never
//! defaults a role, and validate_strategy never requires one.

use ledger_models::fintekkers::models::strategy::{StrategyProto, StrategyRoleProto};
use ledger_models::fintekkers::models::util::LocalTimestampProto;
use ledger_models::fintekkers::wrappers::models::strategy::{
    require_valid_strategy, validate_strategy, StrategyWrapper, AS_OF_FIELD, STRATEGY_NAME_FIELD, UUID_FIELD,
};
use ledger_models::fintekkers::wrappers::models::utils::errors::Error;
use prost::Message;
use prost_types::Timestamp;
use serde_json::Value;
use uuid::Uuid;

const ROLES: [StrategyRoleProto; 2] = [StrategyRoleProto::CustomerPrincipal, StrategyRoleProto::BusinessIncome];

fn as_of() -> LocalTimestampProto {
    LocalTimestampProto {
        timestamp: Some(Timestamp { seconds: 1_797_000_000, nanos: 0 }),
        time_zone: "America/New_York".to_string(),
    }
}

fn fixture() -> Value {
    let path = format!("{}/../test-fixtures/strategy/no-role.json", env!("CARGO_MANIFEST_DIR"));
    serde_json::from_str(&std::fs::read_to_string(&path).expect("read no-role.json")).expect("parse no-role.json")
}

fn fixture_str(fx: &Value, key: &str) -> String {
    fx[key].as_str().unwrap_or_else(|| panic!("no-role.json has no {key}")).to_string()
}

fn fixture_bytes(fx: &Value) -> Vec<u8> {
    let hex = fixture_str(fx, "strategy_proto_hex");
    (0..hex.len()).step_by(2).map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex")).collect()
}

fn uuid_of(wrapper: &StrategyWrapper) -> Uuid {
    Uuid::from_slice(&wrapper.proto.uuid.as_ref().expect("uuid").raw_uuid).expect("16-byte uuid")
}

/// A strategy that passes every rule, with no role.
fn valid() -> StrategyProto {
    StrategyWrapper::create(Uuid::new_v4(), "Gift Grove", as_of(), None, None).proto
}

#[test]
fn each_role_survives_a_round_trip() {
    for role in ROLES {
        let strategy = StrategyWrapper::create(Uuid::new_v4(), "Gift Grove", as_of(), None, Some(role));
        assert_eq!(strategy.role(), role);

        let back = StrategyWrapper::new(StrategyProto::decode(strategy.proto.encode_to_vec().as_slice()).unwrap());
        assert_eq!(back.role(), role);
    }
}

#[test]
fn create_without_a_role_leaves_it_unset() {
    let strategy = StrategyWrapper::create(Uuid::new_v4(), "Gift Grove", as_of(), None, None);
    assert_eq!(strategy.role(), StrategyRoleProto::UnknownStrategyRole);
    assert_eq!(strategy.proto.role, 0);
}

#[test]
fn role_is_not_inherited_from_the_parent() {
    let parent = StrategyWrapper::create(Uuid::new_v4(), "Gift Grove", as_of(), None, Some(StrategyRoleProto::BusinessIncome));
    let child = StrategyWrapper::create(Uuid::new_v4(), "Fees", as_of(), Some(parent.proto), None);
    assert_eq!(child.role(), StrategyRoleProto::UnknownStrategyRole);
    assert_eq!(child.parent().expect("parent").role(), StrategyRoleProto::BusinessIncome);
}

#[test]
fn a_strategy_saved_without_a_role_loads_as_unset() {
    let fx = fixture();
    let strategy = StrategyWrapper::new(StrategyProto::decode(fixture_bytes(&fx).as_slice()).expect("decode"));

    assert_eq!(strategy.role(), StrategyRoleProto::UnknownStrategyRole);
    assert!(!ROLES.contains(&strategy.role()));
    // A real load, not empty bytes: the other fields decode.
    assert_eq!(strategy.strategy_name(), fixture_str(&fx, "strategy_name"));
    assert_eq!(uuid_of(&strategy).to_string(), fixture_str(&fx, "uuid"));
    let parent = strategy.parent().expect("parent");
    assert_eq!(parent.strategy_name(), fixture_str(&fx, "parent_strategy_name"));
    assert_eq!(uuid_of(&parent).to_string(), fixture_str(&fx, "parent_uuid"));
    assert_eq!(parent.role(), StrategyRoleProto::UnknownStrategyRole);
}

#[test]
fn a_strategy_saved_without_a_role_saves_back_unchanged() {
    let bytes = fixture_bytes(&fixture());
    let strategy = StrategyWrapper::new(StrategyProto::decode(bytes.as_slice()).expect("decode"));
    assert_eq!(strategy.proto.encode_to_vec(), bytes);
}

#[test]
fn a_strategy_with_no_role_has_no_violations() {
    let proto = valid();
    assert_eq!(proto.role(), StrategyRoleProto::UnknownStrategyRole);
    assert!(validate_strategy(&proto).is_empty());
    assert!(require_valid_strategy(&proto).is_ok());
}

#[test]
fn every_role_value_is_accepted() {
    for role in [StrategyRoleProto::UnknownStrategyRole, StrategyRoleProto::CustomerPrincipal, StrategyRoleProto::BusinessIncome] {
        let mut proto = valid();
        proto.set_role(role);
        let violations = validate_strategy(&proto);
        assert!(violations.is_empty(), "{role:?}: {violations:?}");
        assert!(!violations.iter().any(|v| v.field.contains("role")));
    }
}

#[test]
fn an_empty_name_gives_one_violation_on_strategy_name() {
    let mut proto = valid();
    proto.strategy_name.clear();
    let violations = validate_strategy(&proto);
    assert_eq!(violations.iter().map(|v| v.field.as_str()).collect::<Vec<_>>(), vec![STRATEGY_NAME_FIELD]);
    assert_eq!(violations[0].object_id, proto.uuid);
    match require_valid_strategy(&proto) {
        Err(Error::Validation(v)) => assert_eq!(v[0].field, STRATEGY_NAME_FIELD),
        other => panic!("expected a validation error, got {other:?}"),
    }
}

#[test]
fn missing_uuid_and_as_of_give_one_violation_each() {
    let fields = |p: &StrategyProto| validate_strategy(p).into_iter().map(|v| v.field).collect::<Vec<_>>();
    let mut no_uuid = valid();
    no_uuid.uuid = None;
    assert_eq!(fields(&no_uuid), vec![UUID_FIELD]);
    let mut no_as_of = valid();
    no_as_of.as_of = None;
    assert_eq!(fields(&no_as_of), vec![AS_OF_FIELD]);
}
