/// A single observation that contributes one point to the curve.
///
/// Two equivalent shapes are supported:
///
///    1. Bond + price (the typical case): provide `security` (with `issue_date`
///       and `maturity_date` populated) and either `price` (already a yield) or
///       `clean_price` (server runs YTM internally to derive the yield). The
///       server computes the tenor from `(maturity_date - asof_datetime)`.
///
///    2. Synthetic CMT-style point: provide `tenor` and `price` directly. Use
///       this for inputs that have no underlying bond (e.g. CMT par yields
///       published by Treasury). When `tenor` is set it overrides any tenor
///       that would otherwise be computed from `security`.
///
/// `price` and `clean_price` are mutually exclusive; if both are set the
/// server returns InvalidArgument.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CurveInputProto {
    /// The bond security at this curve point. Required unless `tenor` is set.
    /// Must carry `issue_date` and `maturity_date` for tenor computation when
    /// `tenor` is not explicitly provided.
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// The observed yield for this security, expressed as a yield (e.g. 4.25
    /// for 4.25%). Mutually exclusive with `clean_price`.
    #[prost(message, optional, tag = "2")]
    pub price: ::core::option::Option<super::super::models::price::PriceProto>,
    /// Optional tenor override, in decimal years (e.g. 0.5 for 6M, 10.0 for 10Y).
    /// When set, this is used as the curve point's x-coordinate directly, bypassing
    /// any date-based computation from `security`. Intended for synthetic CMT-style
    /// inputs that have no bond.
    #[prost(message, optional, tag = "4")]
    pub tenor: ::core::option::Option<super::super::models::util::DecimalValueProto>,
    /// Optional clean price (quoted as % of par, e.g. 99.50). Alternative to
    /// `price`: when set, the server runs a YTM solver against the bond's cash
    /// flows to derive the yield used for curve fitting. Mutually exclusive
    /// with `price`.
    #[prost(message, optional, tag = "5")]
    pub clean_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
}
/// Request to construct a yield curve from a set of bond prices.
///
/// The caller provides:
///    - A set of securities with their market prices (the curve inputs)
///    - The type of curve to compute (par, spot, or forward)
///    - The tenor points at which to interpolate the curve
///
/// The valuation service bootstraps the curve from the inputs and returns
/// yields at the requested tenor points.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CurveRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The as-of datetime for the curve construction. **Required** — the server
    /// returns InvalidArgument if missing. This drives the effective tenor of
    /// every input bond (`maturity_date - asof_datetime`) when `CurveInputProto.tenor`
    /// is not explicitly set, and any YTM solve performed against `clean_price`.
    #[prost(message, optional, tag = "10")]
    pub asof_datetime: ::core::option::Option<
        super::super::models::util::LocalTimestampProto,
    >,
    /// The curve type to compute: PAR_YIELD, SPOT_YIELD, or FORWARD_YIELD.
    /// Multiple types can be requested in a single call — the response will
    /// contain one CurveResultProto per requested type.
    #[prost(
        enumeration = "super::super::models::position::MeasureProto",
        repeated,
        tag = "20"
    )]
    pub curve_types: ::prost::alloc::vec::Vec<i32>,
    /// The input securities and their observed prices. These are the bonds
    /// from which the curve is constructed (e.g. on-the-run US Treasuries).
    /// Should be sorted by maturity for clarity, though the service will
    /// sort internally if needed.
    #[prost(message, repeated, tag = "30")]
    pub curve_inputs: ::prost::alloc::vec::Vec<CurveInputProto>,
    /// The tenor points (in years as decimal) at which to interpolate the curve.
    /// Examples: 0.25 (3M), 0.5 (6M), 1.0 (1Y), 2.0, 3.0, 5.0, 7.0, 10.0, 20.0, 30.0.
    /// If empty, the service returns yields only at the observed maturity points.
    #[prost(message, repeated, tag = "40")]
    pub tenor_points: ::prost::alloc::vec::Vec<
        super::super::models::util::DecimalValueProto,
    >,
    /// Term length, in whole years, for FORWARD_YIELD curve construction.
    ///
    /// When set, FORWARD_YIELD curve result returns f(t, t+T) at annual t for
    /// t in [0, T_max - T]. When unset, existing behavior preserved.
    ///
    /// Annual granularity only (uint32). Added per #264. Only meaningful when
    /// FORWARD_YIELD is among `curve_types`; ignored otherwise.
    #[prost(uint32, tag = "50")]
    pub forward_term_years: u32,
}
/// A single point on the yield curve: a tenor and its corresponding yield.
/// Par and spot points carry `tenor`. Forward points carry the forward period
/// in `from_tenor` / `to_tenor` (LM-313, docs/adr/forward_curve_tenor_range.md).
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CurvePointProto {
    /// The tenor in years (e.g. 0.25 = 3 months, 2.0 = 2 years, 10.0 = 10 years).
    /// This is the point tenor for PAR_YIELD and SPOT_YIELD points. On
    /// FORWARD_YIELD points readers must not parse it: read from_tenor / to_tenor.
    /// A from-to label such as "1-2" was written in the decimal string form
    /// before LM-313; LM-318 deleted that form.
    #[prost(message, optional, tag = "1")]
    pub tenor: ::core::option::Option<super::super::models::util::DecimalValueProto>,
    /// The yield at this tenor point (decimal, 0-1 scale; e.g. 0.045 = 4.50%).
    #[prost(message, optional, tag = "2")]
    pub r#yield: ::core::option::Option<super::super::models::util::DecimalValueProto>,
    /// Start of the forward period, in decimal years from the as-of date
    /// (e.g. 0 = today, 1.0 = one year out). Set only on FORWARD_YIELD points;
    /// unset on PAR_YIELD and SPOT_YIELD points. 0 is a valid value (the first
    /// period), so test presence of the message, not a non-zero value.
    #[prost(message, optional, tag = "3")]
    pub from_tenor: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// End of the forward period, in decimal years from the as-of date. Set only
    /// on FORWARD_YIELD points, always together with from_tenor, and greater than
    /// it. The yield is the forward rate from from_tenor to to_tenor. When
    /// CurveRequestProto.forward_term_years is T (1 when unset), to_tenor =
    /// from_tenor + T.
    #[prost(message, optional, tag = "4")]
    pub to_tenor: ::core::option::Option<super::super::models::util::DecimalValueProto>,
}
/// The computed yield curve for a single curve type (par, spot, or forward).
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CurveResultProto {
    /// Which curve type this result represents (PAR_YIELD, SPOT_YIELD, or FORWARD_YIELD).
    #[prost(enumeration = "super::super::models::position::MeasureProto", tag = "1")]
    pub curve_type: i32,
    /// The curve points: par and spot points ordered by ascending tenor, forward
    /// points by ascending from_tenor.
    #[prost(message, repeated, tag = "2")]
    pub points: ::prost::alloc::vec::Vec<CurvePointProto>,
}
/// Response from a curve construction request.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CurveResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The original request, echoed back for correlation.
    #[prost(message, optional, tag = "10")]
    pub curve_request: ::core::option::Option<CurveRequestProto>,
    /// One result per requested curve_type. For example, if the request asked for
    /// both PAR_YIELD and SPOT_YIELD, this will contain two CurveResultProto entries.
    #[prost(message, repeated, tag = "20")]
    pub curve_results: ::prost::alloc::vec::Vec<CurveResultProto>,
    /// Errors and warnings. Examples:
    ///    Warning: "Tenor gap between 7Y and 20Y — interpolation may be unreliable"
    ///    Error: "Insufficient inputs: need at least 2 bonds to bootstrap a curve"
    #[prost(message, optional, tag = "30")]
    pub summary: ::core::option::Option<super::util::errors::SummaryProto>,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// ProductInput — the dispatch field on ValuationRequestProto.
