//! LinkResolver — bulk hydration of `is_link=true` entity references into
//! full entities. Rust parity for the JS / Python / Java implementations
//! shipped under FinTekkers/second-brain#196.
//!
//! Surface (mirrors the other languages, modulo Rust idioms):
//!
//! - [`LinkResolver::get_security`] / [`LinkResolver::get_portfolio`] —
//!   single-UUID resolution, cached on `(uuid, as_of)`.
//! - [`LinkResolver::resolve_securities_on_prices`],
//!   [`LinkResolver::resolve_securities_on_transactions`],
//!   [`LinkResolver::resolve_portfolios_on_transactions`] — bulk hydrate.
//!   Returns a new [`Vec`] with hydrated copies (Rust Prost messages are
//!   value types — cheap to clone, but we don't mutate input in place).
//!
//! W4: the resolver no longer owns its own LRU. Cache reads/writes route
//! through the process-wide [`crate::fintekkers::wrappers::util::link_cache`]
//! singletons (`link_cache::security()` / `link_cache::portfolio()`).
//! Storage and LRU eviction live in `link_cache`. Bulk calls swap links
//! from their own `(uuid, as_of)` results map; the cache is only an
//! exact-match shortcut (`get_exact`).
//!
//! Time-travel: per the [`is_link_pattern.md`] addendum, when a link
//! sub-message has `as_of` set the resolver fetches the version of the
//! entity at that timestamp; otherwise latest. Bulk lookups group items
//! by `as_of` bucket and fire one `get_by_ids` RPC per bucket — the
//! request proto carries a single `as_of`, so different timestamps cannot
//! share a request.
//!
//! Concurrent in-flight de-dup is intentionally not implemented in this
//! initial Rust impl — same-key requests fired in parallel before the
//! cache is populated will hit the wire twice. Acceptable for v1; can be
//! added with `tokio::sync::broadcast` or `futures::future::Shared`
//! later. Documented as a follow-up in the PR body.
//!
//! [`is_link_pattern.md`]: ../../../../../docs/adr/is_link_pattern.md

use async_trait::async_trait;
use std::collections::HashMap;
use std::sync::Arc;
use uuid::Uuid;

use crate::fintekkers::models::portfolio::PortfolioProto;
use crate::fintekkers::models::price::PriceProto;
use crate::fintekkers::models::security::SecurityProto;
use crate::fintekkers::models::transaction::TransactionProto;
use crate::fintekkers::models::util::{LocalTimestampProto, UuidProto};
use crate::fintekkers::wrappers::util::link_cache;
use crate::fintekkers::wrappers::util::object_types;
use crate::fintekkers::requests::portfolio::{
    QueryPortfolioRequestProto, QueryPortfolioResponseProto,
};
use crate::fintekkers::requests::security::{
    QuerySecurityRequestProto, QuerySecurityResponseProto,
};

const LATEST_BUCKET: &str = "latest";

/// Functional-interface seam for testability. Production callers use
/// the tonic-client-backed impl; tests provide their own.
#[async_trait]
pub trait SecurityFetcher: Send + Sync {
    async fn get_by_ids(
        &self,
        request: QuerySecurityRequestProto,
    ) -> Result<QuerySecurityResponseProto, tonic::Status>;
}

#[async_trait]
pub trait PortfolioFetcher: Send + Sync {
    async fn get_by_ids(
        &self,
        request: QueryPortfolioRequestProto,
    ) -> Result<QueryPortfolioResponseProto, tonic::Status>;
}

/// Errors surfaced by the resolver. Network errors come through as
/// `tonic::Status`; semantic ones (not-found) get a typed variant so
/// callers can distinguish.
#[derive(Debug)]
pub enum LinkResolverError {
    NotFound { uuid: Uuid, as_of_bucket: String },
    Rpc(tonic::Status),
    Malformed(String),
}

impl std::fmt::Display for LinkResolverError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LinkResolverError::NotFound { uuid, as_of_bucket } => {
                write!(f, "entity not found: {}@{}", uuid, as_of_bucket)
            }
            LinkResolverError::Rpc(s) => write!(f, "rpc error: {}", s),
            LinkResolverError::Malformed(s) => write!(f, "malformed link: {}", s),
        }
    }
}

impl std::error::Error for LinkResolverError {}

impl From<tonic::Status> for LinkResolverError {
    fn from(s: tonic::Status) -> Self {
        LinkResolverError::Rpc(s)
    }
}

pub struct LinkResolver<S: SecurityFetcher, P: PortfolioFetcher> {
    security_fetcher: S,
    portfolio_fetcher: P,
}

impl<S: SecurityFetcher, P: PortfolioFetcher> LinkResolver<S, P> {
    pub fn new(security_fetcher: S, portfolio_fetcher: P) -> Self {
        Self {
            security_fetcher,
            portfolio_fetcher,
        }
    }

    pub fn with_defaults(security_fetcher: S, portfolio_fetcher: P) -> Self {
        Self::new(security_fetcher, portfolio_fetcher)
    }

    /// Test/debug helper. The process-wide `link_cache` is left alone (tests
    /// that need to drop a specific cached entry call `link_cache::security().evict(uuid)`
    /// directly). Kept for API compatibility — no internal state remains to clear.
    pub fn clear_cache(&self) {}

    // ---------- single-UUID accessors ----------

