//! `PriceService` (LM-532): reads prices through the Price gRPC service and
//! picks one by source and kind. The rules live in
//! [`models::price_selection`](crate::fintekkers::wrappers::models::price_selection);
//! this module only makes the calls.
//!
//! The address comes from [`service_address`] with [`Service::Price`]
//! (`BROKER_HOST` wins, then `PRICE_SERVICE_HOST/_PORT`, `API_URL`,
//! `localhost:8083`). Loopback is plaintext, any other host TLS. Each call
//! has a deadline, 30 seconds unless set with [`PriceService::with_timeout`].
//!
//! Today's server ignores `price_sources` and `price_kinds`, so every Search
//! is paged to the end (except a [`PriceService::search`] request with a
//! `limit`, LM-661) and filtered here. Calls go through a
//! [`PriceFetcher`]: the default one wraps the generated tonic client;
//! in-process callers can pass their own with [`PriceService::with_fetcher`].

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::fmt;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use chrono::{DateTime, NaiveDate, Utc};
use uuid::Uuid;

use crate::fintekkers::models::price::{PriceProto, PriceSourceProto};
use crate::fintekkers::requests::price::{QueryPriceRequestProto, QueryPriceResponseProto};
use crate::fintekkers::services::price_service::price_client::PriceClient;
use crate::fintekkers::wrappers::models::price::PriceWrapper;
use crate::fintekkers::wrappers::models::price_selection::{
    self as selection, build_close_query, build_price_query, ClosePrice,
};
use crate::fintekkers::wrappers::models::security_metric::code_name;
use crate::fintekkers::wrappers::util::service_address::{self, Service, ServiceAddress, ServiceAddressError};

/// The default deadline of each call.
pub const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

/// Every failure of [`PriceService`]. A gRPC error is always an error, never
/// "no price".
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PriceServiceError {
    /// The service address in the environment is malformed.
    InvalidAddress(ServiceAddressError),
    /// The service could not be reached (gRPC UNAVAILABLE or a failed
    /// connect). `address` is `host:port`.
    ServiceUnavailable { address: String, details: String },
    /// The service answered with an error status. `code` is the gRPC code
    /// name, e.g. `NOT_FOUND`.
    Rpc { rpc: String, address: String, code: String, message: String },
    /// The service answered with something the client cannot follow, e.g.
    /// the same page token twice.
    InvalidResponse(String),
}

impl PriceServiceError {
    /// The error for gRPC `status` from `rpc` at `address` (`host:port`):
    /// UNAVAILABLE is `ServiceUnavailable`, anything else `Rpc`. For custom
    /// fetchers that call the service themselves.
    pub fn from_status(rpc: &str, address: &str, status: &tonic::Status) -> Self {
        if status.code() == tonic::Code::Unavailable {
            PriceServiceError::ServiceUnavailable {
                address: address.to_string(),
                details: status.message().to_string(),
            }
        } else {
            PriceServiceError::Rpc {
                rpc: rpc.to_string(),
                address: address.to_string(),
                code: code_name(status.code()).to_string(),
                message: status.message().to_string(),
            }
        }
    }
}

impl fmt::Display for PriceServiceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PriceServiceError::InvalidAddress(e) => write!(f, "Price service address is malformed: {}", e),
            PriceServiceError::ServiceUnavailable { address, details } => {
                write!(f, "Price service unreachable at {} ({})", address, details)
            }
            PriceServiceError::Rpc { rpc, address, code, message } => {
                write!(f, "Price {} failed at {}: {} ({})", rpc, address, code, message)
            }
            PriceServiceError::InvalidResponse(message) => f.write_str(message),
        }
    }
}

impl std::error::Error for PriceServiceError {}

impl From<ServiceAddressError> for PriceServiceError {
    fn from(e: ServiceAddressError) -> Self {
        PriceServiceError::InvalidAddress(e)
    }
}