///
/// Exactly one variant should be set per request. The service routes to the
/// appropriate calculation engine based on which oneof field is populated.
///
/// Field numbers are reserved per the platform product roadmap:
///    1–7  fixed-income (bond, callable, tips, muni, amortizing, ...)
///    8    frn
///    9–12 rates/credit (swap, xccy, repo, loan)
///    13   mbs
///    14   equity
///    15   cash
///    16+  other (money market, futures, scenario, krd, ...)
///
/// The input types grouped by valuation engine: docs/adr/product_input_engine_input_types.md.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct ProductInput {
    #[prost(oneof = "product_input::Input", tags = "1, 2, 8, 13, 14, 15")]
    pub input: ::core::option::Option<product_input::Input>,
}
/// Nested message and enum types in `ProductInput`.
pub mod product_input {
    #[allow(clippy::derive_partial_eq_without_eq)]
    #[derive(Clone, PartialEq, ::prost::Oneof)]
    pub enum Input {
        /// Intended for coupon_type FIXED. Not validated today; see VS-69.
        #[prost(message, tag = "1")]
        Bond(super::BondInput),
        #[prost(message, tag = "2")]
        Tips(super::TipsInput),
        /// Intended for coupon_type FLOAT.
        #[prost(message, tag = "8")]
        Frn(super::FrnInput),
        /// MORTGAGE_BACKED. Valued by the bond engine today (G8, VS-71); see MbsInput.
        #[prost(message, tag = "13")]
        Mbs(super::MbsInput),
        /// Equities and funds priced per share. See EquityInput.
        #[prost(message, tag = "14")]
        Equity(super::EquityInput),
        /// Cash and money-market funds priced at NAV per unit. See CashInput.
        #[prost(message, tag = "15")]
        Cash(super::CashInput),
    }
}
/// ═══════════════════════════════════════════════════════════════════════════
/// BondInput — valuation request for a fixed-rate bond.
///
/// Static security details (coupon_rate, coupon_frequency, face_value,
/// maturity_date) are read from the SecurityProto. dated_date is not read
/// today; see VS-69.
///
/// Settlement date is read from ValuationRequestProto.asof_datetime.
/// When ValuationRequestProto.settlement_convention is set, the settlement date
/// is the effective settlement date it derives instead (LM-509).
///
/// clean_price (2) or yield_to_maturity (3), never both (LM-571).
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct BondInput {
    /// The bond security, with bond_details populated.
    /// Intended: ProductTypeProto.TREASURY_NOTE with coupon_type FIXED. A FLOAT
    /// coupon belongs on FrnInput (ProductInput.frn).
    /// Not validated today: any product_type is accepted and coupon_type is
    /// ignored. Check tracked in VS-69.
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// Market clean price as a percentage of face value (e.g. 99.75 = 99.75% of par).
    /// Instead of a price, a client may send yield_to_maturity (3); sending both
    /// is INVALID_ARGUMENT (LM-571).
    #[prost(message, optional, tag = "2")]
    pub clean_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// Optional yield to price the bond from (LM-571; amends LM-400, under which
    /// CLEAN_PRICE was only ever an input). See docs/adr/bond_yield_input.md.
    ///
    /// Units: decimal, 0-1 scale (e.g. 0.06 = 6.00% annual), the units of
    /// MeasureProto.YIELD_TO_MATURITY. Not a percentage: clean_price is a
    /// percentage of par, this is not (send 0.06, never 6).
    ///
    /// A price or a yield is required only for price-dependent measures: those
    /// whose catalog depends_on reaches CLEAN_PRICE, directly or through another
    /// measure (e.g. MARKET_VALUE, YIELD_TO_MATURITY, DIRTY_PRICE).
    ///
    /// A yield with no clean_price: the server solves the clean price from the
    /// yield, and that solved clean price is the price every price-dependent
    /// measure uses:
    ///    - CLEAN_PRICE returns the solved clean price.
    ///    - DIRTY_PRICE is the solved clean price plus accrued interest.
    ///    - ACCRUED_INTEREST is computed as before; it does not depend on price.
    ///      It is the gap between the solved clean price and DIRTY_PRICE.
    ///    - The risk measures, MACAULAY_DURATION, MODIFIED_DURATION, DV01 and
    ///      CONVEXITY, use the dirty price built on the solved clean price.
    ///    - Every other price-dependent measure (e.g. MARKET_VALUE,
    ///      CURRENT_YIELD) uses it too. YIELD_TO_MATURITY returns this yield.
    ///
    /// Both clean_price and yield_to_maturity set: INVALID_ARGUMENT. Neither one
    /// wins. The shared validator (check_product_input) reports it on
    /// product_input.bond.yield_to_maturity.
    ///
    /// yield_convention (30) governs both directions; there is no second
    /// convention field. COMPOUNDED inverts the MeasureProto YIELD_TO_MATURITY
    /// equation (w = DSC/E). STREET inverts the MSRB Rule G-33 final-period
    /// formula, for the CORP_BOND and AGENCY bonds it applies to.
    ///
    /// Absent when unset. Unset is not 0: a zero yield is a real input.
    #[prost(message, optional, tag = "3")]
    pub yield_to_maturity: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// Optional benchmark curve for Z-spread computation, expressed as a set of
    /// benchmark securities and their market clean prices. The engine bootstraps
    /// a zero-coupon spot curve internally. When omitted, Z-spread is not computed.
    #[prost(message, optional, tag = "10")]
    pub benchmark_curve: ::core::option::Option<SecurityBasedCurveInput>,
    /// Inputs for ADJUSTED_COST_BASIS; see CostBasisInput.
    #[prost(message, optional, tag = "20")]
    pub cost_basis: ::core::option::Option<CostBasisInput>,
    /// Optional yield convention (LM-522; moved here from
    /// ValuationRequestProto.yield_convention in LM-527, owner ruling 28 Nov 2026).
    /// A per-product calculation choice, like TipsInput.assumed_inflation_rate,
    /// not a request-wide setting like settlement_convention. This comment is the
    /// spec; valuation-service does the maths (VS-177), ledger-models only carries
    /// the value. See YieldConventionProto and docs/adr/yield_convention.md.
    ///    - COMPOUNDED (0, the default; unset reads COMPOUNDED): today's yield,
    ///      compounded at the coupon frequency, exactly as MeasureProto
    ///      YIELD_TO_MATURITY defines it. That definition's "Street/SIFMA stub
    ///      convention" (w = DSC/E) is COMPOUNDED, not STREET.
    ///    - STREET: a simple yield in the bond's final coupon period. STREET
    ///      applies only to CORP_BOND and AGENCY bonds with one cash flow left
    ///      (a fixed coupon, with redemption plus the final coupon still to pay):
    ///        y = (redemption + final coupon) / dirty price − 1,
    ///        annualised as 360 / days to maturity.
    ///      That is MSRB Rule G-33(b)(ii)(B)(2), for a security with one coupon
    ///      period or less to redemption:
    ///        Y = [(RV + R/M) − (P + AI)] ÷ (P + AI) × (M × E ÷ DSR)
    ///      with the day basis set by owner ruling (LM-522, 28 Nov 2026): days to
    ///      maturity (DSR) are actual days from the effective settlement date
    ///      (ValuationRequestProto.settlement_convention, LM-509) to the maturity
    ///      date, and the year (M × E) is 360, the money-market basis. So
    ///      M × E ÷ DSR = 360 ÷ actual days: actual days / 360, for CORP_BOND and
    ///      AGENCY only.
    ///      Dirty price = clean_price plus accrued interest on the bond's day
    ///      count (BondDetails.day_count, else its hierarchy default).
    ///      Example: redemption 100, final coupon 1.675, dirty price 100.75922,
    ///      70 days to maturity: (101.675 / 100.75922 − 1) × 360 / 70 = 4.674%.
    ///    - Other bond types ignore it and stay COMPOUNDED, with no error:
    ///      Treasuries (TBILL, TREASURY_NOTE, TREASURY_BOND, TIPS, TREASURY_FRN,
    ///      STRIPS; no Treasury final-period rule is defined here), SOVEREIGN_BOND,
    ///      MUNI_BOND and MORTGAGE_BACKED. So does a CORP_BOND or AGENCY bond with
    ///      more than one cash flow left or a coupon that is not fixed.
    /// Durations and DV01 follow the yield actually used. Accrued interest and
    /// clean_price do not change. The response does not say which convention
    /// was applied.
    #[prost(enumeration = "YieldConventionProto", tag = "30")]
    pub yield_convention: i32,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// TipsInput — valuation request for a Treasury Inflation-Protected Security.
///
/// Static security details: shared bond fields (real coupon_rate,
/// coupon_frequency, face_value, maturity_date) are read from
/// security.bond_details. TIPS-specific extras (base_cpi, index_date,
/// inflation_index_type) are read from security.tips_extension.
///
/// Settlement date is read from ValuationRequestProto.asof_datetime.
/// When ValuationRequestProto.settlement_convention is set, the settlement date
/// is the effective settlement date it derives instead (LM-509).
///
/// cpi (4) is the only CPI input. assumed_inflation_rate (5) is a forecast
/// of future inflation, not a CPI input.
///
/// By design, accepts no yield input (LM-571): price this from clean_price
/// only. BondInput.yield_to_maturity has no counterpart here.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct TipsInput {
    /// The TIPS security. Must be ProductTypeProto.TIPS with bond_details
    /// populated (coupon_type FIXED, etc.) and tips_extension populated with
    /// base_cpi set to the reference CPI index value at issuance.
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// Market clean price as a percentage of face value (e.g. 99.75 = 99.75% of par).
    /// A price is required only for price-dependent measures: those whose
    /// catalog depends_on reaches CLEAN_PRICE, directly or through another
    /// measure (e.g. MARKET_VALUE, YIELD_TO_MATURITY, REAL_YIELD).
    /// REFERENCE_CPI, INDEX_RATIO and INFLATION_COMPENSATION need no price.
    #[prost(message, optional, tag = "2")]
    pub clean_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// The CPI the index ratio is computed from: raw monthly index levels, or a
    /// reference CPI already derived for the settlement date. See
    /// MeasureProto.REFERENCE_CPI and MeasureProto.INDEX_RATIO.
    ///
    /// With readings, they must include the readings for months m-3 and m-2
    /// of settlement month m, the month of the UTC date of
    /// ValuationRequestProto.asof_datetime (asof_datetime.timestamp in UTC;
    /// time_zone is not used). A missing m-3 or m-2 makes the request invalid
    /// and it is rejected. They may also include the extra months that lot
    /// settlement dates need for MeasureProto.PROFIT_LOSS (LM-405); an extra
    /// month no date needs is allowed and ignored. A duplicate (year, month) or
    /// a month outside 1-12 is still rejected. See InflationIndexInput and
    /// MonthlyIndexReadings.
    /// With ValuationRequestProto.settlement_convention set, m is the month of
    /// the effective settlement date it derives instead (LM-509).
    #[prost(message, optional, tag = "4")]
    pub cpi: ::core::option::Option<InflationIndexInput>,
    /// Assumed annual inflation rate, in percent a year (3.0 = 3% a year),
    /// constant from the settlement date to maturity. Settlement date is read
    /// from ValuationRequestProto.asof_datetime.
    /// When ValuationRequestProto.settlement_convention is set, the settlement
    /// date is the effective settlement date it derives instead (LM-509).
    /// Used only for MeasureProto.PRESENT_VALUE_CASHFLOWS. The index ratio on
    /// payment date t is
    ///    ratio(t) = INDEX_RATIO at settlement x (1 + rate/100)^y,
    /// where y = days from settlement to t / 365 (ACT/365).
    /// Coupon = principal x ratio(t) x coupon rate per period.
    /// Principal at maturity = principal x max(ratio, 1), with ratio at maturity.
    /// Each row reports its ratio(t) in CashflowProto.index_ratio. Discounting
    /// of pv_amount is unchanged; see VS-159.
    /// Absent when unset. Unset is not 0%: valuation-service then uses today's
    /// INDEX_RATIO for every row, as before. See
    /// docs/adr/tips_assumed_inflation_rate.md.
    #[prost(message, optional, tag = "5")]
    pub assumed_inflation_rate: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// Inputs for ADJUSTED_COST_BASIS; see CostBasisInput.
    #[prost(message, optional, tag = "20")]
    pub cost_basis: ::core::option::Option<CostBasisInput>,
}
/// Inputs for ADJUSTED_COST_BASIS, reused by every typed input that supports it.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CostBasisInput {
    /// copied from the portfolio; unset = every default
    #[prost(message, optional, tag = "1")]
    pub elections: ::core::option::Option<
        super::super::models::portfolio::AmortisationElectionsProto,
    >,
    /// the holding's open lots
    #[prost(message, repeated, tag = "2")]
    pub lots: ::prost::alloc::vec::Vec<super::super::models::position::TaxLotProto>,
    /// Opt-in per-lot breakdown of ADJUSTED_COST_BASIS (LM-574).
    /// false (the default): ValuationResponseProto.lot_cost_basis stays empty,
    /// and the request serializes exactly as before.
    /// true: valuation-service adds one LotCostBasisProto per open lot.
    /// Products: Bond (TREASURY_NOTE, TREASURY_BOND, SOVEREIGN_BOND, CORP_BOND,
    /// AGENCY, MUNI_BOND, TBILL, STRIPS), TIPS, and FRN (TREASURY_FRN; SOFR and
    /// FED_FUNDS FRNs). Ignored on MbsInput: MBS has no ADJUSTED_COST_BASIS.
    /// See docs/adr/per_lot_cost_basis.md.
    #[prost(bool, tag = "3")]
    pub include_lot_breakdown: bool,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// InflationIndexInput — the inflation index a TIPS is linked to, and its CPI.