    pub async fn get_security(
        &self,
        uuid: Uuid,
        as_of: Option<LocalTimestampProto>,
    ) -> Result<SecurityProto, LinkResolverError> {
        if let Some(cached) = link_cache::security().get(uuid, as_of.as_ref()) {
            return Ok((*cached).clone());
        }

        let protos = self
            .batch_fetch_securities(vec![uuid], as_of.clone())
            .await?;
        let proto = protos.into_iter().next().ok_or_else(|| {
            LinkResolverError::NotFound {
                uuid,
                as_of_bucket: bucket_key(as_of.as_ref()),
            }
        })?;
        link_cache::security().put(uuid, proto.clone(), as_of);
        Ok(proto)
    }

    pub async fn get_portfolio(
        &self,
        uuid: Uuid,
        as_of: Option<LocalTimestampProto>,
    ) -> Result<PortfolioProto, LinkResolverError> {
        if let Some(cached) = link_cache::portfolio().get(uuid, as_of.as_ref()) {
            return Ok((*cached).clone());
        }
        let protos = self
            .batch_fetch_portfolios(vec![uuid], as_of.clone())
            .await?;
        let proto = protos.into_iter().next().ok_or_else(|| {
            LinkResolverError::NotFound {
                uuid,
                as_of_bucket: bucket_key(as_of.as_ref()),
            }
        })?;
        link_cache::portfolio().put(uuid, proto.clone(), as_of);
        Ok(proto)
    }

    // ---------- bulk accessors ----------

    /// Hydrate the embedded security on each Price. Returns a new `Vec`
    /// with hydrated copies; Prost messages are value types so the rebuild
    /// (clone + assign field) is cheap.
    pub async fn resolve_securities_on_prices(
        &self,
        prices: Vec<PriceProto>,
    ) -> Result<Vec<PriceProto>, LinkResolverError> {
        let resolved = self
            .ensure_securities_cached(&prices, |p| p.security.as_ref())
            .await?;

        let mut out = Vec::with_capacity(prices.len());
        for mut p in prices {
            let hit = p.security.as_ref().and_then(|sec| {
                lookup_resolved(sec.is_link, sec.uuid.as_ref(), sec.as_of.as_ref(), &resolved)
            });
            if let Some(hit) = hit {
                p.security = Some(hit);
            }
            out.push(p);
        }
        Ok(out)
    }

    pub async fn resolve_securities_on_transactions(
        &self,
        txns: Vec<TransactionProto>,
    ) -> Result<Vec<TransactionProto>, LinkResolverError> {
        let resolved = self
            .ensure_securities_cached(&txns, |t| t.security.as_ref())
            .await?;

        let mut out = Vec::with_capacity(txns.len());
        for mut t in txns {
            let hit = t.security.as_ref().and_then(|sec| {
                lookup_resolved(sec.is_link, sec.uuid.as_ref(), sec.as_of.as_ref(), &resolved)
            });
            if let Some(hit) = hit {
                t.security = Some(hit);
            }
            out.push(t);
        }
        Ok(out)
    }

    pub async fn resolve_portfolios_on_transactions(
        &self,
        txns: Vec<TransactionProto>,
    ) -> Result<Vec<TransactionProto>, LinkResolverError> {
        let resolved = self.ensure_portfolios_cached(&txns).await?;

        let mut out = Vec::with_capacity(txns.len());
        for mut t in txns {
            let hit = t.portfolio.as_ref().and_then(|port| {
                lookup_resolved(port.is_link, port.uuid.as_ref(), port.as_of.as_ref(), &resolved)
            });
            if let Some(hit) = hit {
                t.portfolio = Some(hit);
            }
            out.push(t);
        }
        Ok(out)
    }

    // ---------- internals ----------

    /// Buckets the link-mode securities by `as_of`, fires one `get_by_ids`
    /// per bucket and writes the replies to `link_cache::security()`.
    /// Returns this call's results keyed by `(uuid, bucket_key)`: exact
    /// cache hits plus every proto the server returned. The swap reads
    /// from this map, never back from the cache (single slot per uuid, so
    /// the older of two vintages in one batch would be lost). A link the
    /// server left out has no entry and stays as it is.
    async fn ensure_securities_cached<T>(
        &self,
        items: &[T],
        get_sec: impl Fn(&T) -> Option<&SecurityProto>,
    ) -> Result<ResolvedMap<SecurityProto>, LinkResolverError> {
        let mut resolved: ResolvedMap<SecurityProto> = HashMap::new();
        // bucket_key → (proto for the bucket's as_of, dedup map of uuid → uuid)
        let mut buckets: HashMap<String, (Option<LocalTimestampProto>, HashMap<Uuid, Uuid>)> =
            HashMap::new();

        for item in items {
            let Some(sec) = get_sec(item) else {
                continue;
            };
            if !sec.is_link {
                continue;
            }
            let Some(uuid_proto) = sec.uuid.as_ref() else {
                continue;
            };
            let Some(uuid) = uuid_from_proto(uuid_proto) else {
                continue;
            };
            let bk = bucket_key(sec.as_of.as_ref());
            let key = (uuid, bk.clone());
            if resolved.contains_key(&key) {
                continue;
            }
            if let Some(cached) = link_cache::security().get_exact(uuid, sec.as_of.as_ref()) {
                resolved.insert(key, cached);
                continue;
            }
            let entry = buckets
                .entry(bk)
                .or_insert_with(|| (sec.as_of.clone(), HashMap::new()));
            entry.1.entry(uuid).or_insert(uuid);
        }

        for (bk, (as_of, uuid_map)) in buckets {
            let uuids: Vec<Uuid> = uuid_map.values().copied().collect();
            let fetched = self
                .batch_fetch_securities(uuids, as_of.clone())
                .await?;
            for proto in fetched {
                if let Some(uuid_proto) = proto.uuid.as_ref() {
                    if let Some(uuid) = uuid_from_proto(uuid_proto) {
                        // Key by the request's bucket, not the reply's as_of:
                        // the server may stamp a different valid-from time.
                        resolved.insert((uuid, bk.clone()), Arc::new(proto.clone()));
                        link_cache::security().put(uuid, proto, as_of.clone());
                    }
                }
            }
        }
        Ok(resolved)
    }

