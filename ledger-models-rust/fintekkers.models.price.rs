#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PriceTypeProto {
    /// Unset. The ledger-models create-transaction wrappers never emit it on a
    /// trade price: they use the caller's price_type, else the default for the
    /// security's product_type in hierarchy.json default_price_types (bonds
    /// PERCENTAGE, stocks ABSOLUTE), else raise a typed input error. See
    /// docs/adr/default_price_types.md (LM-461).
    UnknownPriceType = 0,
    /// Price in local currency (e.g. equity prices, futures). For equities it is
    /// the traded close: the price as the market printed it, never split- or
    /// dividend-adjusted. Raw equity close rows are PriceSourceProto.MARKET with
    /// PriceKindProto.CLOSE. A split restates lot quantity and per-share cost,
    /// never stored prices (docs/adr/split.md, LM-591). Split-adjusted and
    /// total-return series are not stored as prices: they come only from
    /// Valuation.RunPriceSeries, served by Security.GetPriceSeries.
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
/// Where a price came from. Independent of PriceProto.price_kind (open,
/// close or intraday): see price_kind.proto. See docs/adr/price_source.md and
/// docs/adr/price_kind_and_trade_reports.md.
///
/// Readers exclude TRADE_REPORT by default: a price query or getPrice with no
/// source filter never returns a TRADE_REPORT price unless the caller names
/// TRADE_REPORT (QueryPriceRequestProto.price_sources).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PriceSourceProto {
    /// Unset. Read as MARKET: prices stored before this field existed.
    UnknownPriceSource = 0,
    /// An unspecified market price: a published or observed market price whose
    /// finer source (quote, trade report, evaluated) is not recorded. Prices
    /// stored before LM-532 read as this, so existing data is unchanged.
    /// Raw equity close rows are MARKET with PriceKindProto.CLOSE and
    /// PriceTypeProto.ABSOLUTE: the traded close, never split- or
    /// dividend-adjusted (LM-591). Adjusted series are not stored as prices.
    Market = 1,
    /// The price our own ledger transaction executed at. Never a market print:
    /// a trade reported to a market or regulator is TRADE_REPORT.
    Trade = 2,
    /// LM-532: an indicative or firm dealer quote, e.g. iFAST.
    Quote = 3,
    /// LM-532: a trade reported to a market or regulator, e.g. a FINRA TRACE
    /// print or an exchange trade. Only TRADE_REPORT prices carry
    /// PriceProto.trade_size. Excluded by default
    /// from reads that name no source.
    TradeReport = 4,
    /// LM-532: an administrator's or vendor's end-of-day valuation, e.g.
    /// FedInvest.
    Evaluated = 5,
    /// LM-667: a stand-in price, entered so a position can be valued when no
    /// observed price exists (e.g. par or issue price for a new bill). Never an
    /// observed market price: is_market_price is false in every language.
    /// Replace it with an observed price when one exists.
    Placeholder = 6,
    /// LM-667: a price from a Federal Reserve Bank of New York open-market
    /// operation result (a purchase or sale). When the Fed publishes a bill
    /// discount rate d, the price is 100 × (1 − d × days / 360), days being the
    /// actual days to maturity. Not MARKET: is_market_price is false in every
    /// language.
    NyfedOperation = 7,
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
            PriceSourceProto::Quote => "QUOTE",
            PriceSourceProto::TradeReport => "TRADE_REPORT",
            PriceSourceProto::Evaluated => "EVALUATED",
            PriceSourceProto::Placeholder => "PLACEHOLDER",
            PriceSourceProto::NyfedOperation => "NYFED_OPERATION",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_PRICE_SOURCE" => Some(Self::UnknownPriceSource),
            "MARKET" => Some(Self::Market),
            "TRADE" => Some(Self::Trade),
            "QUOTE" => Some(Self::Quote),
            "TRADE_REPORT" => Some(Self::TradeReport),
            "EVALUATED" => Some(Self::Evaluated),
            "PLACEHOLDER" => Some(Self::Placeholder),
            "NYFED_OPERATION" => Some(Self::NyfedOperation),
            _ => None,
        }
    }
}
/// LM-532: when in the day a price applies. Kind is independent of source
/// (PriceSourceProto): an iFAST end-of-day quote is QUOTE + CLOSE; a TRACE
/// print is TRADE_REPORT + INTRADAY. getClosePrice returns the CLOSE price for
/// a UTC day. See docs/adr/price_kind_and_trade_reports.md.
///
/// Not to be confused with the wrappers' PriceKind (PRICE, DERIVED_MID, BID,
/// ASK), which says which side of a price was read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PriceKindProto {
    /// Unset: prices stored before LM-532.
    UnknownPriceKind = 0,
    /// The day's opening price.
    Open = 1,
    /// The day's close or end-of-day price.
    Close = 2,
    /// A price during the day, neither open nor close.
    Intraday = 3,
}
impl PriceKindProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            PriceKindProto::UnknownPriceKind => "UNKNOWN_PRICE_KIND",
            PriceKindProto::Open => "OPEN",
            PriceKindProto::Close => "CLOSE",
            PriceKindProto::Intraday => "INTRADAY",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_PRICE_KIND" => Some(Self::UnknownPriceKind),
            "OPEN" => Some(Self::Open),
            "CLOSE" => Some(Self::Close),
            "INTRADAY" => Some(Self::Intraday),
            _ => None,
        }
    }
}
/// LM-532: the size of a reported market trade (PriceProto.trade_size). Set
/// only when price_source is TRADE_REPORT.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct TradeSizeProto {
    /// Face amount for bonds; quantity (units) otherwise. When is_capped is
    /// true this is a floor, not the exact size.
    #[prost(message, optional, tag = "1")]
    pub quantity: ::core::option::Option<super::util::DecimalValueProto>,
    /// True when the reported size is capped, e.g. TRACE "1MM+": the trade was
    /// at least quantity.
    #[prost(bool, tag = "2")]
    pub is_capped: bool,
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
    /// The time the price applies to. For a TRADE_REPORT, the full execution
    /// timestamp, stored as given (LM-673).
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
    /// LM-532: open, close or intraday. Independent of price_source: an iFAST
    /// end-of-day quote is QUOTE + CLOSE; a TRACE print is TRADE_REPORT +
    /// INTRADAY. Unset (UNKNOWN_PRICE_KIND) for prices stored before LM-532.
    /// See docs/adr/price_kind_and_trade_reports.md.
    #[prost(enumeration = "PriceKindProto", tag = "16")]
    pub price_kind: i32,
    /// LM-532: trade field 17 is set only when price_source is TRADE_REPORT
    /// (a trade reported to a market or regulator). The models validators
    /// report it set on another source.
    /// The reported size, with a flag for capped sizes such as TRACE "1MM+".
    #[prost(message, optional, tag = "17")]
    pub trade_size: ::core::option::Option<TradeSizeProto>,
    /// LM-686: free text naming where this price came from, e.g. a broker
    /// ticket ID or an N-PORT filing accession number. Unset reads as unset,
    /// never as "". It adds no source: hand quotes use QUOTE and N-PORT
    /// values use EVALUATED in price_source. See docs/adr/option_contract.md.
    #[prost(string, optional, tag = "19")]
    pub source_reference: ::core::option::Option<::prost::alloc::string::String>,
}
/// One basis of one security's price series. Points ascend by date, at most
/// one per date. It carries no security_id or as_of of its own: the
/// enclosing PriceSeriesResponseProto has them.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct PriceSeriesProto {
    #[prost(enumeration = "PriceSeriesBasisProto", tag = "1")]
    pub basis: i32,
    #[prost(message, repeated, tag = "2")]
    pub points: ::prost::alloc::vec::Vec<PriceSeriesPointProto>,
}
/// One point in a PriceSeriesProto: a date and a value only. The same compact
/// shape as SecurityMetricPointProto (docs/adr/security_metric_series.md),
/// kept as its own type: a price-series point is derived, never a stored
/// observation (docs/adr/price_series.md).
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct PriceSeriesPointProto {
    /// The business date of the close. Required.
    #[prost(message, optional, tag = "1")]
    pub date: ::core::option::Option<super::util::LocalDateProto>,
    /// The value on date, in the security's price currency per share. Required:
    /// a date with no value has no point, never a 0 or unset value.
    #[prost(message, optional, tag = "2")]
    pub value: ::core::option::Option<super::util::DecimalValueProto>,
}
/// Which price series of a security (LM-592). See docs/adr/price_series.md.
/// The formulas for each basis are on PriceSeriesResponseProto
/// (fintekkers/requests/price/price_series_response.proto).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PriceSeriesBasisProto {
    /// Unset. Never valid in a request: the server rejects it with
    /// INVALID_ARGUMENT.
    UnknownPriceSeriesBasis = 0,
    /// The traded closes as stored, unadjusted.
    Raw = 1,
    /// The closes back-adjusted for splits.
    PriceReturn = 2,
    /// The closes back-adjusted for splits, with dividends reinvested.
    TotalReturn = 3,
}
impl PriceSeriesBasisProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            PriceSeriesBasisProto::UnknownPriceSeriesBasis => {
                "UNKNOWN_PRICE_SERIES_BASIS"
            }
            PriceSeriesBasisProto::Raw => "RAW",
            PriceSeriesBasisProto::PriceReturn => "PRICE_RETURN",
            PriceSeriesBasisProto::TotalReturn => "TOTAL_RETURN",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_PRICE_SERIES_BASIS" => Some(Self::UnknownPriceSeriesBasis),
            "RAW" => Some(Self::Raw),
            "PRICE_RETURN" => Some(Self::PriceReturn),
            "TOTAL_RETURN" => Some(Self::TotalReturn),
            _ => None,
        }
    }
}