///
/// Either the raw monthly readings (valuation-service derives the reference
/// CPI for the settlement date, ValuationRequestProto.asof_datetime) or the
/// reference CPI itself. There is no source field: index names the index, and
/// where a reading came from is price-service's concern. See
/// docs/adr/inflation_index_input.md.
/// When ValuationRequestProto.settlement_convention is set, the settlement date
/// is the effective settlement date it derives instead (LM-509).
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct InflationIndexInput {
    /// The index security, with index_details.index_type set (e.g. CPI_U).
    /// Should match security.tips_extension.inflation_index_type on the TIPS.
    #[prost(message, optional, tag = "1")]
    pub index: ::core::option::Option<super::super::models::security::SecurityProto>,
    #[prost(oneof = "inflation_index_input::Cpi", tags = "2, 3")]
    pub cpi: ::core::option::Option<inflation_index_input::Cpi>,
}
/// Nested message and enum types in `InflationIndexInput`.
pub mod inflation_index_input {
    #[allow(clippy::derive_partial_eq_without_eq)]
    #[derive(Clone, PartialEq, ::prost::Oneof)]
    pub enum Cpi {
        /// Raw monthly index levels. Must include the readings for months m-3
        /// and m-2 of settlement month m, the month of the UTC date of
        /// ValuationRequestProto.asof_datetime (asof_datetime.timestamp in UTC;
        /// time_zone is not used); a missing m-3 or m-2 makes the request invalid
        /// and it is rejected. May also include the extra months that lot
        /// settlement dates need for MeasureProto.PROFIT_LOSS (LM-405); an extra
        /// month no date needs is allowed and ignored. A duplicate (year, month)
        /// or a month outside 1-12 is still rejected.
        /// With ValuationRequestProto.settlement_convention set, m is the month of
        /// the effective settlement date it derives instead (LM-509).
        #[prost(message, tag = "2")]
        Readings(super::MonthlyIndexReadings),
        /// Reference CPI for the settlement date, already derived
        /// (e.g. 310.32600). Used as-is: not rounded, not re-derived.
        #[prost(message, tag = "3")]
        ReferenceCpi(super::super::super::models::util::DecimalValueProto),
    }
}
/// A set of monthly index levels. A wrapper because a oneof cannot hold a
/// repeated field directly.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct MonthlyIndexReadings {
    /// When used as InflationIndexInput.readings, must include the readings
    /// for months m-3 and m-2 of settlement month m, the month of the UTC date
    /// of ValuationRequestProto.asof_datetime (asof_datetime.timestamp in UTC;
    /// time_zone is not used); a missing m-3 or m-2 makes the request invalid.
    /// May also include the extra months that lot settlement dates need for
    /// MeasureProto.PROFIT_LOSS (LM-405); an extra month no date needs is
    /// allowed and ignored. A month outside 1-12 is invalid.
    /// With ValuationRequestProto.settlement_convention set, m is the month of
    /// the effective settlement date it derives instead (LM-509).
    ///
    /// Order is not significant. Each (year, month) appears at most once; a
    /// request with a duplicate (year, month) is invalid and is rejected, even
    /// when the values agree.
    #[prost(message, repeated, tag = "1")]
    pub readings: ::prost::alloc::vec::Vec<MonthlyIndexReading>,
}
/// One published monthly index level, e.g. CPI-U NSA for July 2026.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct MonthlyIndexReading {
    /// Calendar year of the reading (e.g. 2026).
    #[prost(int32, tag = "1")]
    pub year: i32,
    /// Calendar month of the reading, 1-12.
    #[prost(int32, tag = "2")]
    pub month: i32,
    /// Index level in index points as published (e.g. 321.500). Not a rate.
    #[prost(message, optional, tag = "3")]
    pub value: ::core::option::Option<super::super::models::util::DecimalValueProto>,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// FrnInput — valuation request for a Floating Rate Note.
