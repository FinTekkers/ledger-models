/// The issuing agency for an Agency MBS pass-through. Drives wire-format
/// distinctions and credit treatment downstream.
///    FNMA  — Fannie Mae (Federal National Mortgage Association)
///    FHLMC — Freddie Mac (Federal Home Loan Mortgage Corporation)
///    GNMA  — Ginnie Mae (Government National Mortgage Association)
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum AgencyProto {
    AgencyUnknown = 0,
    Fnma = 1,
    Fhlmc = 2,
    Gnma = 3,
}
impl AgencyProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            AgencyProto::AgencyUnknown => "AGENCY_UNKNOWN",
            AgencyProto::Fnma => "FNMA",
            AgencyProto::Fhlmc => "FHLMC",
            AgencyProto::Gnma => "GNMA",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "AGENCY_UNKNOWN" => Some(Self::AgencyUnknown),
            "FNMA" => Some(Self::Fnma),
            "FHLMC" => Some(Self::Fhlmc),
            "GNMA" => Some(Self::Gnma),
            _ => None,
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum AuctionTypeProto {
    /// Unset or not known.
    UnknownAuctionType = 0,
    /// All winning bidders pay one clearing price. US Treasury auctions from 1998-11-01.
    SinglePrice = 1,
    /// Each winning bidder pays the price it bid. US Treasury auctions before 1998-11-01.
    MultiplePrice = 2,
}
impl AuctionTypeProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            AuctionTypeProto::UnknownAuctionType => "UNKNOWN_AUCTION_TYPE",
            AuctionTypeProto::SinglePrice => "SINGLE_PRICE",
            AuctionTypeProto::MultiplePrice => "MULTIPLE_PRICE",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_AUCTION_TYPE" => Some(Self::UnknownAuctionType),
            "SINGLE_PRICE" => Some(Self::SinglePrice),
            "MULTIPLE_PRICE" => Some(Self::MultiplePrice),
            _ => None,
        }
    }
}
///
/// Issuance proto contains the following:
/// - changes in outstanding quantities.
/// - auction
/// - auction date
/// - issue date (note: original issue date is found on the base security)
/// - announcement date
/// - pre-auction outstanding quantity
/// - offering amount
/// - auction type (e.g. single price)
/// - price (if single price auction)
/// - award details, i.e. below. The above should apply to corproate issuance also
/// <PrimaryDealerTendered>136650000000</PrimaryDealerTendered>
/// <PrimaryDealerAccepted>32879650000</PrimaryDealerAccepted>
/// <DirectBidderTendered>9525000000</DirectBidderTendered>
/// <DirectBidderAccepted>3548785000</DirectBidderAccepted>
/// <IndirectBidderTendered>9055736500</IndirectBidderTendered>
/// <IndirectBidderAccepted>8145454000</IndirectBidderAccepted>
/// <CompetitiveTendered>155230736500</CompetitiveTendered>
/// <CompetitiveAccepted>44573889000</CompetitiveAccepted>
/// <NonCompetitiveAccepted>326458500</NonCompetitiveAccepted>
/// <SOMATendered>0</SOMATendered>
/// <SOMAAccepted>0</SOMAAccepted>
/// <FIMATendered>100000000</FIMATendered>
/// <FIMAAccepted>100000000</FIMAAccepted>
/// <TotalTendered>155657195000</TotalTendered>
/// <TotalAccepted>45000347500</TotalAccepted>
/// - tender offer
/// - ?
///
///
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct IssuanceProto {
    #[prost(enumeration = "super::super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::util::VersionProto>,
    /// Primary Key not needed currently as these will be stored on the security object
    ///    fintekkers.models.util.UUIDProto uuid = 5;
    ///
    ///    bool is_link = 7;
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::super::util::LocalTimestampProto>,
    #[prost(message, optional, tag = "8")]
    pub valid_from: ::core::option::Option<super::super::util::LocalTimestampProto>,
    #[prost(message, optional, tag = "9")]
    pub valid_to: ::core::option::Option<super::super::util::LocalTimestampProto>,
    /// *
    /// The date the auction was announced, has no bearing on the economics of the bond
    #[prost(message, optional, tag = "20")]
    pub auction_announcement_date: ::core::option::Option<
        super::super::util::LocalDateProto,
    >,
    /// *
    /// The date of the issue relating to this auction, i.e. when the securities will be issued to
    /// buyers
    #[prost(message, optional, tag = "21")]
    pub auction_issue_date: ::core::option::Option<super::super::util::LocalDateProto>,
    /// *
    /// The amount of this security that is outstanding in the market before this auction
    #[prost(message, optional, tag = "22")]
    pub post_auction_outstanding_quantity: ::core::option::Option<
        super::super::util::DecimalValueProto,
    >,
    /// *
    /// The amount of bond issuance expected during this auction. This is an indicative amount and
    /// may not be the exact amount issued. For example in US Treasuries the amount issued to competitive
    /// bidders (e.g. primary dealers) might √ary from this number. Additional bonds may be bought by
    /// Federal programs such as SOMA/FIMA.
    #[prost(message, optional, tag = "23")]
    pub auction_offering_amount: ::core::option::Option<
        super::super::util::DecimalValueProto,
    >,
    /// **
    /// The type of auction, see the enum for details on types.
    #[prost(enumeration = "AuctionTypeProto", tag = "24")]
    pub auction_type: i32,
    /// *
    /// The auction's single issue price, per 100 par: the price every winning bidder paid.
    /// For inflation-indexed securities (e.g. TIPS) this is the real, unadjusted price; it is
    /// not multiplied by the index ratio.
    /// Unset when the auction has no single issue price: multiple-price auctions
    /// (auction_type = MULTIPLE_PRICE), reopenings and bills.
    #[prost(message, optional, tag = "25")]
    pub price_for_single_price_auction: ::core::option::Option<
        super::super::util::DecimalValueProto,
    >,
    /// *
    /// The total amount of the security sold by this auction.
    #[prost(message, optional, tag = "26")]
    pub total_accepted: ::core::option::Option<super::super::util::DecimalValueProto>,
    /// *
    /// The amount of this security that will mature on the security's maturity date
    #[prost(message, optional, tag = "27")]
    pub mature_security_amount: ::core::option::Option<
        super::super::util::DecimalValueProto,
    >,
    /// *
    /// High discount rate of a bill auction, in percent per annum on a
    /// bank-discount basis, as Treasury publishes it (HighDiscountRate):
    /// 4.215 = 4.215%. Not a decimal fraction. Unset for coupon auctions
    /// and any issuance without a discount rate.
    #[prost(message, optional, tag = "28")]
    pub high_discount_rate: ::core::option::Option<
        super::super::util::DecimalValueProto,
    >,
    /// *
    /// The date the auction was held. For a bill, the date its high discount
    /// rate was set. Not the issue date (auction_issue_date) or the
    /// announcement date (auction_announcement_date). Unset when unknown.
    #[prost(message, optional, tag = "29")]
    pub auction_date: ::core::option::Option<super::super::util::LocalDateProto>,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CallScheduleEntryProto {
    /// First date the call can be exercised. For ONE_TIME, the only date.
    #[prost(message, optional, tag = "1")]
    pub start_date: ::core::option::Option<super::super::util::LocalDateProto>,
    /// Clean call price per 100 face: 104.625 = 104.625% of face. On a
    /// MAKE_WHOLE entry, price is the floor of the make-whole price, usually
    /// 100: the call price is max(price, make-whole PV).
    #[prost(message, optional, tag = "2")]
    pub price: ::core::option::Option<super::super::util::DecimalValueProto>,
    #[prost(enumeration = "CallTypeProto", tag = "3")]
    pub r#type: i32,
    /// MAKE_WHOLE only: the spread over the reference Treasury, in basis
    /// points: 50 = T+50 bps. Unset on every other type.
    #[prost(message, optional, tag = "4")]
    pub make_whole_spread_bps: ::core::option::Option<
        super::super::util::DecimalValueProto,
    >,
}
/// A bond's call schedule (LM-550): BondDetailsProto.call_schedule, one entry
/// per call provision. These comments are the spec for every reader that
/// prices a call (yield to call and yield to worst: VS-199, MDI-189). Readers
/// must match them; wrappers only store and return the entries.
///
/// Street convention:
/// - A call is priced as a bullet: the bond redeems at the entry's price on
///    the call date, with no coupons after that date.
/// - ONE_TIME is callable on start_date only. A ONE_TIME entry whose
///    start_date is on or before settlement is ignored.
/// - FROM_DATE and PAR_CALL open a window: callable on any date from
///    start_date up to the next entry's start_date, or up to the bond's
///    maturity_date for the last entry. A window whose end is on or before
///    settlement is ignored.
/// - Call exercisable at settlement (LM-556): a FROM_DATE or PAR_CALL window
///    whose start_date is on or before settlement uses the notice date, at that
///    entry's price. The notice date is settlement + 30 calendar days,
///    unadjusted (never rolled to a business day). The window is ignored if the
///    notice date is not before the window's end. A window opening after
///    settlement uses its start_date, as before. The 30 days is a fixed
///    convention: bond-specific notice periods are not modelled.
/// - MAKE_WHOLE is excluded from worst: readers never use a MAKE_WHOLE entry
///    as a yield-to-worst candidate.
/// - Writers list entries in ascending start_date order. Wrappers do not sort,
///    validate or derive anything from the entries, and nothing derives
///    BondDetailsProto.call_date from call_schedule, or the reverse.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum CallTypeProto {
    /// Unset. proto3 needs a zero value; no reader treats it as a call type.
    UnknownCallType = 0,
    /// Callable on start_date only, at price.
    OneTime = 1,
    /// Callable on any date from start_date until the next entry's start_date
    /// (or maturity_date for the last entry), at price. Step-down schedules are
    /// one FROM_DATE entry per step, e.g. 104.625, then 102.313, then 100.
    FromDate = 2,
    /// A FROM_DATE window whose price is par. By convention price = 100;
    /// wrappers do not enforce it.
    ParCall = 3,
    /// Callable from start_date at the make-whole price: the present value of
    /// the remaining coupons and principal, discounted at the reference
    /// Treasury yield + make_whole_spread_bps. The remaining flows run to the
    /// first PAR_CALL entry's start_date, or to maturity_date if there is no
    /// PAR_CALL entry. Excluded from worst.
    MakeWhole = 4,
}
impl CallTypeProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            CallTypeProto::UnknownCallType => "UNKNOWN_CALL_TYPE",
            CallTypeProto::OneTime => "ONE_TIME",
            CallTypeProto::FromDate => "FROM_DATE",
            CallTypeProto::ParCall => "PAR_CALL",
            CallTypeProto::MakeWhole => "MAKE_WHOLE",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN_CALL_TYPE" => Some(Self::UnknownCallType),
            "ONE_TIME" => Some(Self::OneTime),
            "FROM_DATE" => Some(Self::FromDate),
            "PAR_CALL" => Some(Self::ParCall),
            "MAKE_WHOLE" => Some(Self::MakeWhole),
            _ => None,
        }
    }
}