    /// Portfolio counterpart to [`Self::ensure_securities_cached`].
    async fn ensure_portfolios_cached(
        &self,
        items: &[TransactionProto],
    ) -> Result<ResolvedMap<PortfolioProto>, LinkResolverError> {
        let mut resolved: ResolvedMap<PortfolioProto> = HashMap::new();
        let mut buckets: HashMap<String, (Option<LocalTimestampProto>, HashMap<Uuid, Uuid>)> =
            HashMap::new();

        for item in items {
            let Some(port) = item.portfolio.as_ref() else {
                continue;
            };
            if !port.is_link {
                continue;
            }
            let Some(uuid_proto) = port.uuid.as_ref() else {
                continue;
            };
            let Some(uuid) = uuid_from_proto(uuid_proto) else {
                continue;
            };
            let bk = bucket_key(port.as_of.as_ref());
            let key = (uuid, bk.clone());
            if resolved.contains_key(&key) {
                continue;
            }
            if let Some(cached) = link_cache::portfolio().get_exact(uuid, port.as_of.as_ref()) {
                resolved.insert(key, cached);
                continue;
            }
            let entry = buckets
                .entry(bk)
                .or_insert_with(|| (port.as_of.clone(), HashMap::new()));
            entry.1.entry(uuid).or_insert(uuid);
        }

        for (bk, (as_of, uuid_map)) in buckets {
            let uuids: Vec<Uuid> = uuid_map.values().copied().collect();
            let fetched = self
                .batch_fetch_portfolios(uuids, as_of.clone())
                .await?;
            for proto in fetched {
                if let Some(uuid_proto) = proto.uuid.as_ref() {
                    if let Some(uuid) = uuid_from_proto(uuid_proto) {
                        resolved.insert((uuid, bk.clone()), Arc::new(proto.clone()));
                        link_cache::portfolio().put(uuid, proto, as_of.clone());
                    }
                }
            }
        }
        Ok(resolved)
    }

    async fn batch_fetch_securities(
        &self,
        uuids: Vec<Uuid>,
        as_of: Option<LocalTimestampProto>,
    ) -> Result<Vec<SecurityProto>, LinkResolverError> {
        if uuids.is_empty() {
            return Ok(vec![]);
        }
        let request = object_types::query_security_request(uuids.into_iter().map(uuid_to_proto).collect(), as_of);
        let response = self.security_fetcher.get_by_ids(request).await?;
        Ok(response.security_response)
    }

    async fn batch_fetch_portfolios(
        &self,
        uuids: Vec<Uuid>,
        as_of: Option<LocalTimestampProto>,
    ) -> Result<Vec<PortfolioProto>, LinkResolverError> {
        if uuids.is_empty() {
            return Ok(vec![]);
        }
        let request = object_types::query_portfolio_request(uuids.into_iter().map(uuid_to_proto).collect(), as_of);
        let response = self.portfolio_fetcher.get_by_ids(request).await?;
        Ok(response.portfolio_response)
    }
}

// ---------- key + uuid helpers ----------

/// One bulk call's results, keyed by `(uuid, bucket_key)`.
type ResolvedMap<V> = HashMap<(Uuid, String), Arc<V>>;

/// The resolved entity for a link sub-message, from this call's results.
/// `None` when the sub-message is not a link or the server left it out.
fn lookup_resolved<V: Clone>(
    is_link: bool,
    uuid_proto: Option<&UuidProto>,
    as_of: Option<&LocalTimestampProto>,
    resolved: &ResolvedMap<V>,
) -> Option<V> {
    if !is_link {
        return None;
    }
    let uuid = uuid_from_proto(uuid_proto?)?;
    resolved
        .get(&(uuid, bucket_key(as_of)))
        .map(|hit| (**hit).clone())
}

fn bucket_key(as_of: Option<&LocalTimestampProto>) -> String {
    use prost::Message;
    match as_of {
        None => LATEST_BUCKET.into(),
        Some(ts) => {
            let mut buf = Vec::with_capacity(ts.encoded_len());
            ts.encode(&mut buf).expect("LocalTimestampProto encode");
            buf.iter().map(|b| format!("{:02x}", b)).collect::<String>()
        }
    }
}

fn uuid_from_proto(proto: &UuidProto) -> Option<Uuid> {
    if proto.raw_uuid.len() != 16 {
        return None;
    }
    let mut bytes = [0u8; 16];
    bytes.copy_from_slice(&proto.raw_uuid);
    Some(Uuid::from_bytes(bytes))
}

