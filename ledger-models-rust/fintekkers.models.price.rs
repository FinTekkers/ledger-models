#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PriceTypeProto {
    /// Unset. The ledger-models create-transaction wrappers never emit it on a
    /// trade price: they use the caller's price_type, else the default for the
    /// security's product_type in hierarchy.json default_price_types (bonds
    /// PERCENTAGE, stocks ABSOLUTE), else raise a typed input error. See
    /// docs/adr/default_price_types.md (LM-461).
    UnknownPriceType = 0,
    /// Price in local currency (e.g. equity prices, futures)
    Absolute = 1,
    /// Price as a percentage (e.g. bond prices quoted as % of par)
    Percentage = 2,
    /// Price in basis points (e.g. spreads)
    BasisPoints = 3,
    /// Index level (e.g. CPI readings)
    IndexLevel = 4,
    /// Reference-rate fixing (e.g. SOFR, 13-week T-bill). Unit is the one ReferenceRateFixingProto.rate defines for the security's index.
    Rate = 5,
}
impl PriceTypeProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            PriceTypeProto::UnknownPriceType => "UNKNOWN_PRICE_TYPE",
            PriceTypeProto::Absolute => "ABSOLUTE",
            PriceTypeProto::Percentage => "PERCENTAGE",
            PriceTypeProto::BasisPoints => "BASIS_POINTS",
            PriceTypeProto::IndexLevel => "INDEX_LEVEL",
            PriceTypeProto::Rate => "RATE",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_PRICE_TYPE" => Some(Self::UnknownPriceType),
            "ABSOLUTE" => Some(Self::Absolute),
            "PERCENTAGE" => Some(Self::Percentage),
            "BASIS_POINTS" => Some(Self::BasisPoints),
            "INDEX_LEVEL" => Some(Self::IndexLevel),
            "RATE" => Some(Self::Rate),
            _ => None,
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PriceSourceProto {
    /// Unset. Read as MARKET: prices stored before this field existed.
    UnknownPriceSource = 0,
    /// A published or observed market price (e.g. FedInvest end of day).
    Market = 1,
    /// The price a transaction was executed at.
    Trade = 2,
}
impl PriceSourceProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            PriceSourceProto::UnknownPriceSource => "UNKNOWN_PRICE_SOURCE",
            PriceSourceProto::Market => "MARKET",
            PriceSourceProto::Trade => "TRADE",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_PRICE_SOURCE" => Some(Self::UnknownPriceSource),
            "MARKET" => Some(Self::Market),
            "TRADE" => Some(Self::Trade),
            _ => None,
        }
    }
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct PriceProto {
    #[prost(enumeration = "super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::util::VersionProto>,
    /// Primary Key
    #[prost(message, optional, tag = "5")]
    pub uuid: ::core::option::Option<super::util::UuidProto>,
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::util::LocalTimestampProto>,
    /// When true, only uuid is populated — resolve full entity via PriceService.GetByIds.
    /// See docs/adr/is_link_pattern.md.
    #[prost(bool, tag = "7")]
    pub is_link: bool,
    #[prost(message, optional, tag = "8")]
    pub valid_from: ::core::option::Option<super::util::LocalTimestampProto>,
    #[prost(message, optional, tag = "9")]
    pub valid_to: ::core::option::Option<super::util::LocalTimestampProto>,
    /// The price. For a quote: the mid (bid/ask midpoint) when published.
    /// For a trade (our own transaction, price_source TRADE, or a reported
    /// market trade): the executed price. For a close or end-of-day value:
    /// that value. Optional; in price_type units. Named `price` before
    /// LM-508 and again from LM-531; the number and type never changed.
    #[prost(message, optional, tag = "10")]
    pub price: ::core::option::Option<super::util::DecimalValueProto>,
    #[prost(message, optional, tag = "11")]
    pub security: ::core::option::Option<super::security::SecurityProto>,
    /// The unit of price, bid and ask.
    #[prost(enumeration = "PriceTypeProto", tag = "12")]
    pub price_type: i32,
    #[prost(enumeration = "PriceSourceProto", tag = "13")]
    pub price_source: i32,
    /// The bid: the price a buyer quotes. Optional.
    #[prost(message, optional, tag = "14")]
    pub bid: ::core::option::Option<super::util::DecimalValueProto>,
    /// The ask (offer): the price a seller quotes. Optional; when bid is also
    /// set, ask >= bid.
    #[prost(message, optional, tag = "15")]
    pub ask: ::core::option::Option<super::util::DecimalValueProto>,
}