///
/// Static security details: shared bond fields (coupon_frequency, face_value,
/// dated_date, maturity_date) are read from security.bond_details; FRN-specific
/// extras (spread, reference_rate_index, reset_frequency) are read from
/// security.frn_extension. None are repeated on this message.
///
/// fixings (11) carries published reference-rate fixings.
///
/// Settlement date is read from ValuationRequestProto.asof_datetime.
/// When ValuationRequestProto.settlement_convention is set, the settlement date
/// is the effective settlement date it derives instead (LM-509).
///
/// By design, accepts no yield input (LM-571): price this from clean_price
/// only. BondInput.yield_to_maturity has no counterpart here.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct FrnInput {
    /// The FRN security. Must have bond_details and frn_extension populated.
    /// Intended for coupon_type FLOAT; a FIXED coupon belongs on BondInput.
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// Market clean price as a percentage of face value (e.g. 99.75 = 99.75% of par).
    #[prost(message, optional, tag = "2")]
    pub clean_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// Yield curve for projecting floating coupons and discounting cashflows.
    /// curve.index must match security.frn_extension.reference_rate_index.
    /// A single curve is used for both projection and discounting (single-curve framework).
    /// This is appropriate for RFR-based FRNs (SOFR, SONIA, ESTR, TONA).
    /// When curve is supplied, its meaning is unchanged by the rules below.
    ///
    /// A curve measure is a measure that projects or discounts the FRN's
    /// cashflows. A measure documented as "no curve is used" is not a curve
    /// measure.
    ///
    /// curve may be absent for a curve measure when fixings is present.
    /// valuation-service then builds a flat-forward curve from the latest
    /// fixing (see fixings). This is an approximation: one rate for every tenor.
    ///
    /// Flat-curve rate. r is a continuously-compounded zero rate per annum,
    /// as a decimal fraction (0.0436 = 4.36%), with time on Actual/365.
    /// T_BILL_13_WEEK: r = ln(1 + mmy*d/360) / (d/365), where
    ///    d   = the bill's days: Actual days from bill_issue_date to
    ///          bill_maturity_date of the latest fixing.
    ///    mmy = that fixing's money-market yield on Actual/360, as a decimal
    ///          fraction (0.0432 = 4.32%). valuation-service derives the
    ///          money-market yield, in percent, from ReferenceRateFixingProto.rate;
    ///          divide by 100 for mmy. rate itself stays percent, bank-discount
    ///          basis.
    /// Example: mmy = 0.0432, d = 91 gives r = 0.0436 (rounded).
    /// If the latest T_BILL_13_WEEK fixing lacks bill_issue_date or
    /// bill_maturity_date, d is undefined and, when curve is absent, the
    /// request is invalid for a curve measure.
    /// Every other index still requires curve until its flat-curve rate is
    /// defined here. Without curve, such a request is invalid for a curve
    /// measure.
    #[prost(message, optional, tag = "10")]
    pub curve: ::core::option::Option<YieldCurveInput>,
    /// Published fixings of the FRN's reference rate, one per fixing date.
    /// Each fixing.index must equal security.frn_extension.reference_rate_index.
    /// Order is not significant. A duplicate fixing_date makes the input invalid.
    ///
    /// The latest fixing is the one with the greatest fixing_date on or before
    /// the UTC date of ValuationRequestProto.asof_datetime (a fixing on that
    /// date counts). When curve is absent, it builds the flat-forward curve
    /// (see curve). When curve is absent and no fixing_date is on or before
    /// that date, the request is invalid for a curve measure.
    /// When ValuationRequestProto.settlement_convention is set, that date is the
    /// effective settlement date it derives instead (LM-509).
    ///
    /// A curve measure with neither curve nor fixings is invalid.
    #[prost(message, repeated, tag = "11")]
    pub fixings: ::prost::alloc::vec::Vec<ReferenceRateFixingProto>,
    /// Inputs for ADJUSTED_COST_BASIS; see CostBasisInput.
    #[prost(message, optional, tag = "20")]
    pub cost_basis: ::core::option::Option<CostBasisInput>,
}
/// One published fixing of a floating-rate benchmark, e.g. the 13-week
/// T-bill rate set at the 2026-10-19 auction.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct ReferenceRateFixingProto {
    /// The benchmark. Same enum as FrnExtensionProto.reference_rate_index
    /// (IndexTypeProto), and must equal it on the FRN being valued.
    #[prost(
        enumeration = "super::super::models::security::index::IndexTypeProto",
        tag = "1"
    )]
    pub index: i32,
    /// The date the rate was fixed: the auction date for T_BILL_13_WEEK,
    /// the business day the rate applies to for SOFR.
    /// FED_FUNDS: the business day the rate applies to, as for SOFR.
    #[prost(message, optional, tag = "2")]
    pub fixing_date: ::core::option::Option<super::super::models::util::LocalDateProto>,
    /// The index rate exactly as its source publishes it, in percent per annum.
    /// SOFR: the rate as the New York Fed publishes it: 4.32 = 4.32%.
    /// FED_FUNDS: the effective rate in percent, as the New York Fed
    /// publishes it: 4.33 = 4.33%.
    /// T_BILL_13_WEEK: the auction's high discount rate as Treasury
    /// publishes it, in percent on a bank-discount basis: 4.215 = 4.215%.
    /// Same value and unit as IssuanceProto.high_discount_rate.
    /// Neither is a decimal fraction, nor yet the rate the FRN accrues on.
    /// For T_BILL_13_WEEK valuation-service converts it to the money-market
    /// yield using bill_maturity_date; for SOFR it converts it from percent.
    /// For FED_FUNDS it converts it from percent too, as for SOFR; it is not a
    /// decimal fraction either.
    #[prost(message, optional, tag = "3")]
    pub rate: ::core::option::Option<super::super::models::util::DecimalValueProto>,
    /// T_BILL_13_WEEK only: the maturity date of the bill whose auction set
    /// this fixing. valuation-service uses it for the bill's actual days to
    /// maturity when it converts rate. Unset for SOFR and FED_FUNDS.
    #[prost(message, optional, tag = "4")]
    pub bill_maturity_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// T_BILL_13_WEEK only: the issue date of the auction chosen for this
    /// fixing, copied from that issuance's IssuanceProto.auction_issue_date.
    /// A reopened bill uses the reopening's own issue date, not the original
    /// auction's. valuation-service counts the bill's days to maturity from
    /// here to bill_maturity_date. Unset for SOFR and FED_FUNDS.
    #[prost(message, optional, tag = "5")]
    pub bill_issue_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// MbsInput — valuation request for a mortgage-backed security (LM-408).
