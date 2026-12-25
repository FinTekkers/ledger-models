/// Whether a trade opens or closes a position (LM-688). It is
/// TransactionProto.position_effect = 32.
///
/// POSITION_EFFECT_UNSPECIFIED is what every transaction written before LM-688
/// decodes to, and it keeps today's meaning: whether the trade opens or closes
/// follows the lots it meets. The zero value is not named UNSPECIFIED because
/// settlement_status.proto already uses that name in this package.
///
/// Quantity stays positive whatever the value; the transaction type gives the
/// direction. OPEN is the only way to go short, and only an option can be
/// short: OPEN on a non-option security is a field-level violation on
/// position_effect (TransactionRules.validate). CLOSE is allowed on any
/// security. See docs/adr/option_events_and_position_effect.md.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum PositionEffectProto {
    /// today's meaning: open or close follows the lots
    PositionEffectUnspecified = 0,
    /// opens or adds to a lot; the only way to go short, options only
    Open = 1,
    /// closes an existing lot
    Close = 2,
}
impl PositionEffectProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            PositionEffectProto::PositionEffectUnspecified => {
                "POSITION_EFFECT_UNSPECIFIED"
            }
            PositionEffectProto::Open => "OPEN",
            PositionEffectProto::Close => "CLOSE",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "POSITION_EFFECT_UNSPECIFIED" => Some(Self::PositionEffectUnspecified),
            "OPEN" => Some(Self::Open),
            "CLOSE" => Some(Self::Close),
            _ => None,
        }
    }
}
/// Whether a transaction's cash has moved (LM-644). It is
/// TransactionProto.settlement_status = 17.
///
/// UNSPECIFIED is what every transaction written before LM-644 decodes to. It
/// reads and counts exactly as rows do today: nothing treats it as pending or
/// as settled.
///
/// Lifecycle. The allowed moves are pending -> settled -> cancelled.
/// PENDING may move to SETTLED; PENDING or SETTLED may be cancelled.
/// Cancelled is TransactionProto.is_cancelled = true, not a value of this enum.
/// Nothing moves back to PENDING, and nothing leaves cancelled.
///
/// settlement_date follows the status: while PENDING it holds the estimated
/// payout date, and once SETTLED it holds the actual payout date.
///
/// PositionStatusProto is not reused: it says how certain a transaction is
/// (HYPOTHETICAL, INTENDED, EXECUTED), not whether its cash has settled.
///
/// See docs/adr/cash_settlement_lifecycle.md.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum SettlementStatusProto {
    Unspecified = 0,
    /// The cash has not moved yet. settlement_date is the estimate.
    Pending = 1,
    /// The cash has moved. settlement_date is the actual payout date.
    Settled = 2,
}
impl SettlementStatusProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            SettlementStatusProto::Unspecified => "UNSPECIFIED",
            SettlementStatusProto::Pending => "PENDING",
            SettlementStatusProto::Settled => "SETTLED",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNSPECIFIED" => Some(Self::Unspecified),
            "PENDING" => Some(Self::Pending),
            "SETTLED" => Some(Self::Settled),
            _ => None,
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum TransactionTypeProto {
    Unknown = 0,
    Buy = 1,
    Sell = 2,
    /// A cash receipt: cash comes in. Direction +1.
    Deposit = 3,
    /// A cash payout: cash goes out. Direction -1.
    Withdrawal = 4,
    Maturation = 5,
    MaturationOffset = 6,
    /// Partial / scheduled principal repayment from issuer to holder.
    /// Covers: MBS pass-through paydowns, amortizing bond sinking-fund
    /// payments, PE return of capital, perpetual bond partial calls.
    ///
    /// Distinct from SELL (no counterparty trade, no P&L event, no
    /// tax-lot realization) and from MATURATION (partial, not terminal,
    /// security continues to exist with reduced face).
    ///
    /// PRINCIPAL_PAYDOWN is the security leg: face falls by quantity.
    /// PRINCIPAL_PAYDOWN_OFFSET is the cash inflow child of a
    /// PRINCIPAL_PAYDOWN: exactly one, on a cash security, quantity equal
    /// to the paydown's (the face returned at par). Unlike
    /// MATURATION_OFFSET it is not a second security leg and has no cash
    /// child of its own. TransactionRules.validate checks this shape.
    ///
    /// See docs/adr/principal_paydown_pattern.md.
    PrincipalPaydown = 7,
    PrincipalPaydownOffset = 8,
    /// A fee paid: a cash payout, so its direction is -1. Booked on the cash
    /// security, like DEPOSIT and WITHDRAWAL, so it has no cash child.
    /// See docs/adr/cash_settlement_lifecycle.md.
    Fee = 9,
    /// Option events (LM-688). The parent is on the option security and closes
    /// the option itself; there is no option child. Every quantity is positive
    /// and the type gives the direction. The ledger stores and cancels one level
    /// of children only, so the legs sit directly on the parent.
    /// TransactionRules.validate checks the children's shape.
    /// See docs/adr/option_events_and_position_effect.md.
    ///
    /// A long option is exercised. Direction -1: it removes a long option.
    /// Exactly two children: one underlier (non-cash) leg and one cash leg, in
    /// either order.
    OptionExercise = 10,
    /// A short option is assigned. Direction +1: it removes a short option.
    /// Children as OPTION_EXERCISE.
    OptionAssignment = 11,
    /// An option expires. No children. Direction -1 is for a long lot; for a
    /// short lot the ledger takes the side from the lots it closes (LS-331), so
    /// the signed quantity from the direction alone is wrong for a short lot.
    /// Quantity is positive. Only for an in-the-money option left unexercised,
    /// or one with no underlier close.
    OptionExpiry = 12,
}
impl TransactionTypeProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            TransactionTypeProto::Unknown => "UNKNOWN",
            TransactionTypeProto::Buy => "BUY",
            TransactionTypeProto::Sell => "SELL",
            TransactionTypeProto::Deposit => "DEPOSIT",
            TransactionTypeProto::Withdrawal => "WITHDRAWAL",
            TransactionTypeProto::Maturation => "MATURATION",
            TransactionTypeProto::MaturationOffset => "MATURATION_OFFSET",
            TransactionTypeProto::PrincipalPaydown => "PRINCIPAL_PAYDOWN",
            TransactionTypeProto::PrincipalPaydownOffset => "PRINCIPAL_PAYDOWN_OFFSET",
            TransactionTypeProto::Fee => "FEE",
            TransactionTypeProto::OptionExercise => "OPTION_EXERCISE",
            TransactionTypeProto::OptionAssignment => "OPTION_ASSIGNMENT",
            TransactionTypeProto::OptionExpiry => "OPTION_EXPIRY",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "UNKNOWN" => Some(Self::Unknown),
            "BUY" => Some(Self::Buy),
            "SELL" => Some(Self::Sell),
            "DEPOSIT" => Some(Self::Deposit),
            "WITHDRAWAL" => Some(Self::Withdrawal),
            "MATURATION" => Some(Self::Maturation),
            "MATURATION_OFFSET" => Some(Self::MaturationOffset),
            "PRINCIPAL_PAYDOWN" => Some(Self::PrincipalPaydown),
            "PRINCIPAL_PAYDOWN_OFFSET" => Some(Self::PrincipalPaydownOffset),
            "FEE" => Some(Self::Fee),
            "OPTION_EXERCISE" => Some(Self::OptionExercise),
            "OPTION_ASSIGNMENT" => Some(Self::OptionAssignment),
            "OPTION_EXPIRY" => Some(Self::OptionExpiry),
            _ => None,
        }
    }
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct TransactionProto {
    #[prost(enumeration = "super::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::util::VersionProto>,
    /// Primary Key
    #[prost(message, optional, tag = "5")]
    pub uuid: ::core::option::Option<super::util::UuidProto>,
    #[prost(message, optional, tag = "6")]
    pub as_of: ::core::option::Option<super::util::LocalTimestampProto>,
    /// When true, only uuid is populated — resolve full entity via TransactionService.GetByIds.
    /// See docs/adr/is_link_pattern.md.
    #[prost(bool, tag = "7")]
    pub is_link: bool,
    #[prost(message, optional, tag = "8")]
    pub valid_from: ::core::option::Option<super::util::LocalTimestampProto>,
    #[prost(message, optional, tag = "9")]
    pub valid_to: ::core::option::Option<super::util::LocalTimestampProto>,
    /// Transaction details
    #[prost(message, optional, tag = "10")]
    pub portfolio: ::core::option::Option<super::portfolio::PortfolioProto>,
    #[prost(message, optional, tag = "11")]
    pub security: ::core::option::Option<super::security::SecurityProto>,
    #[prost(enumeration = "TransactionTypeProto", tag = "12")]
    pub transaction_type: i32,
    #[prost(message, optional, tag = "13")]
    pub quantity: ::core::option::Option<super::util::DecimalValueProto>,
    #[prost(message, optional, tag = "14")]
    pub price: ::core::option::Option<super::price::PriceProto>,
    /// NOTE: We're using timestamps for dates. The time portion will be ignored when parsing
    #[prost(message, optional, tag = "15")]
    pub trade_date: ::core::option::Option<super::util::LocalDateProto>,
    /// While settlement_status is PENDING, settlement_date holds the estimated
    /// payout date. Once SETTLED, it holds the actual payout date. Reading the
    /// original estimate after settlement needs an as_of query.
    /// See docs/adr/cash_settlement_lifecycle.md.
    #[prost(message, optional, tag = "16")]
    pub settlement_date: ::core::option::Option<super::util::LocalDateProto>,
    /// LM-644: PENDING until the cash moves, then SETTLED. Unset (UNSPECIFIED)
    /// reads and counts exactly as rows did before LM-644.
    #[prost(enumeration = "SettlementStatusProto", tag = "17")]
    pub settlement_status: i32,
    /// Lineage
    ///   TransactionProto cashTransaction = 20;
    ///   TransactionProto parentTransaction = 21;
    #[prost(message, repeated, tag = "20")]
    pub child_transactions: ::prost::alloc::vec::Vec<TransactionProto>,
    /// Business metadata
    #[prost(enumeration = "super::position::PositionStatusProto", tag = "25")]
    pub position_status: i32,
    #[prost(string, tag = "26")]
    pub trade_name: ::prost::alloc::string::String,
    #[prost(message, optional, tag = "27")]
    pub strategy_allocation: ::core::option::Option<
        super::strategy::StrategyAllocationProto,
    >,
    /// System-based fields
    #[prost(bool, tag = "30")]
    pub is_cancelled: bool,
    /// LM-676: the DividendProto (its uuid) this transaction credits. Set means
    /// this DEPOSIT is the cash credit for that dividend; unset means it is not
    /// a dividend credit. Owed versus paid is settlement_status: PENDING until
    /// the cash moves on pay_date, then SETTLED. No new state. Optional: rows
    /// from before LM-676 read as unset. See docs/adr/dividend.md.
    #[prost(message, optional, tag = "31")]
    pub dividend_id: ::core::option::Option<super::util::UuidProto>,
    /// LM-688: whether this trade opens or closes a position. Unset
    /// (POSITION_EFFECT_UNSPECIFIED) keeps today's behaviour: open or close
    /// follows the lots. OPEN is allowed only on an option security, at every
    /// level of childTransactions; it is how an option is written (sold short).
    /// CLOSE is allowed on any security. Quantity stays positive. Rows from
    /// before LM-688 read as unset. Tag 33 is left for LM-690.
    /// See docs/adr/option_events_and_position_effect.md.
    #[prost(enumeration = "PositionEffectProto", tag = "32")]
    pub position_effect: i32,
    /// LM-690: the IRS Pub 550 option premium carried into the underlier (stock)
    /// leg of an OPTION_EXERCISE or OPTION_ASSIGNMENT, in the price's currency,
    /// for the contracts this event closes. Signed: the leg's cost (BUY) or
    /// proceeds (SELL) is price x quantity + premium_basis_adjustment. A call
    /// gives +premium and a put -premium, so for one contract at multiplier 100:
    /// long call bought at 2.00 → +200 to cost; long put bought at 2.00 → -200
    /// from proceeds; call written at 1.42 → +142 to proceeds; put written at
    /// 3.00 → -300 from cost. The cash leg stays strike x shares, the option
    /// leg's own gain is zero, and fees stay a separate FEE. Required on that leg
    /// (zero allowed) and refused on every other transaction
    /// (TransactionRules.validate). Rows from before LM-690 read as unset.
    /// See docs/adr/option_events_and_position_effect.md.
    #[prost(message, optional, tag = "33")]
    pub premium_basis_adjustment: ::core::option::Option<super::util::DecimalValueProto>,
}
