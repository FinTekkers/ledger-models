#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QueryPositionRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(enumeration = "super::util::RequestOperationTypeProto", tag = "10")]
    pub operation_type: i32,
    #[prost(
        enumeration = "super::super::models::position::PositionTypeProto",
        tag = "20"
    )]
    pub position_type: i32,
    #[prost(
        enumeration = "super::super::models::position::PositionViewProto",
        tag = "21"
    )]
    pub position_view: i32,
    #[prost(
        enumeration = "super::super::models::position::FieldProto",
        repeated,
        tag = "30"
    )]
    pub fields: ::prost::alloc::vec::Vec<i32>,
    #[prost(
        enumeration = "super::super::models::position::MeasureProto",
        repeated,
        tag = "31"
    )]
    pub measures: ::prost::alloc::vec::Vec<i32>,
    #[prost(message, optional, tag = "32")]
    pub filter_fields: ::core::option::Option<
        super::super::models::position::PositionFilterProto,
    >,
    #[prost(message, optional, tag = "33")]
    pub as_of: ::core::option::Option<super::super::models::util::LocalTimestampProto>,
    /// ETF look-through (LM-587, docs/adr/etf_lookthrough.md). Off by default:
    /// when false, the response is exactly as before and no row sets
    /// PositionProto.lookthrough.
    ///
    /// When true, each ETF row (product_type ETF) is replaced by one DERIVED
    /// line per constituent, one CASH_AND_OTHER line and one PREMIUM_DISCOUNT
    /// line, each with lookthrough.via_security set to the ETF. Every other row
    /// is tagged DIRECT. One look-through set is produced per ETF row returned,
    /// so per lot when position_type is TAX_LOT. A constituent held directly and
    /// through the ETF stays on separate rows, never merged.
    ///
    /// Method, for an ETF row with quantity "ETF qty" on position date D:
    ///    - Holdings: the latest IndexCompositionProto for the ETF with
    ///      effective_date <= D; its constituents set shares_held.
    ///    - Derived qty = ETF qty × shares_held ÷ SHARES_OUTSTANDING, at 12
    ///      decimal places, half-even. SHARES_OUTSTANDING is the ETF's latest
    ///      observation on or before the composition's effective_date: it is read
    ///      at the composition's effective_date, not the position date.
    ///    - Derived MV = derived qty × constituent price, rounded to the cent
    ///      (half-even).
    ///    - ETF MV = ETF qty × price, rounded to the cent (half-even), where price
    ///      is the ETF's price on D.
    ///    - Premium/discount = ETF qty × (price − NAV), rounded to the cent
    ///      (half-even). Negative at a discount.
    ///    - Cash & other = ETF qty × NAV − Σ derived MV, where ETF qty × NAV is
    ///      taken as ETF MV − premium/discount after both are rounded. So Cash &
    ///      other is the residual and all lines sum to the ETF MV to the cent; it
    ///      is within one cent of the unrounded formula, and may be negative.
    ///    - NAV fallback: NAV is the latest NAV_PER_SHARE on or before D. When it
    ///      is older than D, the lines use it and the warning
    ///      "NAV for SPY on <nav date> used for <position date>" is added.
    ///    - Excluded holdings (LM-676): holdings look-through does not derive go
    ///      on EXCLUDED lines, one per excluded_reason, each with its own
    ///      MARKET_VALUE, and Cash & other also subtracts Σ excluded MV, so the
    ///      lines still sum to the ETF MV. See LookthroughLineKindProto.EXCLUDED.
    ///
    /// Derived lines never carry P&L or cost basis: they belong to the ETF lot.
    /// On every DERIVED, CASH_AND_OTHER and PREMIUM_DISCOUNT line, requested P&L
    /// and cost-basis measures (and any measure but DIRECTED_QUANTITY and
    /// MARKET_VALUE) are absent, not zero.
    ///
    /// Missing inputs: the ETF row is kept as one DIRECT row and a warning is
    /// added, when there is
    ///    - no composition on or before D: "no holdings for SPY on or before <date>";
    ///    - no SHARES_OUTSTANDING on or before effective_date:
    ///      "no SHARES_OUTSTANDING for SPY on or before <effective date>";
    ///    - no NAV_PER_SHARE on or before D: "no NAV for SPY on or before <date>";
    ///    - no ETF price on D: "no price for SPY on <date>".
    /// Warnings go in QueryPositionResponseProto.errors_or_warnings.warnings
    /// (code WARNING, text in detail.message_for_user). SPY stands for the
    /// ETF's EXCH_TICKER identifier value (its first, when several); dates are
    /// ISO yyyy-MM-dd.
    #[prost(bool, tag = "34")]
    pub lookthrough: bool,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QueryPositionResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(message, optional, tag = "11")]
    pub position_request: ::core::option::Option<QueryPositionRequestProto>,
    /// TODO - Think about how to model this long term; ISO code vs. UUID vs. full security object
    #[prost(string, tag = "12")]
    pub reporting_currency: ::prost::alloc::string::String,
    #[prost(message, repeated, tag = "30")]
    pub positions: ::prost::alloc::vec::Vec<
        super::super::models::position::PositionProto,
    >,
    /// Warnings and errors for this query, e.g. a measure unsupported in the requested view.
    #[prost(message, optional, tag = "40")]
    pub errors_or_warnings: ::core::option::Option<super::util::errors::SummaryProto>,
}