///
/// Static pool data (pass_through_rate, wac, wam, current_factor, psa_speed,
/// ...) is read from security.bond_details and security.mbs_extension. None
/// is repeated on this message.
///
/// G8 (valuation-service known gap 8, tracked as VS-71): MORTGAGE_BACKED is
/// valued as a bullet fixed-rate bond (no amortisation or prepayment), because
/// it descends from BOND. The mbs input type gives MBS its own route, but it still
/// uses the bond engine, so the numbers are unchanged until a real MBS engine
/// replaces it.
///
/// Fields 10-19 are kept free for later prepayment and curve inputs. Do not
/// use them for anything else.
///
/// Settlement date is read from ValuationRequestProto.asof_datetime.
/// When ValuationRequestProto.settlement_convention is set, the settlement date
/// is the effective settlement date it derives instead (LM-509).
/// See docs/adr/product_input_engine_input_types.md.
///
/// By design, accepts no yield input (LM-571): price this from clean_price
/// only. BondInput.yield_to_maturity has no counterpart here.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct MbsInput {
    /// The MBS security: ProductTypeProto.MORTGAGE_BACKED with bond_details and
    /// mbs_extension populated.
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// Market clean price as a percentage of current face: the original face
    /// times mbs_extension.current_factor, not the original face
    /// (e.g. 101.5 = 101.5% of current face).
    #[prost(message, optional, tag = "2")]
    pub clean_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// Inputs for ADJUSTED_COST_BASIS; see CostBasisInput.
    #[prost(message, optional, tag = "20")]
    pub cost_basis: ::core::option::Option<CostBasisInput>,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// EquityInput — valuation request for an equity or fund priced per share
