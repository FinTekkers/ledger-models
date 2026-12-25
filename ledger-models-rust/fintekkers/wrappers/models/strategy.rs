//! Strategy wrapper (LM-652): Rust counterpart of Java's
//! `common.models.strategy.Strategy`. Holds the proto and reads every field
//! from it. No `is_link` support: Strategy has no service to resolve from.
//!
//! `role` is optional and never defaulted: unset reads as
//! `UnknownStrategyRole`. The StrategyRoleProto comment defines each role;
//! see docs/adr/strategy_role.md.

use uuid::Uuid;

use crate::fintekkers::models::strategy::{StrategyProto, StrategyRoleProto};
use crate::fintekkers::models::util::{LocalTimestampProto, UuidProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::utils::errors::{object_id_of, Error};
use crate::fintekkers::wrappers::util::object_types::stamp_own;

#[derive(Clone, Debug, PartialEq)]
pub struct StrategyWrapper {
    pub proto: StrategyProto,
}

impl AsRef<StrategyProto> for StrategyWrapper {
    fn as_ref(&self) -> &StrategyProto {
        &self.proto
    }
}

impl StrategyWrapper {
    pub fn new(proto: StrategyProto) -> Self {
        StrategyWrapper { proto }
    }

    /// A new stamped strategy. A `None` role leaves `role` unset, so it reads
    /// as `UnknownStrategyRole`. `parent` is the caller's proto, as given.
    pub fn create(
        id: Uuid,
        strategy_name: &str,
        as_of: LocalTimestampProto,
        parent: Option<StrategyProto>,
        role: Option<StrategyRoleProto>,
    ) -> Self {
        let mut proto = stamp_own(StrategyProto {
            uuid: Some(UuidProto { raw_uuid: id.as_bytes().to_vec() }),
            as_of: Some(as_of),
            strategy_name: strategy_name.to_string(),
            parent: parent.map(Box::new),
            ..Default::default()
        });
        if let Some(role) = role {
            proto.set_role(role);
        }
        StrategyWrapper { proto }
    }

    pub fn strategy_name(&self) -> &str {
        &self.proto.strategy_name
    }

    pub fn parent(&self) -> Option<StrategyWrapper> {
        self.proto.parent.as_deref().map(|p| StrategyWrapper::new(p.clone()))
    }

    /// The declared role, or `UnknownStrategyRole` when none was set. A
    /// number this version does not know also reads as `UnknownStrategyRole`
    /// (prost's getter); `proto.role` still carries the number. Not inherited
    /// from the parent.
    pub fn role(&self) -> StrategyRoleProto {
        self.proto.role()
    }
}

// ---------- Strategy input rules (LM-652) ----------

pub const UUID_FIELD: &str = "uuid";
pub const AS_OF_FIELD: &str = "as_of";
pub const STRATEGY_NAME_FIELD: &str = "strategy_name";

/// Strategy input rules: Rust counterpart of Java's StrategyRules
/// (docs/adr/strategy_role.md). Returns every field-level violation, or an
/// empty Vec when valid. Rules, in this order: `uuid` is set, `as_of` is set
/// and `strategy_name` is non-empty: the fields Java's Strategy constructor
/// requires. `role` is optional: no rule reads it, so an unset role and every
/// role value pass. `StrategyWrapper::new` does not call this.
pub fn validate_strategy(proto: &StrategyProto) -> Vec<FieldViolationProto> {
    let id = object_id_of(proto.uuid.as_ref());
    let violation = |field: &str, message: &str| FieldViolationProto {
        field: field.to_string(),
        object_id: id.clone(),
        message: message.to_string(),
        code: String::new(),
    };
    let mut out = Vec::new();
    if proto.uuid.is_none() {
        out.push(violation(UUID_FIELD, "uuid is required"));
    }
    if proto.as_of.is_none() {
        out.push(violation(AS_OF_FIELD, "as_of is required"));
    }
    if proto.strategy_name.is_empty() {
        out.push(violation(STRATEGY_NAME_FIELD, "strategy_name is required"));
    }
    out
}

/// `Err(Error::Validation(..))` carrying every violation if
/// [`validate_strategy`] finds any.
pub fn require_valid_strategy(proto: &StrategyProto) -> Result<(), Error> {
    let violations = validate_strategy(proto);
    if violations.is_empty() {
        Ok(())
    } else {
        Err(Error::Validation(violations))
    }
}
