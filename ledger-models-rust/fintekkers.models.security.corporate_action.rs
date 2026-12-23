/// One cash dividend declared on one security (LM-591). See
/// docs/adr/dividend.md.
///
/// A plain record: it carries no adjustment maths. Prices stay as traded
/// (PriceTypeProto.ABSOLUTE, PriceSourceProto.MARKET with PriceKindProto.CLOSE).
/// Total-return and split-adjusted series come only from
/// Valuation.RunPriceSeries, served by Security.GetPriceSeries.
///
/// Absent means unknown, never 0 or a default date.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct DividendProto {
    #[prost(enumeration = "super::super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::util::VersionProto>,
    /// This record's id. Re-sending a record with the same uuid updates it.
    #[prost(message, optional, tag = "5")]
    pub uuid: ::core::option::Option<super::super::util::UuidProto>,
    /// Knowledge time: when we learned this version of the record. Never an
    /// effective date; ex_date, record_date and pay_date are the effective
    /// dates. A query at an earlier as_of returns what was known then.
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::super::util::LocalTimestampProto>,
    /// The security that pays the dividend. Only its UUID. Required.
    #[prost(message, optional, tag = "10")]
    pub security_id: ::core::option::Option<super::super::util::UuidProto>,
    /// The first date the security trades without the dividend. Required.
    #[prost(message, optional, tag = "11")]
    pub ex_date: ::core::option::Option<super::super::util::LocalDateProto>,
    /// The date holders of record are fixed. Unset means unknown.
    #[prost(message, optional, tag = "12")]
    pub record_date: ::core::option::Option<super::super::util::LocalDateProto>,
    /// The date the cash is paid. Unset means unknown: not yet announced. Never
    /// a default date.
    #[prost(message, optional, tag = "13")]
    pub pay_date: ::core::option::Option<super::super::util::LocalDateProto>,
    /// The cash per share: gross, before any withholding tax, per pre-split
    /// share as of ex_date, in settlement_currency. "Pre-split" means per share
    /// outstanding on ex_date: a split after ex_date never restates it. Never
    /// split- or currency-adjusted. Required.
    #[prost(message, optional, tag = "14")]
    pub amount: ::core::option::Option<super::super::util::DecimalValueProto>,
    /// The currency amount is paid in: a cash security link (is_link = true),
    /// as SecurityProto.settlement_currency. Required.
    #[prost(message, optional, tag = "15")]
    pub settlement_currency: ::core::option::Option<super::SecurityProto>,
    /// REGULAR or SPECIAL. Required: never UNKNOWN_DIVIDEND_TYPE on write.
    #[prost(enumeration = "DividendTypeProto", tag = "16")]
    pub dividend_type: i32,
    /// The tax character of amount (LM-676), split by type: each split's
    /// amount_per_share is in the same units as amount (gross, per share
    /// outstanding on ex_date, in settlement_currency). Optional.
    /// Empty means unknown: the tax character is not yet published. Never read
    /// as all ORDINARY.
    /// When present, the splits sum exactly to amount (numeric equality of the
    /// decimals; scale is ignored, so 0.3 + 0.20 equals 0.50). Checked by the
    /// DividendRules validator in every language.
    /// The split never changes amount or total return: DIVIDEND_INCOME counts
    /// the whole amount, return of capital included. A RETURN_OF_CAPITAL split
    /// changes only the tax measures (see MeasureProto.ADJUSTED_COST_BASIS).
    #[prost(message, repeated, tag = "17")]
    pub tax_splits: ::prost::alloc::vec::Vec<DividendTaxSplitProto>,
}
/// One part of a dividend's amount, by tax character (LM-676).
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct DividendTaxSplitProto {
    #[prost(enumeration = "DividendTaxTypeProto", tag = "1")]
    pub tax_type: i32,
    /// This part, per share: the same units as DividendProto.amount. Required
    /// on every split.
    #[prost(message, optional, tag = "2")]
    pub amount_per_share: ::core::option::Option<super::super::util::DecimalValueProto>,
    #[prost(enumeration = "DividendTaxSplitStatusProto", tag = "3")]
    pub status: i32,
}
/// The kind of cash dividend (LM-591). See docs/adr/dividend.md.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum DividendTypeProto {
    /// Unset. Never written by a service; a reader treats it as unknown.
    UnknownDividendType = 0,
    /// An ordinary, recurring dividend.
    Regular = 1,
    /// A one-off distribution outside the regular schedule.
    Special = 2,
}
impl DividendTypeProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            DividendTypeProto::UnknownDividendType => "UNKNOWN_DIVIDEND_TYPE",
            DividendTypeProto::Regular => "REGULAR",
            DividendTypeProto::Special => "SPECIAL",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_DIVIDEND_TYPE" => Some(Self::UnknownDividendType),
            "REGULAR" => Some(Self::Regular),
            "SPECIAL" => Some(Self::Special),
            _ => None,
        }
    }
}
/// The tax character of one part of a dividend (LM-676). See
/// docs/adr/dividend.md.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum DividendTaxTypeProto {
    /// Unset. Never written by a service; a reader treats it as unknown.
    UnknownDividendTaxType = 0,
    /// A qualified dividend.
    Qualified = 1,
    /// An ordinary (non-qualified) dividend.
    Ordinary = 2,
    /// Return of capital: lowers the holder's tax basis, never below zero (see
    /// MeasureProto.ADJUSTED_COST_BASIS). Still cash: counted in
    /// DIVIDEND_INCOME.
    ReturnOfCapital = 3,
    /// A capital gain distribution.
    CapitalGain = 4,
}
impl DividendTaxTypeProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            DividendTaxTypeProto::UnknownDividendTaxType => "UNKNOWN_DIVIDEND_TAX_TYPE",
            DividendTaxTypeProto::Qualified => "QUALIFIED",
            DividendTaxTypeProto::Ordinary => "ORDINARY",
            DividendTaxTypeProto::ReturnOfCapital => "RETURN_OF_CAPITAL",
            DividendTaxTypeProto::CapitalGain => "CAPITAL_GAIN",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_DIVIDEND_TAX_TYPE" => Some(Self::UnknownDividendTaxType),
            "QUALIFIED" => Some(Self::Qualified),
            "ORDINARY" => Some(Self::Ordinary),
            "RETURN_OF_CAPITAL" => Some(Self::ReturnOfCapital),
            "CAPITAL_GAIN" => Some(Self::CapitalGain),
            _ => None,
        }
    }
}
/// Whether a tax split is the payer's estimate or its final figure (LM-676).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum DividendTaxSplitStatusProto {
    /// Unset. Never written by a service; a reader treats it as unknown.
    UnknownTaxSplitStatus = 0,
    /// An estimate, published at or before pay_date. A later version of the
    /// record (a newer as_of) may replace it.
    Estimated = 1,
    /// The final figure, as reported after the tax year.
    Final = 2,
}
impl DividendTaxSplitStatusProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            DividendTaxSplitStatusProto::UnknownTaxSplitStatus => {
                "UNKNOWN_TAX_SPLIT_STATUS"
            }
            DividendTaxSplitStatusProto::Estimated => "ESTIMATED",
            DividendTaxSplitStatusProto::Final => "FINAL",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_TAX_SPLIT_STATUS" => Some(Self::UnknownTaxSplitStatus),
            "ESTIMATED" => Some(Self::Estimated),
            "FINAL" => Some(Self::Final),
            _ => None,
        }
    }
}
/// One stock split (or reverse split) of one security (LM-591). See
/// docs/adr/split.md.
///
/// A split restates lot quantity and per-share cost; total cost is unchanged.
/// Prices stay as traded (PriceTypeProto.ABSOLUTE, PriceSourceProto.MARKET
/// with PriceKindProto.CLOSE). Split-adjusted series come only from
/// Valuation.RunPriceSeries, served by Security.GetPriceSeries. A split is
/// this record, never a TransactionTypeProto value.
///
/// A plain record: it carries no ratio or adjustment maths.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct SplitProto {
    #[prost(enumeration = "super::super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::util::VersionProto>,
    /// This record's id. Re-sending a record with the same uuid updates it.
    #[prost(message, optional, tag = "5")]
    pub uuid: ::core::option::Option<super::super::util::UuidProto>,
    /// Knowledge time: when we learned this version of the record. Never an
    /// effective date; ex_date is the effective date. A query at an earlier
    /// as_of returns what was known then.
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::super::util::LocalTimestampProto>,
    /// The security that splits. Only its UUID. Required.
    #[prost(message, optional, tag = "10")]
    pub security_id: ::core::option::Option<super::super::util::UuidProto>,
    /// The first date the security trades on the post-split basis. Required.
    #[prost(message, optional, tag = "11")]
    pub ex_date: ::core::option::Option<super::super::util::LocalDateProto>,
    /// from_quantity old shares become to_quantity new shares. Both required
    /// and decimal, so a 3-for-2 split is exact.
    ///    10-for-1 split: from_quantity 1, to_quantity 10.
    ///    1-for-10 reverse split: from_quantity 10, to_quantity 1.
    ///    3-for-2 split: from_quantity 2, to_quantity 3.
    #[prost(message, optional, tag = "12")]
    pub from_quantity: ::core::option::Option<super::super::util::DecimalValueProto>,
    #[prost(message, optional, tag = "13")]
    pub to_quantity: ::core::option::Option<super::super::util::DecimalValueProto>,
    /// Cash per whole post-split share, paid for fractions, in the security's
    /// settlement currency (SecurityProto.settlement_currency of security_id).
    /// Unset means no cash in lieu was paid. Never 0 for "none".
    #[prost(message, optional, tag = "14")]
    pub cash_in_lieu: ::core::option::Option<super::super::util::DecimalValueProto>,
}
