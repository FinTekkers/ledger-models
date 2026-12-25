/// Generated client implementations.
pub mod security_client {
    #![allow(unused_variables, dead_code, missing_docs, clippy::let_unit_value)]
    use tonic::codegen::*;
    use tonic::codegen::http::Uri;
    #[derive(Debug, Clone)]
    pub struct SecurityClient<T> {
        inner: tonic::client::Grpc<T>,
    }
    impl SecurityClient<tonic::transport::Channel> {
        /// Attempt to create a new client by connecting to a given endpoint.
        pub async fn connect<D>(dst: D) -> Result<Self, tonic::transport::Error>
        where
            D: TryInto<tonic::transport::Endpoint>,
            D::Error: Into<StdError>,
        {
            let conn = tonic::transport::Endpoint::new(dst)?.connect().await?;
            Ok(Self::new(conn))
        }
    }
    impl<T> SecurityClient<T>
    where
        T: tonic::client::GrpcService<tonic::body::BoxBody>,
        T::Error: Into<StdError>,
        T::ResponseBody: Body<Data = Bytes> + Send + 'static,
        <T::ResponseBody as Body>::Error: Into<StdError> + Send,
    {
        pub fn new(inner: T) -> Self {
            let inner = tonic::client::Grpc::new(inner);
            Self { inner }
        }
        pub fn with_origin(inner: T, origin: Uri) -> Self {
            let inner = tonic::client::Grpc::with_origin(inner, origin);
            Self { inner }
        }
        pub fn with_interceptor<F>(
            inner: T,
            interceptor: F,
        ) -> SecurityClient<InterceptedService<T, F>>
        where
            F: tonic::service::Interceptor,
            T::ResponseBody: Default,
            T: tonic::codegen::Service<
                http::Request<tonic::body::BoxBody>,
                Response = http::Response<
                    <T as tonic::client::GrpcService<tonic::body::BoxBody>>::ResponseBody,
                >,
            >,
            <T as tonic::codegen::Service<
                http::Request<tonic::body::BoxBody>,
            >>::Error: Into<StdError> + Send + Sync,
        {
            SecurityClient::new(InterceptedService::new(inner, interceptor))
        }
        /// Compress requests with the given encoding.
        ///
        /// This requires the server to support it otherwise it might respond with an
        /// error.
        #[must_use]
        pub fn send_compressed(mut self, encoding: CompressionEncoding) -> Self {
            self.inner = self.inner.send_compressed(encoding);
            self
        }
        /// Enable decompressing responses.
        #[must_use]
        pub fn accept_compressed(mut self, encoding: CompressionEncoding) -> Self {
            self.inner = self.inner.accept_compressed(encoding);
            self
        }
        /// Limits the maximum size of a decoded message.
        ///
        /// Default: `4MB`
        #[must_use]
        pub fn max_decoding_message_size(mut self, limit: usize) -> Self {
            self.inner = self.inner.max_decoding_message_size(limit);
            self
        }
        /// Limits the maximum size of an encoded message.
        ///
        /// Default: `usize::MAX`
        #[must_use]
        pub fn max_encoding_message_size(mut self, limit: usize) -> Self {
            self.inner = self.inner.max_encoding_message_size(limit);
            self
        }
        pub async fn create_or_update(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::CreateSecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::CreateSecurityResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/CreateOrUpdate",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "CreateOrUpdate",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn get_by_ids(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::QuerySecurityResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/GetByIds",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "GetByIds",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn search(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                tonic::codec::Streaming<
                    super::super::super::requests::security::QuerySecurityResponseProto,
                >,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/Search",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "Search",
                    ),
                );
            self.inner.server_streaming(req, path, codec).await
        }
        pub async fn list_ids(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::QuerySecurityResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/ListIds",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "ListIds",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn delete(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::util::DeleteRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<super::super::super::requests::util::DeleteResponseProto>,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/Delete",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "Delete",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn validate_create_or_update(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::CreateSecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<super::super::super::requests::util::errors::SummaryProto>,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/ValidateCreateOrUpdate",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "ValidateCreateOrUpdate",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn validate_query_request(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<super::super::super::requests::util::errors::SummaryProto>,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/ValidateQueryRequest",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "ValidateQueryRequest",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn get_fields(
            &mut self,
            request: impl tonic::IntoRequest<()>,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::GetFieldsResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/GetFields",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "GetFields",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        pub async fn get_field_values(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::GetFieldValuesRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::GetFieldValuesResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/GetFieldValues",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "GetFieldValues",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        /// LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
        /// Creates or updates DividendProto and SplitProto records, keyed by uuid.
        /// A record's own as_of wins over the request's; see
        /// CreateCorporateActionsRequestProto.as_of.
        pub async fn create_or_update_corporate_actions(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::CreateCorporateActionsRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::CreateCorporateActionsResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/CreateOrUpdateCorporateActions",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "CreateOrUpdateCorporateActions",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        /// Unary and paged (docs/adr/query_paging.md): one page per call, the next
        /// through next_page_token. Records are as stored: amounts are never
        /// split-adjusted and prices are not returned. ABSOLUTE prices are the
        /// traded close and raw rows are MARKET/CLOSE; adjusted series come only
        /// from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
        pub async fn search_corporate_actions(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::QueryCorporateActionsRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::QueryCorporateActionsResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/SearchCorporateActions",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "SearchCorporateActions",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        /// LM-592: price series. See docs/adr/price_series.md. Unary, not a
        /// stream. The closes, dividends and splits are gathered and passed to
        /// Valuation.RunPriceSeries, which computes the series; this RPC does no
        /// maths of its own.
        pub async fn get_price_series(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::price::PriceSeriesRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::price::PriceSeriesResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/GetPriceSeries",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "GetPriceSeries",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
        /// LM-704: value one security at a date-time, whether or not anyone holds
        /// it. See docs/adr/security_valuation_request.md. Unary. The stored
        /// prices and market data are gathered and passed to
        /// Valuation.RunValuation; this RPC does no maths of its own. The
        /// response returns the stored prices used.
        pub async fn get_valuation(
            &mut self,
            request: impl tonic::IntoRequest<
                super::super::super::requests::security::SecurityValuationRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::SecurityValuationResponseProto,
            >,
            tonic::Status,
        > {
            self.inner
                .ready()
                .await
                .map_err(|e| {
                    tonic::Status::new(
                        tonic::Code::Unknown,
                        format!("Service was not ready: {}", e.into()),
                    )
                })?;
            let codec = tonic::codec::ProstCodec::default();
            let path = http::uri::PathAndQuery::from_static(
                "/fintekkers.services.security_service.Security/GetValuation",
            );
            let mut req = request.into_request();
            req.extensions_mut()
                .insert(
                    GrpcMethod::new(
                        "fintekkers.services.security_service.Security",
                        "GetValuation",
                    ),
                );
            self.inner.unary(req, path, codec).await
        }
    }
}
/// Generated server implementations.
pub mod security_server {
    #![allow(unused_variables, dead_code, missing_docs, clippy::let_unit_value)]
    use tonic::codegen::*;
    /// Generated trait containing gRPC methods that should be implemented for use with SecurityServer.
    #[async_trait]
    pub trait Security: Send + Sync + 'static {
        async fn create_or_update(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::CreateSecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::CreateSecurityResponseProto,
            >,
            tonic::Status,
        >;
        async fn get_by_ids(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::QuerySecurityResponseProto,
            >,
            tonic::Status,
        >;
        /// Server streaming response type for the Search method.
        type SearchStream: futures_core::Stream<
                Item = std::result::Result<
                    super::super::super::requests::security::QuerySecurityResponseProto,
                    tonic::Status,
                >,
            >
            + Send
            + 'static;
        async fn search(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<tonic::Response<Self::SearchStream>, tonic::Status>;
        async fn list_ids(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::QuerySecurityResponseProto,
            >,
            tonic::Status,
        >;
        async fn delete(
            &self,
            request: tonic::Request<
                super::super::super::requests::util::DeleteRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<super::super::super::requests::util::DeleteResponseProto>,
            tonic::Status,
        >;
        async fn validate_create_or_update(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::CreateSecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<super::super::super::requests::util::errors::SummaryProto>,
            tonic::Status,
        >;
        async fn validate_query_request(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::QuerySecurityRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<super::super::super::requests::util::errors::SummaryProto>,
            tonic::Status,
        >;
        async fn get_fields(
            &self,
            request: tonic::Request<()>,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::GetFieldsResponseProto,
            >,
            tonic::Status,
        >;
        async fn get_field_values(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::GetFieldValuesRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::GetFieldValuesResponseProto,
            >,
            tonic::Status,
        >;
        /// LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
        /// Creates or updates DividendProto and SplitProto records, keyed by uuid.
        /// A record's own as_of wins over the request's; see
        /// CreateCorporateActionsRequestProto.as_of.
        async fn create_or_update_corporate_actions(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::CreateCorporateActionsRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::CreateCorporateActionsResponseProto,
            >,
            tonic::Status,
        >;
        /// Unary and paged (docs/adr/query_paging.md): one page per call, the next
        /// through next_page_token. Records are as stored: amounts are never
        /// split-adjusted and prices are not returned. ABSOLUTE prices are the
        /// traded close and raw rows are MARKET/CLOSE; adjusted series come only
        /// from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
        async fn search_corporate_actions(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::QueryCorporateActionsRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::QueryCorporateActionsResponseProto,
            >,
            tonic::Status,
        >;
        /// LM-592: price series. See docs/adr/price_series.md. Unary, not a
        /// stream. The closes, dividends and splits are gathered and passed to
        /// Valuation.RunPriceSeries, which computes the series; this RPC does no
        /// maths of its own.
        async fn get_price_series(
            &self,
            request: tonic::Request<
                super::super::super::requests::price::PriceSeriesRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::price::PriceSeriesResponseProto,
            >,
            tonic::Status,
        >;
        /// LM-704: value one security at a date-time, whether or not anyone holds
        /// it. See docs/adr/security_valuation_request.md. Unary. The stored
        /// prices and market data are gathered and passed to
        /// Valuation.RunValuation; this RPC does no maths of its own. The
        /// response returns the stored prices used.
        async fn get_valuation(
            &self,
            request: tonic::Request<
                super::super::super::requests::security::SecurityValuationRequestProto,
            >,
        ) -> std::result::Result<
            tonic::Response<
                super::super::super::requests::security::SecurityValuationResponseProto,
            >,
            tonic::Status,
        >;
    }
    #[derive(Debug)]
    pub struct SecurityServer<T: Security> {
        inner: _Inner<T>,
        accept_compression_encodings: EnabledCompressionEncodings,
        send_compression_encodings: EnabledCompressionEncodings,
        max_decoding_message_size: Option<usize>,
        max_encoding_message_size: Option<usize>,
    }
    struct _Inner<T>(Arc<T>);
    impl<T: Security> SecurityServer<T> {
        pub fn new(inner: T) -> Self {
            Self::from_arc(Arc::new(inner))
        }
        pub fn from_arc(inner: Arc<T>) -> Self {
            let inner = _Inner(inner);
            Self {
                inner,
                accept_compression_encodings: Default::default(),
                send_compression_encodings: Default::default(),
                max_decoding_message_size: None,
                max_encoding_message_size: None,
            }
        }
        pub fn with_interceptor<F>(
            inner: T,
            interceptor: F,
        ) -> InterceptedService<Self, F>
        where
            F: tonic::service::Interceptor,
        {
            InterceptedService::new(Self::new(inner), interceptor)
        }
        /// Enable decompressing requests with the given encoding.
        #[must_use]
        pub fn accept_compressed(mut self, encoding: CompressionEncoding) -> Self {
            self.accept_compression_encodings.enable(encoding);
            self
        }
        /// Compress responses with the given encoding, if the client supports it.
        #[must_use]
        pub fn send_compressed(mut self, encoding: CompressionEncoding) -> Self {
            self.send_compression_encodings.enable(encoding);
            self
        }
        /// Limits the maximum size of a decoded message.
        ///
        /// Default: `4MB`
        #[must_use]
        pub fn max_decoding_message_size(mut self, limit: usize) -> Self {
            self.max_decoding_message_size = Some(limit);
            self
        }
        /// Limits the maximum size of an encoded message.
        ///
        /// Default: `usize::MAX`
        #[must_use]
        pub fn max_encoding_message_size(mut self, limit: usize) -> Self {
            self.max_encoding_message_size = Some(limit);
            self
        }
    }
    impl<T, B> tonic::codegen::Service<http::Request<B>> for SecurityServer<T>
    where
        T: Security,
        B: Body + Send + 'static,
        B::Error: Into<StdError> + Send + 'static,
    {
        type Response = http::Response<tonic::body::BoxBody>;
        type Error = std::convert::Infallible;
        type Future = BoxFuture<Self::Response, Self::Error>;
        fn poll_ready(
            &mut self,
            _cx: &mut Context<'_>,
        ) -> Poll<std::result::Result<(), Self::Error>> {
            Poll::Ready(Ok(()))
        }
        fn call(&mut self, req: http::Request<B>) -> Self::Future {
            let inner = self.inner.clone();
            match req.uri().path() {
                "/fintekkers.services.security_service.Security/CreateOrUpdate" => {
                    #[allow(non_camel_case_types)]
                    struct CreateOrUpdateSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::CreateSecurityRequestProto,
                    > for CreateOrUpdateSvc<T> {
                        type Response = super::super::super::requests::security::CreateSecurityResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::CreateSecurityRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).create_or_update(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = CreateOrUpdateSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/GetByIds" => {
                    #[allow(non_camel_case_types)]
                    struct GetByIdsSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::QuerySecurityRequestProto,
                    > for GetByIdsSvc<T> {
                        type Response = super::super::super::requests::security::QuerySecurityResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::QuerySecurityRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move { (*inner).get_by_ids(request).await };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = GetByIdsSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/Search" => {
                    #[allow(non_camel_case_types)]
                    struct SearchSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::ServerStreamingService<
                        super::super::super::requests::security::QuerySecurityRequestProto,
                    > for SearchSvc<T> {
                        type Response = super::super::super::requests::security::QuerySecurityResponseProto;
                        type ResponseStream = T::SearchStream;
                        type Future = BoxFuture<
                            tonic::Response<Self::ResponseStream>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::QuerySecurityRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move { (*inner).search(request).await };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = SearchSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.server_streaming(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/ListIds" => {
                    #[allow(non_camel_case_types)]
                    struct ListIdsSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::QuerySecurityRequestProto,
                    > for ListIdsSvc<T> {
                        type Response = super::super::super::requests::security::QuerySecurityResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::QuerySecurityRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move { (*inner).list_ids(request).await };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = ListIdsSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/Delete" => {
                    #[allow(non_camel_case_types)]
                    struct DeleteSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::util::DeleteRequestProto,
                    > for DeleteSvc<T> {
                        type Response = super::super::super::requests::util::DeleteResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::util::DeleteRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move { (*inner).delete(request).await };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = DeleteSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/ValidateCreateOrUpdate" => {
                    #[allow(non_camel_case_types)]
                    struct ValidateCreateOrUpdateSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::CreateSecurityRequestProto,
                    > for ValidateCreateOrUpdateSvc<T> {
                        type Response = super::super::super::requests::util::errors::SummaryProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::CreateSecurityRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).validate_create_or_update(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = ValidateCreateOrUpdateSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/ValidateQueryRequest" => {
                    #[allow(non_camel_case_types)]
                    struct ValidateQueryRequestSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::QuerySecurityRequestProto,
                    > for ValidateQueryRequestSvc<T> {
                        type Response = super::super::super::requests::util::errors::SummaryProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::QuerySecurityRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).validate_query_request(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = ValidateQueryRequestSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/GetFields" => {
                    #[allow(non_camel_case_types)]
                    struct GetFieldsSvc<T: Security>(pub Arc<T>);
                    impl<T: Security> tonic::server::UnaryService<()>
                    for GetFieldsSvc<T> {
                        type Response = super::super::super::requests::security::GetFieldsResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(&mut self, request: tonic::Request<()>) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move { (*inner).get_fields(request).await };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = GetFieldsSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/GetFieldValues" => {
                    #[allow(non_camel_case_types)]
                    struct GetFieldValuesSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::GetFieldValuesRequestProto,
                    > for GetFieldValuesSvc<T> {
                        type Response = super::super::super::requests::security::GetFieldValuesResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::GetFieldValuesRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).get_field_values(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = GetFieldValuesSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/CreateOrUpdateCorporateActions" => {
                    #[allow(non_camel_case_types)]
                    struct CreateOrUpdateCorporateActionsSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::CreateCorporateActionsRequestProto,
                    > for CreateOrUpdateCorporateActionsSvc<T> {
                        type Response = super::super::super::requests::security::CreateCorporateActionsResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::CreateCorporateActionsRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).create_or_update_corporate_actions(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = CreateOrUpdateCorporateActionsSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/SearchCorporateActions" => {
                    #[allow(non_camel_case_types)]
                    struct SearchCorporateActionsSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::QueryCorporateActionsRequestProto,
                    > for SearchCorporateActionsSvc<T> {
                        type Response = super::super::super::requests::security::QueryCorporateActionsResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::QueryCorporateActionsRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).search_corporate_actions(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = SearchCorporateActionsSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/GetPriceSeries" => {
                    #[allow(non_camel_case_types)]
                    struct GetPriceSeriesSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::price::PriceSeriesRequestProto,
                    > for GetPriceSeriesSvc<T> {
                        type Response = super::super::super::requests::price::PriceSeriesResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::price::PriceSeriesRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).get_price_series(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = GetPriceSeriesSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                "/fintekkers.services.security_service.Security/GetValuation" => {
                    #[allow(non_camel_case_types)]
                    struct GetValuationSvc<T: Security>(pub Arc<T>);
                    impl<
                        T: Security,
                    > tonic::server::UnaryService<
                        super::super::super::requests::security::SecurityValuationRequestProto,
                    > for GetValuationSvc<T> {
                        type Response = super::super::super::requests::security::SecurityValuationResponseProto;
                        type Future = BoxFuture<
                            tonic::Response<Self::Response>,
                            tonic::Status,
                        >;
                        fn call(
                            &mut self,
                            request: tonic::Request<
                                super::super::super::requests::security::SecurityValuationRequestProto,
                            >,
                        ) -> Self::Future {
                            let inner = Arc::clone(&self.0);
                            let fut = async move {
                                (*inner).get_valuation(request).await
                            };
                            Box::pin(fut)
                        }
                    }
                    let accept_compression_encodings = self.accept_compression_encodings;
                    let send_compression_encodings = self.send_compression_encodings;
                    let max_decoding_message_size = self.max_decoding_message_size;
                    let max_encoding_message_size = self.max_encoding_message_size;
                    let inner = self.inner.clone();
                    let fut = async move {
                        let inner = inner.0;
                        let method = GetValuationSvc(inner);
                        let codec = tonic::codec::ProstCodec::default();
                        let mut grpc = tonic::server::Grpc::new(codec)
                            .apply_compression_config(
                                accept_compression_encodings,
                                send_compression_encodings,
                            )
                            .apply_max_message_size_config(
                                max_decoding_message_size,
                                max_encoding_message_size,
                            );
                        let res = grpc.unary(method, req).await;
                        Ok(res)
                    };
                    Box::pin(fut)
                }
                _ => {
                    Box::pin(async move {
                        Ok(
                            http::Response::builder()
                                .status(200)
                                .header("grpc-status", "12")
                                .header("content-type", "application/grpc")
                                .body(empty_body())
                                .unwrap(),
                        )
                    })
                }
            }
        }
    }
    impl<T: Security> Clone for SecurityServer<T> {
        fn clone(&self) -> Self {
            let inner = self.inner.clone();
            Self {
                inner,
                accept_compression_encodings: self.accept_compression_encodings,
                send_compression_encodings: self.send_compression_encodings,
                max_decoding_message_size: self.max_decoding_message_size,
                max_encoding_message_size: self.max_encoding_message_size,
            }
        }
    }
    impl<T: Security> Clone for _Inner<T> {
        fn clone(&self) -> Self {
            Self(Arc::clone(&self.0))
        }
    }
    impl<T: std::fmt::Debug> std::fmt::Debug for _Inner<T> {
        fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            write!(f, "{:?}", self.0)
        }
    }
    impl<T: Security> tonic::server::NamedService for SecurityServer<T> {
        const NAME: &'static str = "fintekkers.services.security_service.Security";
    }
}