/// The Price calls this module makes. The default implementation is
/// [`GrpcPriceFetcher`].
// async_trait marks each boxed future #[must_use] twice.
#[allow(clippy::double_must_use)]
#[async_trait]
pub trait PriceFetcher: Send + Sync {
    /// Every message of one Search stream (one page), in order.
    async fn search(&self, request: QueryPriceRequestProto) -> Result<Vec<QueryPriceResponseProto>, PriceServiceError>;
}

/// The default fetcher: the generated tonic client for `address`. It
/// connects on the first call and maps gRPC errors to
/// [`PriceServiceError`] naming `host:port`.
pub struct GrpcPriceFetcher {
    address: ServiceAddress,
    timeout: Duration,
    client: tokio::sync::Mutex<Option<PriceClient<tonic::transport::Channel>>>,
}

impl GrpcPriceFetcher {
    pub fn new(address: ServiceAddress, timeout: Duration) -> Self {
        GrpcPriceFetcher { address, timeout, client: tokio::sync::Mutex::new(None) }
    }

    /// `host:port`, as error messages name it.
    pub fn address_label(&self) -> String {
        format!("{}:{}", self.address.host, self.address.port)
    }

    async fn client(&self) -> Result<PriceClient<tonic::transport::Channel>, PriceServiceError> {
        let mut slot = self.client.lock().await;
        if let Some(client) = slot.as_ref() {
            return Ok(client.clone());
        }
        let unreachable =
            |details: String| PriceServiceError::ServiceUnavailable { address: self.address_label(), details };
        let endpoint = self
            .address
            .endpoint()
            .map_err(|e| unreachable(format!("invalid address: {}", e)))?
            .connect_timeout(self.timeout)
            .timeout(self.timeout);
        let channel = endpoint.connect().await.map_err(|e| unreachable(error_chain(&e)))?;
        let client = PriceClient::new(channel);
        *slot = Some(client.clone());
        Ok(client)
    }

    fn map_status(&self, rpc: &str, status: tonic::Status) -> PriceServiceError {
        PriceServiceError::from_status(rpc, &self.address_label(), &status)
    }
}

/// `e` and every source, joined with `: `.
fn error_chain(e: &dyn std::error::Error) -> String {
    let mut parts = vec![e.to_string()];
    let mut source = e.source();
    while let Some(s) = source {
        parts.push(s.to_string());
        source = s.source();
    }
    parts.join(": ")
}

#[async_trait]
impl PriceFetcher for GrpcPriceFetcher {
    async fn search(&self, request: QueryPriceRequestProto) -> Result<Vec<QueryPriceResponseProto>, PriceServiceError> {
        let mut client = self.client().await?;
        let mut stream = client.search(request).await.map_err(|s| self.map_status("Search", s))?.into_inner();
        let mut messages = Vec::new();
        while let Some(message) = stream.message().await.map_err(|s| self.map_status("Search", s))? {
            messages.push(message);
        }
        Ok(messages)
    }
}

/// Reads prices. Cheap to share: wrap it in an `Arc` or build one per
/// caller.
pub struct PriceService {
    fetcher: Arc<dyn PriceFetcher>,
    address: Option<ServiceAddress>,
}

impl PriceService {
    /// The service at the PRICE address in the process environment. Does
    /// not connect: the first call does.
    pub fn from_env() -> Result<Self, PriceServiceError> {
        Self::from_env_with(|name| std::env::var(name).ok())
    }

    /// The service at the PRICE address resolved from `env`, a variable
    /// lookup returning `None` when unset (no process environment read).
    pub fn from_env_with(env: impl Fn(&str) -> Option<String>) -> Result<Self, PriceServiceError> {
        let address = service_address::resolve_with(Service::Price, env)?;
        Ok(Self::from_address(address, DEFAULT_TIMEOUT))
    }

    /// The service at `address`, each call with deadline `timeout`.
    pub fn from_address(address: ServiceAddress, timeout: Duration) -> Self {
        let fetcher = Arc::new(GrpcPriceFetcher::new(address.clone(), timeout));
        PriceService { fetcher, address: Some(address) }
    }

