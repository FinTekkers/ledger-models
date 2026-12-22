#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct StrategyProto {
    #[prost(enumeration = "super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::util::VersionProto>,
    /// Primary Key
    #[prost(message, optional, tag = "5")]
    pub uuid: ::core::option::Option<super::util::UuidProto>,
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::util::LocalTimestampProto>,
    /// When true, only uuid is populated — resolve full entity via the relevant service.
    /// See docs/adr/is_link_pattern.md.
    #[prost(bool, tag = "7")]
    pub is_link: bool,
    #[prost(message, optional, tag = "8")]
    pub valid_from: ::core::option::Option<super::util::LocalTimestampProto>,
    #[prost(message, optional, tag = "9")]
    pub valid_to: ::core::option::Option<super::util::LocalTimestampProto>,
    /// Transaction details
    #[prost(string, tag = "10")]
    pub strategy_name: ::prost::alloc::string::String,
    #[prost(message, optional, boxed, tag = "11")]
    pub parent: ::core::option::Option<::prost::alloc::boxed::Box<StrategyProto>>,
    /// Optional. Unset (UNKNOWN_STRATEGY_ROLE) means no role was declared; it is
    /// never read as CUSTOMER_PRINCIPAL or BUSINESS_INCOME. Not inherited from
    /// parent. See StrategyRoleProto.
    #[prost(enumeration = "StrategyRoleProto", tag = "12")]
    pub role: i32,
}
/// LM-652: what a strategy's money is for. This comment is the only definition
/// of each value: wrappers, validators and docs must not redefine them.
/// See docs/adr/strategy_role.md.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum StrategyRoleProto {
    /// Unset. The strategy has no declared role. Not a third role: readers must
    /// not treat it as either role below. Every strategy saved before LM-652
    /// decodes to this value.
    UnknownStrategyRole = 0,
    /// Positions here belong to customers. The business holds them on the
    /// customers' behalf and owes them back. They are never business income.
    CustomerPrincipal = 1,
    /// Positions here belong to the business: fees, margin and other earned
    /// income. No customer has a claim on them.
    BusinessIncome = 2,
}
impl StrategyRoleProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            StrategyRoleProto::UnknownStrategyRole => "UNKNOWN_STRATEGY_ROLE",
            StrategyRoleProto::CustomerPrincipal => "CUSTOMER_PRINCIPAL",
            StrategyRoleProto::BusinessIncome => "BUSINESS_INCOME",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_STRATEGY_ROLE" => Some(Self::UnknownStrategyRole),
            "CUSTOMER_PRINCIPAL" => Some(Self::CustomerPrincipal),
            "BUSINESS_INCOME" => Some(Self::BusinessIncome),
            _ => None,
        }
    }
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct MapFieldEntry {
    #[prost(message, optional, tag = "1")]
    pub key: ::core::option::Option<StrategyProto>,
    #[prost(message, optional, tag = "2")]
    pub value: ::core::option::Option<super::util::DecimalValueProto>,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct StrategyAllocationProto {
    #[prost(enumeration = "super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::util::VersionProto>,
    /// Primary Key
    #[prost(message, optional, tag = "5")]
    pub uuid: ::core::option::Option<super::util::UuidProto>,
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::util::LocalTimestampProto>,
    /// When true, only uuid is populated — resolve full entity via the relevant service.
    /// See docs/adr/is_link_pattern.md.
    #[prost(bool, tag = "7")]
    pub is_link: bool,
    /// Map
    #[prost(message, repeated, tag = "10")]
    pub allocations: ::prost::alloc::vec::Vec<MapFieldEntry>,
}