fn uuid_to_proto(uuid: Uuid) -> UuidProto {
    UuidProto {
        raw_uuid: uuid.as_bytes().to_vec(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use prost_types::Timestamp;
    use std::sync::Mutex as StdMutex;

    /// Recording fetcher: serves from a HashMap and logs each call's
    /// requested UUIDs + as_of seconds. Tests inspect the log.
    struct RecordingSecurityFetcher {
        store: HashMap<String, SecurityProto>,
        log: StdMutex<Vec<(Vec<String>, Option<i64>)>>,
    }

    #[async_trait]
    impl SecurityFetcher for RecordingSecurityFetcher {
        async fn get_by_ids(
            &self,
            request: QuerySecurityRequestProto,
        ) -> Result<QuerySecurityResponseProto, tonic::Status> {
            let uuids: Vec<String> = request
                .uu_ids
                .iter()
                .filter_map(|u| uuid_from_proto(u).map(|x| x.to_string()))
                .collect();
            let as_of_seconds = request
                .as_of
                .as_ref()
                .and_then(|a| a.timestamp.as_ref())
                .map(|t| t.seconds);
            self.log
                .lock()
                .unwrap()
                .push((uuids.clone(), as_of_seconds));

            let response_list: Vec<SecurityProto> = uuids
                .iter()
                .filter_map(|u| self.store.get(u).cloned())
                .collect();
            Ok(QuerySecurityResponseProto {
                security_response: response_list,
                ..Default::default()
            })
        }
    }

    struct RecordingPortfolioFetcher {
        store: HashMap<String, PortfolioProto>,
        log: StdMutex<Vec<(Vec<String>, Option<i64>)>>,
    }

    #[async_trait]
    impl PortfolioFetcher for RecordingPortfolioFetcher {
        async fn get_by_ids(
            &self,
            request: QueryPortfolioRequestProto,
        ) -> Result<QueryPortfolioResponseProto, tonic::Status> {
            let uuids: Vec<String> = request
                .uu_ids
                .iter()
                .filter_map(|u| uuid_from_proto(u).map(|x| x.to_string()))
                .collect();
            let as_of_seconds = request
                .as_of
                .as_ref()
                .and_then(|a| a.timestamp.as_ref())
                .map(|t| t.seconds);
            self.log
                .lock()
                .unwrap()
                .push((uuids.clone(), as_of_seconds));
            let response_list: Vec<PortfolioProto> = uuids
                .iter()
                .filter_map(|u| self.store.get(u).cloned())
                .collect();
            Ok(QueryPortfolioResponseProto {
                portfolio_response: response_list,
                ..Default::default()
            })
        }
    }

    fn full_security(uuid: Uuid, name: &str) -> SecurityProto {
        SecurityProto {
            uuid: Some(uuid_to_proto(uuid)),
            is_link: false,
            issuer_name: name.into(),
            ..Default::default()
        }
    }

    fn full_portfolio(uuid: Uuid, name: &str) -> PortfolioProto {
        PortfolioProto {
            uuid: Some(uuid_to_proto(uuid)),
            is_link: false,
            portfolio_name: name.into(),
            ..Default::default()
        }
    }

    fn link_security(uuid: Uuid, as_of: Option<LocalTimestampProto>) -> SecurityProto {
        SecurityProto {
            uuid: Some(uuid_to_proto(uuid)),
            is_link: true,
            as_of,
            ..Default::default()
        }
    }

    fn link_price(security_uuid: Uuid, as_of: Option<LocalTimestampProto>) -> PriceProto {
        PriceProto {
            uuid: Some(uuid_to_proto(Uuid::new_v4())),
            security: Some(link_security(security_uuid, as_of)),
            ..Default::default()
        }
    }

    fn as_of_at(seconds: i64) -> LocalTimestampProto {
        LocalTimestampProto {
            timestamp: Some(Timestamp {
                seconds,
                nanos: 0,
            }),
            time_zone: "UTC".into(),
        }
    }

    fn make_resolver(
        sec_store: HashMap<String, SecurityProto>,
        port_store: HashMap<String, PortfolioProto>,
    ) -> LinkResolver<RecordingSecurityFetcher, RecordingPortfolioFetcher> {
        LinkResolver::new(
            RecordingSecurityFetcher {
                store: sec_store,
                log: StdMutex::new(vec![]),
            },
            RecordingPortfolioFetcher {
                store: port_store,
                log: StdMutex::new(vec![]),
            },
        )
    }

    #[tokio::test]
    async fn bulk_resolve_securities_dedupes_uuids() {
        let a = Uuid::new_v4();
        let b = Uuid::new_v4();
        let c = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(a.to_string(), full_security(a, "AAPL"));
        store.insert(b.to_string(), full_security(b, "MSFT"));
        store.insert(c.to_string(), full_security(c, "GOOG"));
        let resolver = make_resolver(store, HashMap::new());

        let prices = vec![
            link_price(a, None),
            link_price(a, None),
            link_price(b, None),
            link_price(a, None),
            link_price(c, None),
        ];

        let out = resolver
            .resolve_securities_on_prices(prices)
            .await
            .unwrap();

        let log = resolver.security_fetcher.log.lock().unwrap();
        assert_eq!(log.len(), 1, "5 prices, 3 unique → 1 RPC");
        assert_eq!(log[0].0.len(), 3, "RPC carries 3 deduped UUIDs");
        let requested: std::collections::HashSet<&String> = log[0].0.iter().collect();
        assert!(requested.contains(&a.to_string()));
        assert!(requested.contains(&b.to_string()));
        assert!(requested.contains(&c.to_string()));
        drop(log);

        for p in out {
            let sec = p.security.as_ref().unwrap();
            assert!(!sec.is_link);
            assert!(["AAPL", "MSFT", "GOOG"].contains(&sec.issuer_name.as_str()));
        }

        // Clean up shared LinkCache entries we created.
        link_cache::security().evict(a);
        link_cache::security().evict(b);
        link_cache::security().evict(c);
    }

    #[tokio::test]
    async fn cache_hit_skips_second_rpc() {
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        let s1 = resolver.get_security(uuid, None).await.unwrap();
        let s2 = resolver.get_security(uuid, None).await.unwrap();

        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 1);
        assert_eq!(s1.issuer_name, "AAPL");
        assert_eq!(s2.issuer_name, "AAPL");
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn cache_evict_forces_refetch() {
        // Post-W4 the resolver no longer owns its cache. Evict the entry
        // from link_cache::security() between calls to force a refetch —
        // the equivalent of the old `cache_size=0` semantic.
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        resolver.get_security(uuid, None).await.unwrap();
        link_cache::security().evict(uuid);
        resolver.get_security(uuid, None).await.unwrap();

        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 2);
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn non_link_items_pass_through_unchanged() {
        let resolver = make_resolver(HashMap::new(), HashMap::new());
        let p = PriceProto {
            uuid: Some(uuid_to_proto(Uuid::new_v4())),
            security: Some(full_security(Uuid::new_v4(), "AAPL")),
            ..Default::default()
        };
        let out = resolver
            .resolve_securities_on_prices(vec![p])
            .await
            .unwrap();
        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 0);
        assert_eq!(out[0].security.as_ref().unwrap().issuer_name, "AAPL");
    }

    #[tokio::test]
    async fn items_missing_security_skipped_cleanly() {
        let resolver = make_resolver(HashMap::new(), HashMap::new());
        let p = PriceProto {
            uuid: Some(uuid_to_proto(Uuid::new_v4())),
            security: None,
            ..Default::default()
        };
        let out = resolver
            .resolve_securities_on_prices(vec![p])
            .await
            .unwrap();
        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 0);
        assert_eq!(out.len(), 1);
    }

    #[tokio::test]
    async fn cross_call_cache_reuse() {
        let a = Uuid::new_v4();
        let b = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(a.to_string(), full_security(a, "AAPL"));
        store.insert(b.to_string(), full_security(b, "MSFT"));
        let resolver = make_resolver(store, HashMap::new());

        resolver
            .resolve_securities_on_prices(vec![link_price(a, None), link_price(b, None)])
            .await
            .unwrap();
        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 1);

        resolver
            .resolve_securities_on_prices(vec![link_price(a, None), link_price(b, None)])
            .await
            .unwrap();
        assert_eq!(
            resolver.security_fetcher.log.lock().unwrap().len(),
            1,
            "2nd call should be all cache hits"
        );
        link_cache::security().evict(a);
        link_cache::security().evict(b);
    }

    // ---------- as_of-aware ----------

    #[tokio::test]
    async fn link_without_as_of_omits_as_of_on_request() {
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        resolver
            .resolve_securities_on_prices(vec![link_price(uuid, None)])
            .await
            .unwrap();

        let log = resolver.security_fetcher.log.lock().unwrap();
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].1, None);
        drop(log);
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn link_with_as_of_carries_as_of_on_request() {
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        let t1 = as_of_at(1_700_000_000);
        resolver
            .resolve_securities_on_prices(vec![link_price(uuid, Some(t1))])
            .await
            .unwrap();

        let log = resolver.security_fetcher.log.lock().unwrap();
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].1, Some(1_700_000_000));
        drop(log);
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn two_as_of_buckets_for_same_uuid_fire_separate_rpcs() {
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        let t1 = as_of_at(1_700_000_000);
        let t2 = as_of_at(1_800_000_000);

        resolver
            .resolve_securities_on_prices(vec![
                link_price(uuid, Some(t1)),
                link_price(uuid, Some(t2)),
            ])
            .await
            .unwrap();

        let log = resolver.security_fetcher.log.lock().unwrap();
        assert_eq!(log.len(), 2);
        let seconds: std::collections::HashSet<Option<i64>> =
            log.iter().map(|e| e.1).collect();
        assert!(seconds.contains(&Some(1_700_000_000)));
        assert!(seconds.contains(&Some(1_800_000_000)));
        drop(log);
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn same_as_of_for_same_uuid_dedups_to_one_rpc() {
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        let t_a = as_of_at(1_700_000_000);
        let t_b = as_of_at(1_700_000_000);

        resolver
            .resolve_securities_on_prices(vec![
                link_price(uuid, Some(t_a)),
                link_price(uuid, Some(t_b)),
            ])
            .await
            .unwrap();

        let log = resolver.security_fetcher.log.lock().unwrap();
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].0.len(), 1, "same uuid in same as_of bucket → deduped");
        drop(log);
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn cache_key_includes_as_of() {
        let uuid = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(uuid.to_string(), full_security(uuid, "AAPL"));
        let resolver = make_resolver(store, HashMap::new());

        let t1 = as_of_at(1_700_000_000);

        resolver.get_security(uuid, None).await.unwrap();
        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 1);

        resolver.get_security(uuid, Some(t1.clone())).await.unwrap();
        assert_eq!(
            resolver.security_fetcher.log.lock().unwrap().len(),
            2,
            "(uuid, t1) is a different cache key from (uuid, latest)"
        );

        resolver
            .get_security(uuid, Some(as_of_at(1_700_000_000)))
            .await
            .unwrap();
        assert_eq!(
            resolver.security_fetcher.log.lock().unwrap().len(),
            2,
            "cache hit on (uuid, t1)"
        );
        link_cache::security().evict(uuid);
    }

    // ---------- transaction (security + portfolio) ----------

    #[tokio::test]
    async fn resolve_both_security_and_portfolio_on_transactions() {
        let sec_a = Uuid::new_v4();
        let sec_b = Uuid::new_v4();
        let port_x = Uuid::new_v4();
        let port_y = Uuid::new_v4();

        let mut sec_store = HashMap::new();
        sec_store.insert(sec_a.to_string(), full_security(sec_a, "AAPL"));
        sec_store.insert(sec_b.to_string(), full_security(sec_b, "MSFT"));
        let mut port_store = HashMap::new();
        port_store.insert(port_x.to_string(), full_portfolio(port_x, "Strategy X"));
        port_store.insert(port_y.to_string(), full_portfolio(port_y, "Strategy Y"));

        let resolver = make_resolver(sec_store, port_store);

        let mk_txn = |sec_uuid: Uuid, port_uuid: Uuid| TransactionProto {
            uuid: Some(uuid_to_proto(Uuid::new_v4())),
            security: Some(link_security(sec_uuid, None)),
            portfolio: Some(PortfolioProto {
                uuid: Some(uuid_to_proto(port_uuid)),
                is_link: true,
                ..Default::default()
            }),
            ..Default::default()
        };

        let txns = vec![
            mk_txn(sec_a, port_x),
            mk_txn(sec_b, port_y),
            mk_txn(sec_a, port_x),
        ];

        let with_sec = resolver
            .resolve_securities_on_transactions(txns)
            .await
            .unwrap();
        let hydrated = resolver
            .resolve_portfolios_on_transactions(with_sec)
            .await
            .unwrap();

        assert_eq!(
            resolver.security_fetcher.log.lock().unwrap().len(),
            1,
            "1 batched RPC for 2 unique securities"
        );
        assert_eq!(
            resolver.portfolio_fetcher.log.lock().unwrap().len(),
            1,
            "1 batched RPC for 2 unique portfolios"
        );

        for t in hydrated {
            assert!(!t.security.as_ref().unwrap().is_link);
            assert!(!t.portfolio.as_ref().unwrap().is_link);
            assert!(["AAPL", "MSFT"]
                .contains(&t.security.as_ref().unwrap().issuer_name.as_str()));
            assert!(["Strategy X", "Strategy Y"]
                .contains(&t.portfolio.as_ref().unwrap().portfolio_name.as_str()));
        }

        link_cache::security().evict(sec_a);
        link_cache::security().evict(sec_b);
        link_cache::portfolio().evict(port_x);
        link_cache::portfolio().evict(port_y);
    }

    // ---------- LinkCache write-through ----------

    fn full_security_with_as_of(uuid: Uuid, name: &str, as_of: LocalTimestampProto) -> SecurityProto {
        SecurityProto {
            uuid: Some(uuid_to_proto(uuid)),
            as_of: Some(as_of),
            is_link: false,
            issuer_name: name.into(),
            ..Default::default()
        }
    }

    fn full_portfolio_with_as_of(uuid: Uuid, name: &str, as_of: LocalTimestampProto) -> PortfolioProto {
        PortfolioProto {
            uuid: Some(uuid_to_proto(uuid)),
            as_of: Some(as_of),
            is_link: false,
            portfolio_name: name.into(),
            ..Default::default()
        }
    }

    #[tokio::test]
    async fn get_security_populates_link_cache() {
        // Use a fresh uuid so we don't collide with other tests that touch
        // link_cache::security(). Targeted evict() at the end; never call
        // .clear() — that wipes entries owned by tests running in parallel.
        let uuid = Uuid::new_v4();
        let as_of = as_of_at(1_700_000_000);
        let mut store = HashMap::new();
        store.insert(
            uuid.to_string(),
            full_security_with_as_of(uuid, "ACME", as_of.clone()),
        );
        let resolver = make_resolver(store, HashMap::new());

        let out = resolver.get_security(uuid, Some(as_of.clone())).await.unwrap();
        assert_eq!(out.issuer_name, "ACME");

        let cached = link_cache::security().get(uuid, Some(&as_of));
        assert!(cached.is_some(), "link_cache::security() must contain the resolved proto");
        assert_eq!(cached.unwrap().issuer_name, "ACME");
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn get_portfolio_populates_link_cache() {
        let uuid = Uuid::new_v4();
        let as_of = as_of_at(1_700_000_001);
        let mut store = HashMap::new();
        store.insert(
            uuid.to_string(),
            full_portfolio_with_as_of(uuid, "Strategy Z", as_of.clone()),
        );
        let resolver = make_resolver(HashMap::new(), store);

        let out = resolver.get_portfolio(uuid, Some(as_of.clone())).await.unwrap();
        assert_eq!(out.portfolio_name, "Strategy Z");

        let cached = link_cache::portfolio().get(uuid, Some(&as_of));
        assert!(cached.is_some(), "link_cache::portfolio() must contain the resolved proto");
        assert_eq!(cached.unwrap().portfolio_name, "Strategy Z");
        link_cache::portfolio().evict(uuid);
    }

    #[tokio::test]
    async fn bulk_resolve_securities_on_prices_populates_link_cache() {
        let uuid = Uuid::new_v4();
        let as_of = as_of_at(1_700_000_002);
        let mut store = HashMap::new();
        store.insert(
            uuid.to_string(),
            full_security_with_as_of(uuid, "BULK", as_of.clone()),
        );
        let resolver = make_resolver(store, HashMap::new());

        let price = link_price(uuid, Some(as_of.clone()));
        let _ = resolver.resolve_securities_on_prices(vec![price]).await.unwrap();

        let cached = link_cache::security().get(uuid, Some(&as_of));
        assert!(cached.is_some(), "bulk resolve must populate link_cache::security()");
        assert_eq!(cached.unwrap().issuer_name, "BULK");
        link_cache::security().evict(uuid);
    }

    // ---------- LM-680: one id linked at two as_of dates in one batch ----------

    const T1: i64 = 1_700_000_000;
    const T2: i64 = 1_800_000_000;

    fn vintage_key(uuid: Uuid, secs: Option<i64>) -> String {
        format!("{}|{:?}", uuid, secs)
    }

    /// Answers per (uuid, as_of seconds); a missing key is left out of the
    /// reply. Logs each call's as_of seconds.
    struct VintageSecurityFetcher {
        store: HashMap<String, SecurityProto>,
        log: StdMutex<Vec<Option<i64>>>,
    }

    #[async_trait]
    impl SecurityFetcher for VintageSecurityFetcher {
        async fn get_by_ids(
            &self,
            request: QuerySecurityRequestProto,
        ) -> Result<QuerySecurityResponseProto, tonic::Status> {
            let secs = request.as_of.as_ref().and_then(|a| a.timestamp.as_ref()).map(|t| t.seconds);
            self.log.lock().unwrap().push(secs);
            let security_response = request
                .uu_ids
                .iter()
                .filter_map(|u| uuid_from_proto(u))
                .filter_map(|u| self.store.get(&vintage_key(u, secs)).cloned())
                .collect();
            Ok(QuerySecurityResponseProto {
                security_response,
                ..Default::default()
            })
        }
    }

    struct VintagePortfolioFetcher {
        store: HashMap<String, PortfolioProto>,
        log: StdMutex<Vec<Option<i64>>>,
    }

    #[async_trait]
    impl PortfolioFetcher for VintagePortfolioFetcher {
        async fn get_by_ids(
            &self,
            request: QueryPortfolioRequestProto,
        ) -> Result<QueryPortfolioResponseProto, tonic::Status> {
            let secs = request.as_of.as_ref().and_then(|a| a.timestamp.as_ref()).map(|t| t.seconds);
            self.log.lock().unwrap().push(secs);
            let portfolio_response = request
                .uu_ids
                .iter()
                .filter_map(|u| uuid_from_proto(u))
                .filter_map(|u| self.store.get(&vintage_key(u, secs)).cloned())
                .collect();
            Ok(QueryPortfolioResponseProto {
                portfolio_response,
                ..Default::default()
            })
        }
    }

    fn vintage_resolver(
        sec_store: HashMap<String, SecurityProto>,
        port_store: HashMap<String, PortfolioProto>,
    ) -> LinkResolver<VintageSecurityFetcher, VintagePortfolioFetcher> {
        LinkResolver::new(
            VintageSecurityFetcher {
                store: sec_store,
                log: StdMutex::new(vec![]),
            },
            VintagePortfolioFetcher {
                store: port_store,
                log: StdMutex::new(vec![]),
            },
        )
    }

    fn security_at(uuid: Uuid, name: &str, secs: i64) -> SecurityProto {
        full_security_with_as_of(uuid, name, as_of_at(secs))
    }

    fn portfolio_at(uuid: Uuid, name: &str, secs: i64) -> PortfolioProto {
        full_portfolio_with_as_of(uuid, name, as_of_at(secs))
    }

    fn security_link_txn(uuid: Uuid, secs: Option<i64>) -> TransactionProto {
        TransactionProto {
            uuid: Some(uuid_to_proto(Uuid::new_v4())),
            security: Some(link_security(uuid, secs.map(as_of_at))),
            ..Default::default()
        }
    }

    fn portfolio_link_txn(uuid: Uuid, secs: i64) -> TransactionProto {
        TransactionProto {
            uuid: Some(uuid_to_proto(Uuid::new_v4())),
            portfolio: Some(PortfolioProto {
                uuid: Some(uuid_to_proto(uuid)),
                is_link: true,
                as_of: Some(as_of_at(secs)),
                ..Default::default()
            }),
            ..Default::default()
        }
    }

    fn secs_of(as_of: Option<&LocalTimestampProto>) -> Option<i64> {
        as_of.and_then(|a| a.timestamp.as_ref()).map(|t| t.seconds)
    }

    fn two_date_securities(uuid: Uuid) -> HashMap<String, SecurityProto> {
        let mut store = HashMap::new();
        store.insert(vintage_key(uuid, Some(T1)), security_at(uuid, "OLD", T1));
        store.insert(vintage_key(uuid, Some(T2)), security_at(uuid, "NEW", T2));
        store
    }

    fn expected_name(secs: i64) -> &'static str {
        if secs == T1 { "OLD" } else { "NEW" }
    }

    #[tokio::test]
    async fn lm680_prices_linked_at_two_dates_resolve_each_at_its_own_date() {
        for order in [[T1, T2], [T2, T1]] {
            let uuid = Uuid::new_v4();
            let resolver = vintage_resolver(two_date_securities(uuid), HashMap::new());

            let out = resolver
                .resolve_securities_on_prices(order.iter().map(|s| link_price(uuid, Some(as_of_at(*s)))).collect())
                .await
                .unwrap();

            for (p, secs) in out.iter().zip(order) {
                let sec = p.security.as_ref().unwrap();
                assert!(!sec.is_link, "link at {} left unresolved", secs);
                assert_eq!(sec.issuer_name, expected_name(secs));
                assert_eq!(secs_of(sec.as_of.as_ref()), Some(secs));
            }
            assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 2);
            link_cache::security().evict(uuid);
        }
    }

    #[tokio::test]
    async fn lm680_transactions_linked_at_two_dates_resolve_each_at_its_own_date() {
        for order in [[T1, T2], [T2, T1]] {
            let uuid = Uuid::new_v4();
            let resolver = vintage_resolver(two_date_securities(uuid), HashMap::new());

            let out = resolver
                .resolve_securities_on_transactions(order.iter().map(|s| security_link_txn(uuid, Some(*s))).collect())
                .await
                .unwrap();

            for (t, secs) in out.iter().zip(order) {
                let sec = t.security.as_ref().unwrap();
                assert!(!sec.is_link, "link at {} left unresolved", secs);
                assert_eq!(sec.issuer_name, expected_name(secs));
                assert_eq!(secs_of(sec.as_of.as_ref()), Some(secs));
            }
            assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 2);
            link_cache::security().evict(uuid);
        }
    }

    #[tokio::test]
    async fn lm680_portfolios_linked_at_two_dates_resolve_each_at_its_own_date() {
        for order in [[T1, T2], [T2, T1]] {
            let uuid = Uuid::new_v4();
            let mut store = HashMap::new();
            store.insert(vintage_key(uuid, Some(T1)), portfolio_at(uuid, "OLD", T1));
            store.insert(vintage_key(uuid, Some(T2)), portfolio_at(uuid, "NEW", T2));
            let resolver = vintage_resolver(HashMap::new(), store);

            let out = resolver
                .resolve_portfolios_on_transactions(order.iter().map(|s| portfolio_link_txn(uuid, *s)).collect())
                .await
                .unwrap();

            for (t, secs) in out.iter().zip(order) {
                let port = t.portfolio.as_ref().unwrap();
                assert!(!port.is_link, "link at {} left unresolved", secs);
                assert_eq!(port.portfolio_name, expected_name(secs));
                assert_eq!(secs_of(port.as_of.as_ref()), Some(secs));
            }
            assert_eq!(resolver.portfolio_fetcher.log.lock().unwrap().len(), 2);
            link_cache::portfolio().evict(uuid);
        }
    }

    #[tokio::test]
    async fn lm680_security_the_server_leaves_out_comes_back_as_the_original_link() {
        let a = Uuid::new_v4();
        let b = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(vintage_key(a, Some(T1)), security_at(a, "A1", T1));
        store.insert(vintage_key(a, Some(T2)), security_at(a, "A2", T2));
        let resolver = vintage_resolver(store, HashMap::new());

        let input = vec![
            security_link_txn(a, Some(T1)),
            security_link_txn(b, Some(T1)),
            security_link_txn(a, Some(T2)),
        ];
        let out = resolver
            .resolve_securities_on_transactions(input.clone())
            .await
            .unwrap();

        assert_eq!(out.len(), 3);
        assert_eq!(out[1], input[1], "missing link must come back unchanged");
        assert_eq!(out[0].security.as_ref().unwrap().issuer_name, "A1");
        assert_eq!(out[2].security.as_ref().unwrap().issuer_name, "A2");
        for (o, i) in out.iter().zip(&input) {
            assert_eq!(o.uuid, i.uuid);
        }
        assert_eq!(resolver.security_fetcher.log.lock().unwrap().len(), 2);
        link_cache::security().evict(a);
        link_cache::security().evict(b);
    }

    #[tokio::test]
    async fn lm680_portfolio_the_server_leaves_out_comes_back_as_the_original_link() {
        let a = Uuid::new_v4();
        let b = Uuid::new_v4();
        let mut store = HashMap::new();
        store.insert(vintage_key(a, Some(T1)), portfolio_at(a, "A1", T1));
        store.insert(vintage_key(a, Some(T2)), portfolio_at(a, "A2", T2));
        let resolver = vintage_resolver(HashMap::new(), store);

        let input = vec![
            portfolio_link_txn(a, T1),
            portfolio_link_txn(b, T1),
            portfolio_link_txn(a, T2),
        ];
        let out = resolver
            .resolve_portfolios_on_transactions(input.clone())
            .await
            .unwrap();

        assert_eq!(out.len(), 3);
        assert_eq!(out[1], input[1]);
        assert_eq!(out[0].portfolio.as_ref().unwrap().portfolio_name, "A1");
        assert_eq!(out[2].portfolio.as_ref().unwrap().portfolio_name, "A2");
        assert_eq!(resolver.portfolio_fetcher.log.lock().unwrap().len(), 2);
        link_cache::portfolio().evict(a);
        link_cache::portfolio().evict(b);
    }

    #[tokio::test]
    async fn lm680_warm_cache_at_another_date_never_serves_that_date() {
        let uuid = Uuid::new_v4();
        link_cache::security().put(uuid, security_at(uuid, "NEW", T2), Some(as_of_at(T2)));
        let resolver = vintage_resolver(two_date_securities(uuid), HashMap::new());

        let out = resolver
            .resolve_securities_on_prices(vec![
                link_price(uuid, Some(as_of_at(T1))),
                link_price(uuid, Some(as_of_at(T2))),
            ])
            .await
            .unwrap();

        assert_eq!(out[0].security.as_ref().unwrap().issuer_name, "OLD");
        assert_eq!(out[1].security.as_ref().unwrap().issuer_name, "NEW");
        assert_eq!(*resolver.security_fetcher.log.lock().unwrap(), vec![Some(T1)]);
        link_cache::security().evict(uuid);
    }

    #[tokio::test]
    async fn lm680_dateless_link_is_not_served_from_dated_cache_entry() {
        let uuid = Uuid::new_v4();
        link_cache::security().put(uuid, security_at(uuid, "DATED", T2), Some(as_of_at(T2)));
        let mut store = HashMap::new();
        store.insert(vintage_key(uuid, None), full_security(uuid, "LATEST"));
        let resolver = vintage_resolver(store, HashMap::new());

        let out = resolver
            .resolve_securities_on_transactions(vec![security_link_txn(uuid, None)])
            .await
            .unwrap();

        assert_eq!(out[0].security.as_ref().unwrap().issuer_name, "LATEST");
        assert_eq!(*resolver.security_fetcher.log.lock().unwrap(), vec![None]);
        link_cache::security().evict(uuid);
    }
}
