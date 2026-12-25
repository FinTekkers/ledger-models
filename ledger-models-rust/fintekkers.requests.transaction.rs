#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CreateTransactionRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(message, optional, tag = "20")]
    pub create_transaction_input: ::core::option::Option<
        super::super::models::transaction::TransactionProto,
    >,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CreateTransactionResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(message, optional, tag = "20")]
    pub create_transaction_request: ::core::option::Option<
        CreateTransactionRequestProto,
    >,
    #[prost(message, optional, tag = "30")]
    pub transaction_response: ::core::option::Option<
        super::super::models::transaction::TransactionProto,
    >,
}
/// The order Transaction search returns results in. Set on
/// QueryTransactionRequestProto.order_by (field 25), whose comment is the
/// spec. See docs/adr/transaction_order_by.md.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, ::prost::Enumeration)]
#[repr(i32)]
pub enum TransactionOrderByProto {
    /// Unset: the server keeps today's order. Clients must not rely on it.
    TransactionOrderByUnset = 0,
    /// By trade date, latest trade date first.
    TradeDateNewestFirst = 1,
    /// By trade date, earliest trade date first.
    TradeDateOldestFirst = 2,
}
impl TransactionOrderByProto {
    /// String value of the enum field names used in the ProtoBuf definition.
    ///
    /// The values are not transformed in any way and thus are considered stable
    /// (if the ProtoBuf definition does not change) and safe for programmatic use.
    pub fn as_str_name(&self) -> &'static str {
        match self {
            TransactionOrderByProto::TransactionOrderByUnset => {
                "TRANSACTION_ORDER_BY_UNSET"
            }
            TransactionOrderByProto::TradeDateNewestFirst => "TRADE_DATE_NEWEST_FIRST",
            TransactionOrderByProto::TradeDateOldestFirst => "TRADE_DATE_OLDEST_FIRST",
        }
    }
    /// Creates an enum from field names used in the ProtoBuf definition.
    pub fn from_str_name(value: &str) -> ::core::option::Option<Self> {
        match value {
            "TRANSACTION_ORDER_BY_UNSET" => Some(Self::TransactionOrderByUnset),
            "TRADE_DATE_NEWEST_FIRST" => Some(Self::TradeDateNewestFirst),
            "TRADE_DATE_OLDEST_FIRST" => Some(Self::TradeDateOldestFirst),
            _ => None,
        }
    }
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QueryTransactionRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The list of UUIds to return
    #[prost(message, repeated, tag = "21")]
    pub uu_ids: ::prost::alloc::vec::Vec<super::super::models::util::UuidProto>,
    /// A list of position filters that will filter securities that match.
    #[prost(message, optional, tag = "22")]
    pub search_transaction_input: ::core::option::Option<
        super::super::models::position::PositionFilterProto,
    >,
    /// The as of date to query the data set
    #[prost(message, optional, tag = "23")]
    pub as_of: ::core::option::Option<super::super::models::util::LocalTimestampProto>,
    /// Paging (see docs/adr/query_paging.md). Max records returned in this
    /// response: the page size the client asks for. Unset or 0 = no client page
    /// cap; the server keeps today's behaviour for this RPC. The server may cap
    /// `limit` and return fewer items; fewer items does not mean last page, only
    /// an empty `next_page_token` does. For streaming Search, `limit` caps the
    /// total items across the whole stream. Clients that set neither `limit` nor
    /// `page_token` get exactly today's results.
    #[prost(int32, tag = "24")]
    pub limit: i32,
    /// Paging (see docs/adr/query_paging.md). Opaque token copied from a
    /// previous response's `next_page_token`. Unset or empty = first page.
    /// Clients must not parse or build tokens; send the other request fields
    /// unchanged across pages. Clients that set neither `limit` nor
    /// `page_token` get exactly today's results.
    #[prost(string, tag = "51")]
    pub page_token: ::prost::alloc::string::String,
    /// Order of the results (see docs/adr/transaction_order_by.md). The sort
    /// key is the transaction's trade date.
    /// TRADE_DATE_NEWEST_FIRST returns the latest trade date first;
    /// TRADE_DATE_OLDEST_FIRST returns the earliest trade date first.
    /// Unset (TRANSACTION_ORDER_BY_UNSET) = the server keeps today's order for
    /// this RPC; clients must not rely on that order.
    /// Rows with the same trade date come back in a fixed order: the same order
    /// on every call and across pages, so paging neither repeats nor skips a
    /// row. The server chooses the tie-break key.
    /// With `limit`: TRADE_DATE_NEWEST_FIRST and `limit` = N returns the latest
    /// N transactions.
    /// Paging: send the same `order_by` on every page, as the `page_token`
    /// comment asks for the other request fields.
    /// ledger-service honours this from LS-335; until then the server ignores
    /// it and returns today's order.
    #[prost(enumeration = "TransactionOrderByProto", tag = "25")]
    pub order_by: i32,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QueryTransactionResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(message, optional, tag = "20")]
    pub create_transaction_request: ::core::option::Option<QueryTransactionRequestProto>,
    #[prost(message, repeated, tag = "30")]
    pub transaction_response: ::prost::alloc::vec::Vec<
        super::super::models::transaction::TransactionProto,
    >,
    /// If no errors or warnings in the response then the request was processed successfully without any
    /// contingencies.
    #[prost(message, optional, tag = "40")]
    pub errors_or_warnings: ::core::option::Option<super::util::errors::SummaryProto>,
    /// Paging (see docs/adr/query_paging.md). Opaque token for the next page;
    /// pass it back as the request's `page_token`. Empty = last page. For
    /// streaming Search, only the final message of the stream carries it.
    /// Old clients that ignore it get exactly today's results.
    #[prost(string, tag = "50")]
    pub next_page_token: ::prost::alloc::string::String,
}
