/// Creates or updates dividends and splits (LM-591), for
/// Security.CreateOrUpdateCorporateActions. See
/// docs/adr/corporate_action_requests.md.
///
/// Uniqueness is by each record's uuid: re-sending a uuid updates that record.
/// The client should set uuid, so a retry does not create a duplicate.
///
/// Missing security_id, ex_date, amount, from_quantity or to_quantity on any
/// record, both lists empty, or an unknown security_id: the response's
/// errors_or_warnings names the record and field, and nothing from the
/// request is stored. The gRPC status mapping is up to the service.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CreateCorporateActionsRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(enumeration = "super::util::RequestOperationTypeProto", tag = "10")]
    pub operation_type: i32,
    #[prost(message, repeated, tag = "20")]
    pub dividends: ::prost::alloc::vec::Vec<
        super::super::models::security::corporate_action::DividendProto,
    >,
    #[prost(message, repeated, tag = "21")]
    pub splits: ::prost::alloc::vec::Vec<
        super::super::models::security::corporate_action::SplitProto,
    >,
    /// Knowledge time of the request: when the sender learned these records.
    /// Precedence: a record's own as_of wins. A record whose as_of is unset
    /// takes this one. Both unset: the server's receive time.
    #[prost(message, optional, tag = "22")]
    pub as_of: ::core::option::Option<super::super::models::util::LocalTimestampProto>,
}
/// The result of Security.CreateOrUpdateCorporateActions (LM-591). See
/// docs/adr/corporate_action_requests.md.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CreateCorporateActionsResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The request, as sent.
    #[prost(message, optional, tag = "20")]
    pub corporate_actions_request: ::core::option::Option<
        CreateCorporateActionsRequestProto,
    >,
    /// The records as stored: uuid and as_of set. Empty when nothing was stored.
    #[prost(message, repeated, tag = "30")]
    pub dividends: ::prost::alloc::vec::Vec<
        super::super::models::security::corporate_action::DividendProto,
    >,
    #[prost(message, repeated, tag = "31")]
    pub splits: ::prost::alloc::vec::Vec<
        super::super::models::security::corporate_action::SplitProto,
    >,
    /// Empty when every record was stored. Otherwise the field-level errors,
    /// each naming the record and field, and nothing was stored.
    #[prost(message, optional, tag = "40")]
    pub errors_or_warnings: ::core::option::Option<super::util::errors::SummaryProto>,
}
/// Use this request to create or update securities. Uniqueness is guaranteed via the UUID.
/// Security identifiers do not guarantee uniqueness. As an example a bond ISIN or stock ticker
/// may be re-used over time. Therefore if you send 2 requests with the same security identifier
/// you will create two securities. In order to avoid duplication you should either re-use the UUID
/// when calling the API, in which case an update will be applied. If you do not know the UUID, you
/// should first do a search operation.
///
/// It is preferred that the client generates the UUID. This will avoid issues in the network leading
/// to duplicate securities.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CreateSecurityRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// A fully formed security object to be created or updated. Validations may be applied
    /// before creating. For example creating an equity security with bond fields may be invalid and
    /// therefore rejected.
    #[prost(message, optional, tag = "20")]
    pub security_input: ::core::option::Option<
        super::super::models::security::SecurityProto,
    >,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct CreateSecurityResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The input that was provided for this request.
    #[prost(message, optional, tag = "20")]
    pub security_request: ::core::option::Option<CreateSecurityRequestProto>,
    /// The security (or securities) that were created in response to this request
    #[prost(message, optional, tag = "30")]
    pub security_response: ::core::option::Option<
        super::super::models::security::SecurityProto,
    >,
    /// If no errors or warnings in the response then the request was processed successfully without any
    /// contingencies.
    #[prost(message, optional, tag = "40")]
    pub errors_or_warnings: ::core::option::Option<super::util::errors::SummaryProto>,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct GetFieldValuesRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(enumeration = "super::super::models::position::FieldProto", tag = "10")]
    pub field: i32,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct GetFieldValuesResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(message, repeated, tag = "10")]
    pub values: ::prost::alloc::vec::Vec<::prost_types::Any>,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct GetFieldsResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    #[prost(
        enumeration = "super::super::models::position::FieldProto",
        repeated,
        tag = "10"
    )]
    pub fields: ::prost::alloc::vec::Vec<i32>,
}
/// Finds dividends and splits (LM-591), for Security.SearchCorporateActions:
/// unary, paged. See docs/adr/corporate_action_requests.md.
///
/// ex_date_from after ex_date_to, or a bad or expired page_token, is an
/// invalid argument. An unknown security_id is not an error: it matches
/// nothing. The gRPC status mapping is up to the service.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QueryCorporateActionsRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The securities to search. Empty = all securities.
    #[prost(message, repeated, tag = "20")]
    pub security_ids: ::prost::alloc::vec::Vec<super::super::models::util::UuidProto>,
    /// Inclusive lower bound on ex_date. Unset = no lower bound.
    #[prost(message, optional, tag = "21")]
    pub ex_date_from: ::core::option::Option<super::super::models::util::LocalDateProto>,
    /// Inclusive upper bound on ex_date. Unset = no upper bound.
    #[prost(message, optional, tag = "22")]
    pub ex_date_to: ::core::option::Option<super::super::models::util::LocalDateProto>,
    /// Knowledge time: return the records as known at this instant, before any
    /// later correction. Unset = latest.
    #[prost(message, optional, tag = "23")]
    pub as_of: ::core::option::Option<super::super::models::util::LocalTimestampProto>,
    /// Paging (see docs/adr/query_paging.md). Max records returned in this
    /// response, dividends and splits together. Unset or 0 = no client page
    /// cap. The server may cap `limit` and return fewer items; fewer items does
    /// not mean last page, only an empty `next_page_token` does.
    #[prost(int32, tag = "50")]
    pub limit: i32,
    /// Paging (see docs/adr/query_paging.md). Opaque token copied from a
    /// previous response's `next_page_token`. Unset or empty = first page.
    /// Clients must not parse or build tokens; send the other request fields
    /// unchanged across pages.
    #[prost(string, tag = "51")]
    pub page_token: ::prost::alloc::string::String,
}
/// One page of Security.SearchCorporateActions (LM-591). See
/// docs/adr/corporate_action_requests.md.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QueryCorporateActionsResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The request, as sent.
    #[prost(message, optional, tag = "20")]
    pub query_request: ::core::option::Option<QueryCorporateActionsRequestProto>,
    /// The matching records, each as known at the request's as_of. Empty lists
    /// mean nothing matched.
    #[prost(message, repeated, tag = "30")]
    pub dividends: ::prost::alloc::vec::Vec<
        super::super::models::security::corporate_action::DividendProto,
    >,
    #[prost(message, repeated, tag = "31")]
    pub splits: ::prost::alloc::vec::Vec<
        super::super::models::security::corporate_action::SplitProto,
    >,
    /// Paging (see docs/adr/query_paging.md). Opaque token for the next page;
    /// pass it back as the request's `page_token`. Empty = last page.
    #[prost(string, tag = "50")]
    pub next_page_token: ::prost::alloc::string::String,
}
/// A request to allow clients to find existing securities.
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QuerySecurityRequestProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The list of UUIds to return
    #[prost(message, repeated, tag = "21")]
    pub uu_ids: ::prost::alloc::vec::Vec<super::super::models::util::UuidProto>,
    /// A list of position filters that will filter securities that match.
    #[prost(message, optional, tag = "22")]
    pub search_security_input: ::core::option::Option<
        super::super::models::position::PositionFilterProto,
    >,
    #[prost(message, optional, tag = "23")]
    pub as_of: ::core::option::Option<super::super::models::util::LocalTimestampProto>,
    /// Case-insensitive substring match on security name (issuer) or identifier (e.g. ticker).
    /// Empty string means no filter (return all).
    #[prost(string, tag = "24")]
    pub name_filter: ::prost::alloc::string::String,
    /// When true, the server populates IndexDetailsProto.constituents on
    /// returned index securities (productType=*_INDEX) by running its
    /// registered resolver against the request asOf. Default false:
    /// index securities are returned without constituents (back-compat).
    /// Added per second-brain#268.
    #[prost(bool, tag = "25")]
    pub lookthrough: bool,
    /// Paging (see docs/adr/query_paging.md). Max records returned in this
    /// response: the page size the client asks for. Unset or 0 = no client page
    /// cap; the server keeps today's behaviour for this RPC. The server may cap
    /// `limit` and return fewer items; fewer items does not mean last page, only
    /// an empty `next_page_token` does. For streaming Search, `limit` caps the
    /// total items across the whole stream. Clients that set neither `limit` nor
    /// `page_token` get exactly today's results.
    #[prost(int32, tag = "50")]
    pub limit: i32,
    /// Paging (see docs/adr/query_paging.md). Opaque token copied from a
    /// previous response's `next_page_token`. Unset or empty = first page.
    /// Clients must not parse or build tokens; send the other request fields
    /// unchanged across pages. Clients that set neither `limit` nor
    /// `page_token` get exactly today's results.
    #[prost(string, tag = "51")]
    pub page_token: ::prost::alloc::string::String,
}
#[allow(clippy::derive_partial_eq_without_eq)]
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct QuerySecurityResponseProto {
    #[prost(enumeration = "super::super::models::util::ObjectTypeProto", tag = "1")]
    pub object_type: i32,
    #[prost(message, optional, tag = "2")]
    pub version: ::core::option::Option<super::super::models::util::VersionProto>,
    /// The input that was provided for this request.
    #[prost(message, optional, tag = "20")]
    pub query_security_input: ::core::option::Option<QuerySecurityRequestProto>,
    /// The security (or securities) that was matched by this request.
    #[prost(message, repeated, tag = "30")]
    pub security_response: ::prost::alloc::vec::Vec<
        super::super::models::security::SecurityProto,
    >,
    /// Any errors or warnings related to this request
    #[prost(message, repeated, tag = "40")]
    pub errors_or_warnings: ::prost::alloc::vec::Vec<super::util::errors::SummaryProto>,
    /// Paging (see docs/adr/query_paging.md). Opaque token for the next page;
    /// pass it back as the request's `page_token`. Empty = last page. For
    /// streaming Search, only the final message of the stream carries it.
    /// Old clients that ignore it get exactly today's results.
    #[prost(string, tag = "50")]
    pub next_page_token: ::prost::alloc::string::String,
}