    /// A service whose calls go through `fetcher`.
    pub fn with_fetcher(fetcher: Arc<dyn PriceFetcher>) -> Self {
        PriceService { fetcher, address: None }
    }

    /// The same service with call deadline `timeout`. Applies to the
    /// default gRPC fetcher only; a custom fetcher is kept as is.
    pub fn with_timeout(self, timeout: Duration) -> Self {
        match self.address {
            Some(address) => Self::from_address(address, timeout),
            None => self,
        }
    }

    /// The resolved address, or `None` for a custom fetcher.
    pub fn address(&self) -> Option<&ServiceAddress> {
        self.address.as_ref()
    }

    /// The latest price of `security_id` at or before `as_of`, at most 7 x
    /// 24h older, from `sources` (empty: every source except TRADE_REPORT).
    /// `Ok(None)` when there is none; a failed call is `Err`.
    pub async fn get_price(
        &self,
        security_id: Uuid,
        as_of: DateTime<Utc>,
        sources: &[PriceSourceProto],
    ) -> Result<Option<PriceWrapper>, PriceServiceError> {
        let rows = self.search_all(build_price_query(security_id, as_of, sources)).await?;
        let kept: Vec<PriceProto> = rows
            .into_iter()
            .filter(|p| selection::in_price_window(p, as_of) && selection::matches_sources(p, sources))
            .collect();
        Ok(selection::latest(&kept).cloned().map(PriceWrapper::new))
    }

    /// The close of `security_id` on the UTC day `date`: the day's latest
    /// CLOSE, else the day's latest non-TRADE_REPORT price with a warning,
    /// else neither. An earlier day is never returned; a failed call is
    /// `Err`.
    pub async fn get_close_price(&self, security_id: Uuid, date: NaiveDate) -> Result<ClosePrice, PriceServiceError> {
        let rows = self.search_all(build_close_query(security_id, date, Utc::now())).await?;
        let same_day: Vec<PriceProto> = rows.into_iter().filter(|p| selection::on_day(p, date)).collect();
        Ok(selection::select_close(&same_day, date))
    }

    /// The prices Search returns for `request`, sent as given (build it with
    /// [`build_search_query`](selection::build_search_query)), LM-661. With
    /// `limit` set (above 0), which caps the total items across the Search
    /// stream, one request is sent and `next_page_token` is not followed, as
    /// the JS and Python wrappers read one stream; else every page is read.
    /// Only rows from `request.price_sources` are kept; with none named,
    /// every source but TRADE_REPORT (the server ignores price_sources
    /// today). A failed call is `Err`.
    pub async fn search(&self, request: QueryPriceRequestProto) -> Result<Vec<PriceWrapper>, PriceServiceError> {
        let sources = request.price_sources.clone();
        let rows = if request.limit > 0 {
            self.fetcher.search(request).await?.into_iter().flat_map(|m| m.price_response).collect()
        } else {
            self.search_all(request).await?
        };
        Ok(rows
            .into_iter()
            .filter(|p| selection::matches_source_values(p, &sources))
            .map(PriceWrapper::new)
            .collect())
    }

    /// Every row of every page of `request`: re-sends it with each
    /// `next_page_token` (read from the last message of a page) until the
    /// token is empty.
    async fn search_all(&self, mut request: QueryPriceRequestProto) -> Result<Vec<PriceProto>, PriceServiceError> {
        let mut rows = Vec::new();
        loop {
            let messages = self.fetcher.search(request.clone()).await?;
            let next = messages.last().map(|m| m.next_page_token.clone()).unwrap_or_default();
            rows.extend(messages.into_iter().flat_map(|m| m.price_response));
            if next.is_empty() {
                return Ok(rows);
            }
            if next == request.page_token {
                return Err(PriceServiceError::InvalidResponse(format!(
                    "Price Search returned page token {:?} again",
                    next
                )));
            }
            request.page_token = next;
        }
    }
}