/// (LM-408). Unit-priced: market value is unit_price x quantity, no accrual.
/// See docs/adr/product_input_engine_input_types.md.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct EquityInput {
    /// The equity security (e.g. COMMON_STOCK, ETF).
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// Market price per share, in the security's currency (e.g. 187.25 = 187.25
    /// per share). Not a percentage of face.
    #[prost(message, optional, tag = "2")]
    pub unit_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// CashInput — valuation request for cash or a money-market fund (LM-408).
/// Unit-priced: market value is unit_price x quantity, no accrual.
/// See docs/adr/product_input_engine_input_types.md.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CashInput {
    /// The cash or money-market fund security (e.g. CURRENCY, MONEY_MARKET_FUND).
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// NAV per unit, in the security's currency (e.g. 1.00 for cash or a stable
    /// NAV fund). Not a percentage of face.
    #[prost(message, optional, tag = "2")]
    pub unit_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// YieldCurveInput — a term structure of continuously compounded zero rates.
///
/// Used to project forward rates for floating coupons and to compute
/// discount factors for present-valuing cashflows.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct YieldCurveInput {
    /// The benchmark this curve represents (e.g. SOFR, SONIA).
    /// Must match the FRN security's reference_rate_index. valuation-service
    /// rejects a mismatch with INVALID_ARGUMENT. An unset index
    /// (UNKNOWN_INDEX_TYPE) is accepted.
    #[prost(
        enumeration = "super::super::models::security::index::IndexTypeProto",
        tag = "1"
    )]
    pub index: i32,
    /// As-of date for the curve, typically today or the most recent business day.
    #[prost(message, optional, tag = "2")]
    pub reference_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// Term structure points, must be sorted by tenor strictly ascending.
    #[prost(message, repeated, tag = "3")]
    pub points: ::prost::alloc::vec::Vec<CurvePoint>,
}
/// A single point on a yield curve.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CurvePoint {
    /// Time from reference_date in years (e.g. 0.25, 0.5, 1.0, 2.0, 5.0, 10.0).
    #[prost(message, optional, tag = "1")]
    pub tenor: ::core::option::Option<super::super::models::util::DecimalValueProto>,
    /// Continuously compounded zero rate as a decimal (e.g. 0.0425 = 4.25%).
    /// Not a percentage — 4.25 would be interpreted as 425%.
    #[prost(message, optional, tag = "2")]
    pub rate: ::core::option::Option<super::super::models::util::DecimalValueProto>,
}
/// ═══════════════════════════════════════════════════════════════════════════
/// SecurityBasedCurveInput — a benchmark curve specified as a set of benchmark
/// securities and their observed market clean prices.
///
/// The valuation engine bootstraps a zero-coupon spot rate curve from these
/// inputs using a closed-form iterative bootstrap (shortest maturity first).
/// Callers do not supply rates directly; the engine derives them internally.
/// ═══════════════════════════════════════════════════════════════════════════
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct SecurityBasedCurveInput {
    /// Which government benchmark this curve represents.
    /// Must be one of the government curve identifiers: US_TREASURY, UK_GILT,
    /// DE_BUND, JP_JGB.
    #[prost(
        enumeration = "super::super::models::security::index::IndexTypeProto",
        tag = "1"
    )]
    pub index: i32,
    /// As-of date for the curve, typically today or the most recent business day.
    #[prost(message, optional, tag = "2")]
    pub reference_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// Benchmark securities sorted by maturity ascending. Each entry pairs a
    /// security with its observed clean price. The engine processes them in order,
    /// bootstrapping the zero rate at each maturity from the previously solved
    /// shorter-dated zeros.
    #[prost(message, repeated, tag = "3")]
    pub points: ::prost::alloc::vec::Vec<SecurityCurvePoint>,
}
/// A benchmark security and its market clean price, used as one input to the
/// bootstrap algorithm in SecurityBasedCurveInput.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct SecurityCurvePoint {
    /// The benchmark bond (must have fixed coupon, maturity_date, coupon_frequency,
    /// face_value, and coupon_rate populated).
    #[prost(message, optional, tag = "1")]
    pub security: ::core::option::Option<super::super::models::security::SecurityProto>,
    /// Market clean price as a percentage of face value (e.g. 99.50 = 99.50% of par).
    #[prost(message, optional, tag = "2")]
    pub clean_price: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
}
/// The yield convention of a bond valuation (LM-522; on BondInput since
/// LM-527). The spec, including when STREET applies and its day basis, is the
/// comment on BondInput.yield_convention. Never renumber these values.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum YieldConventionProto {
    /// Today's yield, compounded at the coupon frequency (MeasureProto
    /// YIELD_TO_MATURITY). The default: an unset field reads COMPOUNDED.
    Compounded = 0,
    /// Simple yield in the final coupon period, MSRB Rule G-33(b)(ii)(B)(2),
    /// actual days over 360, for CORP_BOND and AGENCY only. The existing
    /// "Street/SIFMA stub convention" in measure.proto is COMPOUNDED, not this.
    Street = 1,
}
impl YieldConventionProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            YieldConventionProto::Compounded => "COMPOUNDED",
            YieldConventionProto::Street => "STREET",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "COMPOUNDED" => Some(Self::Compounded),
            "STREET" => Some(Self::Street),
            _ => None,
        }
    }
}
/// Developer notes. This will need some re-organization once we start thinking through
/// varied valuations (e.g. value over a time range, value multiple securities in the same
/// request/etc. For now, the caller will need to make individual requests.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct ValuationRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// Only supports GET, since there is no backing store, so CREATE isn't relevant. SEARCH isn't relevant either.
    /// VALIDATE could be implemented later, e.g. if the caller wants to check their inputs are correct.
    #[prost(enumeration = "super::util::RequestOperationTypeProto", tag = "10")]
    pub operation_type: i32,
    /// The list of measures to be generated by this request, e.g. MARKET_VALUE, CURRENT_YIELD, etc.
    #[prost(
        enumeration = "super::super::models::position::MeasureProto",
        repeated,
        tag = "30"
    )]
    pub measures: ::prost::alloc::vec::Vec<i32>,
    /// The positions we are going to value.
    #[prost(message, optional, tag = "21")]
    pub position_input: ::core::option::Option<
        super::super::models::position::PositionProto,
    >,
    /// The asof datetime for the valuation.
    #[prost(message, optional, tag = "23")]
    pub asof_datetime: ::core::option::Option<
        super::super::models::util::LocalTimestampProto,
    >,
    /// Product-specific input — determines the calculation path in the service.
    /// The service values from this input alone. Build it with
    /// ProductInputs.forSecurity (LM-410).
    #[prost(message, optional, tag = "70")]
    pub product_input: ::core::option::Option<ProductInput>,
    /// Optional settlement convention (LM-509). It sets the effective settlement
    /// date of this request: the date every settlement-dependent rule in
    /// product_inputs.proto and measure.proto uses (accrued interest, the
    /// settlement month of a TIPS reference CPI, the latest FRN fixing, and so on).
    ///    - Unset: the effective settlement date is the UTC date of asof_datetime,
    ///      exactly as before LM-509, and the response leaves settlement_date and
    ///      measure_asof_date unset.
    ///    - Set: the effective settlement date is trade_date plus
    ///      settlement_lag_business_days business days on the calendar_id
    ///      calendar (see SettlementConventionProto). The response returns it in
    ///      ValuationResponseProto.settlement_date.
    /// asof_datetime still selects the market data either way.
    /// A message field, so unset is distinct from a lag of 0.
    /// Lots are not covered (LM-580): a lot's settlement date is always its
    /// TaxLotProto.open_date (the trade date) plus the product's settlement lag,
    /// not this convention.
    #[prost(message, optional, tag = "80")]
    pub settlement_convention: ::core::option::Option<SettlementConventionProto>,
}
/// How the effective settlement date is derived (LM-509). This comment is the
/// spec; valuation-service computes the date, ledger-models only carries it.
///
///    settlement_date = trade_date plus settlement_lag_business_days business
///    days on the calendar_id calendar.
///
/// A business day is a weekday that is not a holiday on that calendar. Count
/// forward from trade_date: business day 1 is the first business day after
/// trade_date. A lag of 0 settles on trade_date itself when trade_date is a
/// business day. With a lag of 0, a trade_date that is not a business day on
/// the calendar rolls forward to the next business day.
/// Example: trade_date 2026-11-25, lag 1, US_SIFMA. 2026-11-26 is Thanksgiving
/// (a SIFMA holiday) and 2026-11-27 is a SIFMA early close, which is still a
/// business day, so the settlement date is 2026-11-27.
/// Example: trade_date 2026-11-28 (Saturday), lag 0, US_SIFMA settles on
/// 2026-11-30.
///
/// Invalid, rejected by valuation-service with INVALID_ARGUMENT:
///    - trade_date unset while settlement_convention is set;
///    - calendar_id empty or blank, or a calendar valuation-service does not
///      know.
/// ledger-models does not check calendar ids: valuation-service owns the
/// calendars, so a new calendar needs no ledger-models release.
/// See docs/adr/settlement_convention.md.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct SettlementConventionProto {
    /// The trade date the lag counts from.
    #[prost(message, optional, tag = "1")]
    pub trade_date: ::core::option::Option<super::super::models::util::LocalDateProto>,
    /// Settlement lag in business days on calendar_id (e.g. 1 for T+1). 0 means
    /// same-day settlement, rolled forward to the next business day when
    /// trade_date is not one (see SettlementConventionProto).
    #[prost(uint32, tag = "2")]
    pub settlement_lag_business_days: u32,
    /// Calendar identifier, e.g. US_SIFMA (SIFMA US bond-market holidays).
    #[prost(string, tag = "3")]
    pub calendar_id: ::prost::alloc::string::String,
}
/// One redemption candidate of a callable bond and its yield (LM-551):
/// an entry of ValuationResponseProto.call_yields. See
/// docs/adr/call_yields_response.md. Wrappers only carry the entries;
/// valuation-service (VS-199) selects the candidates and solves the yields.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CallYieldProto {
    /// The call candidate's date, or the bond's maturity_date on the last entry.
    #[prost(message, optional, tag = "1")]
    pub redemption_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// Clean redemption price per 100 face: 103.5 = 103.5% of face. 100 on the
    /// maturity entry.
    #[prost(message, optional, tag = "2")]
    pub price: ::core::option::Option<super::super::models::util::DecimalValueProto>,
    /// The call entry's type (bond/call_schedule.proto). UNKNOWN_CALL_TYPE on
    /// the maturity entry. Never MAKE_WHOLE: make-whole calls are not
    /// candidates.
    #[prost(
        enumeration = "super::super::models::security::bond::CallTypeProto",
        tag = "3"
    )]
    pub call_type: i32,
    /// The yield to redemption_date at price: YIELD_TO_MATURITY's formula and
    /// units (decimal, 0-1 scale; 0.0553459 = 5.53459%). Named redemption_yield
    /// because yield is a keyword in Python and Rust.
    #[prost(message, optional, tag = "4")]
    pub redemption_yield: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
}
/// One open lot's cost basis (LM-574): an entry of
/// ValuationResponseProto.lot_cost_basis, filled only when
/// CostBasisInput.include_lot_breakdown is true. See
/// docs/adr/per_lot_cost_basis.md.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct LotCostBasisProto {
    /// Zero-based position of the lot in CostBasisInput.lots, in request lot
    /// order. Closed lots (open_quantity unset or zero) are left out, so
    /// indices can have gaps.
    #[prost(uint32, tag = "1")]
    pub lot_index: u32,
    /// The lot's acb_i from MeasureProto.ADJUSTED_COST_BASIS, in the same units
    /// (per 100 face, clean). TIPS: nominal, real_acb_i * IndexRatio(valuation
    /// date).
    #[prost(message, optional, tag = "2")]
    pub adjusted_cost_basis: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
    /// The lot's TaxLotProto.price, passed through unchanged. TIPS: the real
    /// (unadjusted) price, not nominal. Not reconciled to the
    /// UNADJUSTED_COST_BASIS measure: that passes through the input price when
    /// one is sent, and only otherwise weights the open lots' prices (LM-572).
    #[prost(message, optional, tag = "3")]
    pub unadjusted_cost_basis: ::core::option::Option<
        super::super::models::util::DecimalValueProto,
    >,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct ValuationResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(message, optional, tag = "20")]
    pub valuation_request: ::core::option::Option<ValuationRequestProto>,
    #[prost(message, repeated, tag = "30")]
    pub measure_results: ::prost::alloc::vec::Vec<
        super::super::models::position::MeasureMapEntry,
    >,
    #[prost(message, optional, tag = "40")]
    pub summary: ::core::option::Option<super::util::errors::SummaryProto>,
    /// The full schedule of cashflows, populated when PRESENT_VALUE_CASHFLOWS is requested.
    /// Each entry represents a single coupon or principal payment with PV and FV amounts.
    #[prost(message, repeated, tag = "50")]
    pub cashflows: ::prost::alloc::vec::Vec<
        super::super::models::valuation::CashflowProto,
    >,
    /// The effective settlement date (LM-509): trade_date plus
    /// settlement_lag_business_days business days on the calendar_id calendar,
    /// from ValuationRequestProto.settlement_convention.
    /// Unset when the request has no convention.
    #[prost(message, optional, tag = "60")]
    pub settlement_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// The date every measure in measure_results is computed at (LM-509). It
    /// equals settlement_date today; it is a separate field for a future forward
    /// valuation, where the two may differ.
    /// Unset when the request has no convention.
    #[prost(message, optional, tag = "61")]
    pub measure_asof_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// Every redemption candidate of a callable bond (LM-551), in ascending
    /// redemption_date order: each non-make-whole call candidate after
    /// settlement, by CallTypeProto's rules, then maturity.
    /// Maturity is always the last entry. Call exercisable at settlement
    /// (LM-556): a FROM_DATE or PAR_CALL window open at settlement uses the
    /// notice date, settlement + 30 calendar days, unadjusted, and is left out
    /// if that date is not before the window's end; a ONE_TIME call on or
    /// before settlement is left out.
    /// Filled when YIELD_TO_WORST or YIELD_TO_NEXT_CALL is requested; empty
    /// otherwise, and empty on a CALLABLE_WITHOUT_SCHEDULE error. When no
    /// candidate is left after settlement it holds only the maturity entry
    /// (NO_CALL_AFTER_SETTLEMENT).
    #[prost(message, repeated, tag = "70")]
    pub call_yields: ::prost::alloc::vec::Vec<CallYieldProto>,
    /// The redemption_date of the call_yields entry with the lowest
    /// redemption_yield: the date YIELD_TO_WORST is computed to (LM-551).
    /// Ties: the earliest date. Unset when call_yields is empty.
    #[prost(message, optional, tag = "71")]
    pub yield_to_worst_date: ::core::option::Option<
        super::super::models::util::LocalDateProto,
    >,
    /// Per-lot breakdown of ADJUSTED_COST_BASIS (LM-574), one entry per open lot
    /// in ascending lot_index order. lot_index is zero-based in request lot
    /// order (CostBasisInput.lots). Closed lots (open_quantity unset or zero)
    /// are left out.
    /// Products: Bond (TREASURY_NOTE, TREASURY_BOND, SOVEREIGN_BOND, CORP_BOND,
    /// AGENCY, MUNI_BOND, TBILL, STRIPS), TIPS, and FRN (TREASURY_FRN; SOFR and
    /// FED_FUNDS FRNs). Ignored on MbsInput: MBS has no ADJUSTED_COST_BASIS.
    /// ADJUSTED_COST_BASIS in measure_results equals the quantity-weighted sum
    /// of the entries: sum(open_quantity_i * adjusted_cost_basis_i) /
    /// sum(open_quantity_i), with open_quantity_i read from
    /// CostBasisInput.lots\[lot_index\].
    /// All-or-nothing: every open lot when ADJUSTED_COST_BASIS is present, never
    /// partial. Empty when include_lot_breakdown is false, for MBS, or when
    /// ADJUSTED_COST_BASIS is absent (no open lots, missing data).
    /// Join entries to lots through the request echoed in valuation_request.
    #[prost(message, repeated, tag = "80")]
    pub lot_cost_basis: ::prost::alloc::vec::Vec<LotCostBasisProto>,
}
