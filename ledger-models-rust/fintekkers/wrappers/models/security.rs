use crate::fintekkers::models::security::{
    DayCountConventionProto, IdentifierProto, IdentifierTypeProto, SecurityProto, ProductTypeProto,
};
use crate::fintekkers::models::security::security_proto::NonBondDetails;
use crate::fintekkers::wrappers::models::call_schedule::CallScheduleEntry;
use crate::fintekkers::wrappers::models::day_count::resolve_day_count;
use crate::fintekkers::wrappers::models::option_rules;
use crate::fintekkers::wrappers::models::product_class::{product_class_for, ProductClassError};
use crate::fintekkers::wrappers::models::product_inputs::ProductInputError;
use crate::fintekkers::models::security::bond::CallTypeProto;
use crate::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, ObjectTypeProto, UuidProto};
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::utils::datetime::LocalTimestampWrapper;
use crate::fintekkers::wrappers::models::utils::decimal;
use crate::fintekkers::wrappers::models::utils::errors::{object_id_of, Error};
use crate::fintekkers::wrappers::models::utils::uuid_wrapper::UUIDWrapper;
use crate::fintekkers::wrappers::util::link_cache;
use crate::fintekkers::wrappers::util::link_resolver::LinkResolverError;
use crate::fintekkers::wrappers::util::service_address::{
    self, Service, ServiceAddress, ServiceAddressError,
};
use crate::fintekkers::wrappers::models::bond_security::{bond_dates, local_date_proto_to_naive};
use chrono::{DateTime, NaiveDate, Utc};
use std::sync::{Arc, OnceLock, RwLock};
use uuid::Uuid;

// ---------- Fetcher hook (parity with Java Security.Fetcher / Python set_security_fetcher) ----------

/// Sync fetcher signature: "(uuid, as_of) → SecurityProto". This is a closure
/// type alias rather than a trait so we don't define a new interface that
/// would need to track gRPC service evolution — implementers (production
/// gRPC clients, in-process API calls, test mocks) just provide a function
/// of this shape. Reuses `LinkResolverError` so we don't introduce a parallel
/// error hierarchy either.
///
/// Implementations bridge to their preferred async runtime (the typical
/// pattern is a dedicated tokio runtime + `block_on` inside the closure).
pub type SecurityFetchFn = Arc<
    dyn Fn(Uuid, Option<&LocalTimestampProto>) -> Result<SecurityProto, LinkResolverError>
        + Send
        + Sync,
>;

static SECURITY_FETCHER: OnceLock<RwLock<Option<SecurityFetchFn>>> = OnceLock::new();

fn security_fetcher_slot() -> &'static RwLock<Option<SecurityFetchFn>> {
    SECURITY_FETCHER.get_or_init(|| RwLock::new(None))
}

/// Register the fetcher used when a link-mode `SecurityWrapper` misses the
/// `LinkCache`. Called once at process start by the service-client layer;
/// tests register a closure that returns canned protos.
/// See `docs/adr/lazy-link-hydration.md`.
pub fn set_security_fetcher(fetcher: SecurityFetchFn) {
    *security_fetcher_slot().write().unwrap() = Some(fetcher);
}

/// Test helper — clear any registered fetcher so subsequent reads behave
/// as "no fetcher registered" again.
pub fn clear_security_fetcher() {
    *security_fetcher_slot().write().unwrap() = None;
}

fn current_security_fetcher() -> Option<SecurityFetchFn> {
    // Fast path: a fetcher is already installed (production override or
    // test mock). Return it.
    {
        let read = security_fetcher_slot().read().unwrap();
        if let Some(f) = read.as_ref() {
            return Some(f.clone());
        }
    }
    // Slow path: no fetcher installed yet — lazily build and install the
    // gRPC default. Subsequent calls take the fast path.
    let mut write = security_fetcher_slot().write().unwrap();
    if write.is_none() {
        *write = Some(default_security_fetch_fn());
    }
    write.clone()
}

// ---------- Default gRPC fetcher (W1) ----------
//
// The wrappers' accessor surface is sync; tonic's SecurityClient is async.
// We use a dedicated worker thread that owns its own tokio runtime and
// receives fetch requests over a std::sync::mpsc channel. This composes
// with any caller context (sync, inside another tokio runtime, inside a
// tonic handler) — the caller thread blocks on the result channel, never
// on the runtime itself.

use crate::fintekkers::services::security_service::security_client::SecurityClient;
use crate::fintekkers::requests::security::QuerySecurityResponseProto;
use crate::fintekkers::wrappers::util::object_types;
use std::sync::mpsc;

struct FetchRequest {
    uuid: Uuid,
    as_of: Option<LocalTimestampProto>,
    reply: mpsc::Sender<Result<SecurityProto, LinkResolverError>>,
}

static SECURITY_WORKER_TX: OnceLock<mpsc::Sender<FetchRequest>> = OnceLock::new();

fn security_worker_tx() -> mpsc::Sender<FetchRequest> {
    SECURITY_WORKER_TX
        .get_or_init(spawn_security_worker)
        .clone()
}

fn spawn_security_worker() -> mpsc::Sender<FetchRequest> {
    let (tx, rx) = mpsc::channel::<FetchRequest>();
    std::thread::Builder::new()
        .name("security-fetcher".into())
        .spawn(move || {
            let rt = tokio::runtime::Builder::new_multi_thread()
                .worker_threads(1)
                .enable_all()
                .build()
                .expect("failed to build default security-fetcher runtime");
            rt.block_on(async move {
                let mut client: Option<SecurityClient<tonic::transport::Channel>> = None;
                while let Ok(req) = rx.recv() {
                    let client_ref = match &mut client {
                        Some(c) => c,
                        None => {
                            match connect_default_security_client().await {
                                Ok(c) => {
                                    client = Some(c);
                                    client.as_mut().unwrap()
                                }
                                Err(e) => {
                                    let _ = req.reply.send(Err(e));
                                    continue;
                                }
                            }
                        }
                    };
                    let request = object_types::query_security_request(
                        vec![UuidProto { raw_uuid: req.uuid.as_bytes().to_vec() }],
                        req.as_of,
                    );
                    let result: Result<SecurityProto, LinkResolverError> = client_ref
                        .get_by_ids(request)
                        .await
                        .map_err(LinkResolverError::Rpc)
                        .and_then(|resp: tonic::Response<QuerySecurityResponseProto>| {
                            resp.into_inner()
                                .security_response
                                .into_iter()
                                .next()
                                .ok_or(LinkResolverError::NotFound {
                                    uuid: req.uuid,
                                    as_of_bucket: "latest".to_string(),
                                })
                        });
                    let _ = req.reply.send(result);
                }
            });
        })
        .expect("failed to spawn security-fetcher worker");
    tx
}

/// Where the default security client connects: the broker when `BROKER_HOST`
/// is set, else `LEDGER_SERVICE_HOST/_PORT`, else `API_URL`, else
/// `localhost`, on the ledger port. `env` is a variable lookup, so tests
/// can check this without touching the process environment.
pub(crate) fn default_security_endpoint_with(
    env: impl Fn(&str) -> Option<String>,
) -> Result<ServiceAddress, ServiceAddressError> {
    service_address::resolve_with(Service::Security, env)
}

async fn connect_default_security_client(
) -> Result<SecurityClient<tonic::transport::Channel>, LinkResolverError> {
    let address = default_security_endpoint_with(|name| std::env::var(name).ok())
        .map_err(|e| LinkResolverError::Malformed(e.to_string()))?;
    let channel = address
        .endpoint()
        .map_err(|e| LinkResolverError::Malformed(e.to_string()))?
        .connect()
        .await
        .map_err(|e| LinkResolverError::Malformed(e.to_string()))?;
    Ok(SecurityClient::new(channel))
}

/// Default gRPC fetcher closure. Sends each fetch to the dedicated
/// worker thread and blocks on the reply. Override at process start
/// via `set_security_fetcher(...)` for tests with canned protos or
/// in-process consumers that prefer a local API call.
fn default_security_fetch_fn() -> SecurityFetchFn {
    Arc::new(|uuid, as_of| {
        let (reply_tx, reply_rx) = mpsc::channel();
        security_worker_tx()
            .send(FetchRequest {
                uuid,
                as_of: as_of.cloned(),
                reply: reply_tx,
            })
            .map_err(|e| LinkResolverError::Malformed(format!("fetcher worker gone: {}", e)))?;
        reply_rx
            .recv()
            .map_err(|e| LinkResolverError::Malformed(format!("fetcher worker hung up: {}", e)))?
    })
}

//Imports below are for RawDataModelObject related macro. IDE might not complain if you remove
//them but will fail at compile time
use crate::fintekkers::wrappers::models::raw_datamodel_object::RawDataModelObject;
use crate::raw_data_model_object_trait;
use prost::Message;

pub struct SecurityWrapper {
    pub proto: SecurityProto,
    /// Lazy hydration slot. Empty for non-link or pre-hydration wrappers;
    /// populated once when `ensure_hydrated()` resolves a link-mode proto
    /// from LinkCache. Field accessors read from this when set, otherwise
    /// from `proto` — see [`SecurityWrapper::active`].
    resolved: OnceLock<SecurityProto>,
}

impl SecurityWrapper {
    pub fn new(proto: SecurityProto) -> Self {
        SecurityWrapper { proto, resolved: OnceLock::new() }
    }

    pub fn uuid_wrapper(&self) -> UUIDWrapper {
        UUIDWrapper::new(self.proto.uuid.as_ref().unwrap().clone())
    }

    /// True iff the *original* wrapped proto was a link reference. Does not
    /// reflect post-hydration state — once `ensure_hydrated()` swaps in a
    /// resolved proto, field accessors return the resolved values, but this
    /// still reads from the constructor-time proto so callers can tell that
    /// hydration happened. See docs/adr/lazy-link-hydration.md.
    pub fn is_link(&self) -> bool {
        self.proto.is_link
    }

    /// Returns the active proto — resolved if hydration has populated it,
    /// else the constructor-time proto. Internal helper used by every
    /// non-link-safe accessor.
    fn active(&self) -> &SecurityProto {
        self.resolved.get().unwrap_or(&self.proto)
    }

    /// Lazy hydration. On a link-mode proto, look up the LinkCache first;
    /// on a miss, fall back to the registered fetcher (see
    /// [`set_security_fetcher`]) and write through to the cache. Matches
    /// Java / Python behavior — accessor reads on link-mode wrappers Just
    /// Work as long as a fetcher is wired at process start. Panics only
    /// when both paths are exhausted (cache empty AND no fetcher
    /// registered), which is a deployment bug.
    fn ensure_hydrated(&self) {
        if !self.proto.is_link {
            return;
        }
        if self.resolved.get().is_some() {
            return;
        }
        let uuid = self.uuid_wrapper().as_uuid();
        let as_of = self.proto.as_of.as_ref();

        // 1. Cache hit?
        if let Some(arc) = link_cache::security().get(uuid, as_of) {
            // OnceLock::set fails if already populated — fine, another
            // thread hydrated us first. Both resolved values come from
            // the same cache entry so they're equivalent.
            let _ = self.resolved.set((*arc).clone());
            return;
        }

        // 2. Fetcher fallback. Mirror of Java's ensureHydrated() Fetcher
        // path — calls out to the registered closure, populates the cache
        // for everyone else in the process, then swaps the resolved proto.
        if let Some(fetcher) = current_security_fetcher() {
            match fetcher(uuid, as_of) {
                Ok(resolved) => {
                    let resolved_as_of = resolved.as_of.clone().or_else(|| as_of.cloned());
                    link_cache::security().put(uuid, resolved.clone(), resolved_as_of);
                    let _ = self.resolved.set(resolved);
                    return;
                }
                Err(e) => panic!(
                    "Cannot read fields on link-mode SecurityWrapper uuid={} \
                     — fetcher returned error: {}. See docs/adr/lazy-link-hydration.md.",
                    uuid, e
                ),
            }
        }

        // 3. No cache, no fetcher — deployment misconfigured.
        panic!(
            "Cannot read fields on link-mode SecurityWrapper uuid={} \
             — LinkCache miss and no fetcher registered. \
             Call security::set_security_fetcher(...) at process start, \
             or pre-warm via LinkResolver. \
             See docs/adr/lazy-link-hydration.md.",
            uuid
        );
    }

    /// Returns the product_type i32; panics if this is an unresolved link.
    pub fn product_type_i32(&self) -> i32 {
        self.ensure_hydrated();
        self.active().product_type
    }

    /// The Java model class name for this security's product type, e.g.
    /// `BondSecurity`, from catalog/fields.json (LM-634). An unmapped type is
    /// [`ProductClassError::Unmapped`] naming it; panics if this is an
    /// unresolved link, like [`Self::product_type_i32`].
    pub fn product_class(&self) -> Result<&'static str, ProductClassError> {
        product_class_for(self.product_type_i32())
    }

    pub fn asset_class(&self) -> &str {
        self.ensure_hydrated();
        &self.active().asset_class
    }

    pub fn issuer_name(&self) -> &str {
        self.ensure_hydrated();
        &self.active().issuer_name
    }

    /// All identifiers attached to this security. The first entry is the
    /// primary identifier (CUSIP for US Treasuries, ISIN for Gilts, ...);
    /// secondary identifiers follow. Empty when no identifiers are set.
    pub fn identifiers(&self) -> Vec<&IdentifierProto> {
        self.ensure_hydrated();
        self.active().identifiers.iter().collect()
    }

    /// Find the first identifier matching the given type. Returns `None`
    /// when no identifier of that type is attached.
    pub fn identifier_by_type(&self, ty: IdentifierTypeProto) -> Option<&IdentifierProto> {
        self.ensure_hydrated();
        self.active()
            .identifiers
            .iter()
            .find(|i| i.identifier_type == ty as i32)
    }

    /// `bond_details.issue_date`, the Rust equivalent of Java's
    /// `Security.getField(ISSUE_DATE)`. Any security type may carry it.
    /// `None` when unset or invalid: never a placeholder such as 1900-01-01
    /// (LM-441). An equity (`equity_details` set) returns
    /// `equity_details.first_trade_date`, the IPO or first trade date, `None`
    /// when unset, and never reads `bond_details.issue_date` (LM-633).
    /// Panics only as `ensure_hydrated` does, on an unresolved link.
    pub fn issue_date(&self) -> Option<NaiveDate> {
        self.ensure_hydrated();
        let proto = self.active();
        if let Some(NonBondDetails::EquityDetails(equity)) = &proto.non_bond_details {
            return equity.first_trade_date.clone().and_then(|p| local_date_proto_to_naive(p).ok());
        }
        bond_dates(proto).0.and_then(|p| local_date_proto_to_naive(p).ok())
    }

    /// `bond_details.maturity_date`, the Rust equivalent of Java's
    /// `Security.getField(MATURITY_DATE)`. `None` when unset or invalid:
    /// never a placeholder such as 2999-12-31 (LM-441).
    pub fn maturity_date(&self) -> Option<NaiveDate> {
        self.ensure_hydrated();
        bond_dates(self.active()).1.and_then(|p| local_date_proto_to_naive(p).ok())
    }

    /// `bond_details.callable`: true when the issuer may redeem the bond
    /// before maturity (LM-465). False when there are no bond details.
    pub fn callable(&self) -> bool {
        self.ensure_hydrated();
        self.active().bond_details.as_ref().is_some_and(|bd| bd.callable)
    }

    /// `bond_details.call_date`, the first date the issuer may redeem the
    /// bond at par. `None` when unset or invalid. It is not the maturity
    /// date: [`Self::maturity_date`] stays the legal final maturity (LM-465).
    /// The field is deprecated by LM-550 (use [`Self::call_schedule`]); this
    /// getter stays pass-through and never reads the schedule.
    #[allow(deprecated)]
    pub fn call_date(&self) -> Option<NaiveDate> {
        self.ensure_hydrated();
        self.active()
            .bond_details
            .as_ref()
            .and_then(|bd| bd.call_date.clone())
            .and_then(|p| local_date_proto_to_naive(p).ok())
    }

    /// `bond_details.call_schedule` (LM-550), in stored order. Empty when
    /// there are no bond details or no entries. Never derived from
    /// `call_date`.
    pub fn call_schedule(&self) -> Vec<CallScheduleEntry> {
        self.ensure_hydrated();
        self.active()
            .bond_details
            .as_ref()
            .map(|bd| bd.call_schedule.iter().map(CallScheduleEntry::from).collect())
            .unwrap_or_default()
    }

    /// Replaces `bond_details.call_schedule` with `entries`, in the given
    /// order; an empty slice clears it. Creates `bond_details` if missing.
    /// Does not sort, validate or touch `call_date`. On a link wrapper it
    /// returns `Error::Validation` naming `bond_details.call_schedule`: the
    /// accessors read the resolved proto, so a write to the link would be
    /// lost.
    pub fn set_call_schedule(&mut self, entries: &[CallScheduleEntry]) -> Result<(), Error> {
        if self.proto.is_link {
            return Err(Error::Validation(vec![FieldViolationProto {
                field: "bond_details.call_schedule".to_string(),
                object_id: object_id_of(self.proto.uuid.as_ref()),
                message: "cannot set the call schedule on a link-mode security; \
                          set it on the full security"
                    .to_string(),
                code: String::new(),
            }]));
        }
        self.proto
            .bond_details
            .get_or_insert_with(Default::default)
            .call_schedule = entries.iter().map(CallScheduleEntry::to_proto).collect();
        Ok(())
    }

    /// The bond's day-count convention: `bond_details.day_count` when set
    /// (`UNKNOWN_DAY_COUNT` counts as unset), else the product default from
    /// hierarchy.json `default_day_count`, else `UnknownDayCount`. Never
    /// guesses a convention (LM-498, docs/adr/day_count_convention.md). `Err`
    /// only on a broken shipped registry.
    pub fn day_count(&self) -> Result<DayCountConventionProto, ProductInputError> {
        self.ensure_hydrated();
        resolve_day_count(self.active())
    }

    /// Time-based soft-delete check. A Security is considered deleted iff
    /// it carries a non-`None` `valid_to` that has already elapsed at
    /// `as_of`. A future-dated `valid_to` means the row is still live
    /// today and becomes deleted automatically when `as_of` catches up.
    /// A `None` `valid_to` is always active.
    ///
    /// Canonical soft-delete check across the platform — the predecessor
    /// `SecurityProto.deleted_at` field has been removed (tag 15
    /// reserved). See `/specs/soft-delete-validto-collapse.md`
    /// (FinTekkers/second-brain#316).
    pub fn is_deleted(&self, as_of: DateTime<Utc>) -> bool {
        match self.proto.valid_to.as_ref() {
            None => false,
            Some(ts) => {
                let wrapper = LocalTimestampWrapper::new(ts.clone());
                let valid_to: DateTime<Utc> = (&wrapper).into();
                valid_to < as_of
            }
        }
    }

    /// Convenience: `is_deleted(Utc::now())`.
    pub fn is_deleted_now(&self) -> bool {
        self.is_deleted(Utc::now())
    }
}

// ---------- Security metrics (LM-485) ----------

use crate::fintekkers::models::security::SecurityMetricTypeProto;
use crate::fintekkers::wrappers::models::security_metric::{MetricResult, MetricSeries, SecurityMetricError};
use crate::fintekkers::wrappers::services::security_metric::SecurityMetricService;

/// The metric accessors of one security against one
/// [`SecurityMetricService`]; see [`SecurityWrapper::metrics_with`].
/// Holds only the security's UUID (or why it has none), never the proto.
pub struct SecurityMetrics<'a> {
    uuid: Result<Uuid, SecurityMetricError>,
    service: &'a SecurityMetricService,
}

impl SecurityMetrics<'_> {
    /// The latest value of `metric` on or before `on` (default: today), or
    /// `None` when unknown (never 0).
    pub async fn get_metric(
        &self,
        metric: SecurityMetricTypeProto,
        on: Option<NaiveDate>,
    ) -> Result<Option<MetricResult>, SecurityMetricError> {
        let uuid = self.uuid.clone()?;
        self.service.get_one(metric, uuid, on).await
    }

    /// Every point of `metric` from `from` to `to` (default: today).
    pub async fn get_metric_history(
        &self,
        metric: SecurityMetricTypeProto,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        let uuid = self.uuid.clone()?;
        self.service.get_history(metric, uuid, from, to).await
    }

    pub async fn shares_outstanding(&self, on: Option<NaiveDate>) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.get_metric(SecurityMetricTypeProto::SharesOutstanding, on).await
    }

    pub async fn nav_per_share(&self, on: Option<NaiveDate>) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.get_metric(SecurityMetricTypeProto::NavPerShare, on).await
    }

    pub async fn total_net_assets(&self, on: Option<NaiveDate>) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.get_metric(SecurityMetricTypeProto::TotalNetAssets, on).await
    }

    pub async fn shares_outstanding_history(
        &self,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.get_metric_history(SecurityMetricTypeProto::SharesOutstanding, from, to).await
    }

    pub async fn nav_per_share_history(
        &self,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.get_metric_history(SecurityMetricTypeProto::NavPerShare, from, to).await
    }

    pub async fn total_net_assets_history(
        &self,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.get_metric_history(SecurityMetricTypeProto::TotalNetAssets, from, to).await
    }
}

/// Security metrics (LM-485). The methods without `_with` use
/// [`SecurityMetricService::default_instance`]; `metrics_with`,
/// `get_metric_with` and `get_metric_history_with` take an explicit
/// service. Only the UUID is used: a link-mode security is never hydrated.
impl SecurityWrapper {
    /// The security's UUID, or `MissingSecurityId`.
    fn metric_uuid(&self) -> Result<Uuid, SecurityMetricError> {
        let Some(raw) = self.proto.uuid.as_ref() else {
            return Err(SecurityMetricError::MissingSecurityId);
        };
        match crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil::try_deserialize_uuid(raw) {
            Ok(Some(uuid)) => Ok(uuid),
            Ok(None) => Err(SecurityMetricError::MissingSecurityId),
            Err(e) => Err(SecurityMetricError::InvalidInput(format!("security UUID is malformed: {}", e))),
        }
    }

    /// The metric accessors of this security against `service`.
    pub fn metrics_with<'a>(&self, service: &'a SecurityMetricService) -> SecurityMetrics<'a> {
        SecurityMetrics { uuid: self.metric_uuid(), service }
    }

    pub async fn get_metric_with(
        &self,
        service: &SecurityMetricService,
        metric: SecurityMetricTypeProto,
        on: Option<NaiveDate>,
    ) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.metrics_with(service).get_metric(metric, on).await
    }

    pub async fn get_metric_history_with(
        &self,
        service: &SecurityMetricService,
        metric: SecurityMetricTypeProto,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.metrics_with(service).get_metric_history(metric, from, to).await
    }

    /// The latest value of `metric` on or before `on` (default: today), or
    /// `None` when unknown (never 0). `MissingSecurityId` when the security
    /// has no UUID.
    pub async fn get_metric(
        &self,
        metric: SecurityMetricTypeProto,
        on: Option<NaiveDate>,
    ) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.metric_uuid()?;
        let service = SecurityMetricService::default_instance()?;
        self.get_metric_with(&service, metric, on).await
    }

    /// Every point of `metric` from `from` to `to` (default: today).
    pub async fn get_metric_history(
        &self,
        metric: SecurityMetricTypeProto,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.metric_uuid()?;
        let service = SecurityMetricService::default_instance()?;
        self.get_metric_history_with(&service, metric, from, to).await
    }

    pub async fn shares_outstanding(&self, on: Option<NaiveDate>) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.get_metric(SecurityMetricTypeProto::SharesOutstanding, on).await
    }

    pub async fn nav_per_share(&self, on: Option<NaiveDate>) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.get_metric(SecurityMetricTypeProto::NavPerShare, on).await
    }

    pub async fn total_net_assets(&self, on: Option<NaiveDate>) -> Result<Option<MetricResult>, SecurityMetricError> {
        self.get_metric(SecurityMetricTypeProto::TotalNetAssets, on).await
    }

    pub async fn shares_outstanding_history(
        &self,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.get_metric_history(SecurityMetricTypeProto::SharesOutstanding, from, to).await
    }

    pub async fn nav_per_share_history(
        &self,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.get_metric_history(SecurityMetricTypeProto::NavPerShare, from, to).await
    }

    pub async fn total_net_assets_history(
        &self,
        from: NaiveDate,
        to: Option<NaiveDate>,
    ) -> Result<MetricSeries, SecurityMetricError> {
        self.get_metric_history(SecurityMetricTypeProto::TotalNetAssets, from, to).await
    }
}

fn uuid_proto_from(uuid: Uuid) -> UuidProto {
    UuidProto { raw_uuid: uuid.as_bytes().to_vec() }
}

/// Build a SecurityProto link reference (is_link=true) with the given uuid and
/// as_of populated. Use this whenever you embed a Security inside another
/// message that itself carries an as_of (Position, Transaction, Price, etc.) —
/// the link MUST carry the same as_of as the parent so the resolver hydrates
/// the correct point-in-time vintage. See docs/adr/is_link_pattern.md.
///
/// `as_of` is required; for the rare "always-latest" case use
/// [`link_of_latest`].
pub fn link_of(uuid: Uuid, as_of: LocalTimestampProto) -> SecurityProto {
    object_types::stamp_own(SecurityProto {
        is_link: true,
        uuid: Some(uuid_proto_from(uuid)),
        as_of: Some(as_of),
        ..Default::default()
    })
}

/// Build a SecurityProto link reference (is_link=true) with only uuid set.
/// Resolution returns the latest version of the record. Explicit escape hatch
/// for floats — most callers should prefer [`link_of`].
pub fn link_of_latest(uuid: Uuid) -> SecurityProto {
    object_types::stamp_own(SecurityProto {
        is_link: true,
        uuid: Some(uuid_proto_from(uuid)),
        ..Default::default()
    })
}

/// Field path of the TBILL coupon rule's violation.
pub const COUPON_RATE: &str = "bond_details.coupon_rate";
/// Field paths of the call-term rules' violations (LM-552).
pub const CALLABLE: &str = "bond_details.callable";
pub const CALL_DATE: &str = "bond_details.call_date";
pub const CALL_SCHEDULE: &str = "bond_details.call_schedule";

/// The path of one call schedule entry's field, e.g.
/// `bond_details.call_schedule[1].start_date`.
pub fn call_schedule_field(index: usize, leaf: &str) -> String {
    format!("{CALL_SCHEDULE}[{index}].{leaf}")
}

/// Security input rules: Rust counterpart of Java's `SecurityRules.validate`
/// (docs/adr/typed-input-errors.md). Returns every field-level violation, or
/// an empty Vec when valid. A link security returns an empty Vec: hydrate it
/// first. Holds the TBILL coupon rule (LM-258) and the call-term rules
/// (LM-552, docs/adr/call_schedule_validation.md), and the option rules
/// (LM-685, docs/adr/option_contract.md); LM-255d adds the bond
/// rules Java already has. `SecurityWrapper::new` does not call this, so stored
/// rows that break a rule still load; writers call it before saving.
pub fn validate_security(proto: &SecurityProto) -> Vec<FieldViolationProto> {
    if proto.is_link {
        return Vec::new();
    }
    let id = object_id_of(proto.uuid.as_ref());
    tbill_coupon_violation(proto, id.as_ref())
        .into_iter()
        .chain(call_term_violations(proto, id.as_ref()))
        .chain(option_rules::option_violations(proto, id.as_ref()))
        .collect()
}

/// `Err(Error::Validation(..))` carrying every violation if
/// [`validate_security`] finds any.
pub fn require_valid_security(proto: &SecurityProto) -> Result<(), Error> {
    let violations = validate_security(proto);
    if violations.is_empty() {
        Ok(())
    } else {
        Err(Error::Validation(violations))
    }
}

/// A TBILL pays no coupon, so coupon_rate must be unset or 0. Uses the
/// explicit product_type only. Units are not checked. A value that does not
/// parse is skipped.
fn tbill_coupon_violation(proto: &SecurityProto, id: Option<&UuidProto>) -> Option<FieldViolationProto> {
    if proto.product_type != ProductTypeProto::Tbill as i32 {
        return None;
    }
    let raw = proto.bond_details.as_ref()?.coupon_rate.as_ref()?;
    // Unset (both forms empty) and unparseable values are skipped.
    let coupon = decimal::decode_decimal(raw).ok()?;
    if coupon.is_zero() {
        return None;
    }
    Some(FieldViolationProto {
        field: COUPON_RATE.to_string(),
        object_id: id.cloned(),
        message: format!("coupon_rate must be null or 0 for a TBILL: coupon_rate={}", coupon),
        code: String::new(),
    })
}

/// LM-552 call-term rules, the same in all four languages. Unset or invalid
/// dates are skipped. A callable bond with no schedule, or with only
/// call_date, is valid.
fn call_term_violations(proto: &SecurityProto, id: Option<&UuidProto>) -> Vec<FieldViolationProto> {
    let mut out = Vec::new();
    let Some(bond) = proto.bond_details.as_ref() else {
        return out;
    };
    let violation = |field: String, message: String| FieldViolationProto {
        field,
        object_id: id.cloned(),
        message,
        code: String::new(),
    };

    // R1: a schedule needs callable.
    if !bond.call_schedule.is_empty() && !bond.callable {
        out.push(violation(CALLABLE.to_string(), "callable must be true when call_schedule is set".to_string()));
    }

    let maturity = bond.maturity_date.as_ref().and_then(rule_date);
    let mut previous: Option<NaiveDate> = None;
    let mut first_par_call: Option<NaiveDate> = None;
    for (i, entry) in bond.call_schedule.iter().enumerate() {
        let start = entry.start_date.as_ref().and_then(rule_date);
        if let Some(start) = start {
            // R2: entries sorted, strictly ascending start_date.
            if let Some(previous) = previous.filter(|p| start <= *p) {
                out.push(violation(
                    call_schedule_field(i, "start_date"),
                    format!("start_date must be after the previous entry's: start_date={start}, previous={previous}"),
                ));
            }
            // R3: every entry falls before maturity_date.
            if let Some(maturity) = maturity.filter(|m| start >= *m) {
                out.push(violation(
                    call_schedule_field(i, "start_date"),
                    format!("start_date must be before maturity_date: start_date={start}, maturity={maturity}"),
                ));
            }
        }
        // R4: a MAKE_WHOLE entry has a spread (zero counts as set).
        if entry.r#type == CallTypeProto::MakeWhole as i32
            && entry.make_whole_spread_bps.as_ref().is_none_or(decimal::is_unset_decimal)
        {
            out.push(violation(
                call_schedule_field(i, "make_whole_spread_bps"),
                "make_whole_spread_bps is required for a MAKE_WHOLE entry".to_string(),
            ));
        }
        if entry.r#type == CallTypeProto::ParCall as i32 {
            if let Some(start) = start.filter(|s| first_par_call.is_none_or(|f| s < &f)) {
                first_par_call = Some(start);
            }
        }
        previous = start;
    }

    // R5: call_date equals the earliest PAR_CALL start_date, when both are set.
    #[allow(deprecated)] // LM-550: call_date is deprecated; R5 checks it against the schedule.
    let call_date = bond.call_date.as_ref().and_then(rule_date);
    if let (Some(call_date), Some(first)) = (call_date, first_par_call) {
        if call_date != first {
            out.push(violation(
                CALL_DATE.to_string(),
                format!("call_date must equal the first PAR_CALL start_date: call_date={call_date}, first PAR_CALL={first}"),
            ));
        }
    }
    out
}

/// The date, or `None` when it is unset or invalid: month 13, or a year
/// outside 1-9999 (Python's date range, so all four languages agree).
fn rule_date(d: &LocalDateProto) -> Option<NaiveDate> {
    if !(1..=9999).contains(&d.year) {
        return None;
    }
    NaiveDate::from_ymd_opt(d.year as i32, d.month, d.day)
}

raw_data_model_object_trait!(SecurityWrapper);

impl PartialEq for SecurityWrapper {
    fn eq(&self, other: &Self) -> bool {
        self.proto.uuid.as_ref() == other.proto.uuid.as_ref()
    }
}
impl Eq for SecurityWrapper {}

pub struct SecurityProtoBuilder {
    as_of: LocalTimestampWrapper,
    valid_from: LocalTimestampWrapper,
    valid_to: Option<LocalTimestampWrapper>,

    is_link: bool,

    uuid: UUIDWrapper,
    product_type: ProductTypeProto,
    asset_class: String,
    issuer_name: String,
    settlement_currency: String,
}

impl SecurityProtoBuilder {
    pub fn new() -> Self {
        Self {
            as_of: LocalTimestampWrapper::now(),
            valid_from: LocalTimestampWrapper::now(),
            valid_to: None,
            is_link: false,
            uuid: UUIDWrapper::new_random(),
            product_type: ProductTypeProto::ProductTypeUnknown,
            asset_class: "Unknown".to_string(),
            issuer_name: "Unknown Issue".to_string(),
            settlement_currency: String::new(),
        }
    }

    pub fn as_of(mut self, as_of: LocalTimestampWrapper) -> Self {
        self.as_of = as_of.into();
        self
    }

    pub fn valid_from(mut self, valid_from: LocalTimestampWrapper) -> Self {
        self.valid_from = valid_from.into();
        self
    }

    pub fn valid_to(mut self, valid_to: LocalTimestampWrapper) -> Self {
        self.valid_to = valid_to.into();
        self
    }

    pub fn is_link(mut self, is_link: bool) -> Self {
        self.is_link = is_link;
        self
    }

    pub fn uuid(mut self, uuid: UUIDWrapper) -> Self {
        self.uuid = uuid;
        self
    }

    pub fn product_type(mut self, product_type: ProductTypeProto) -> Self {
        self.product_type = product_type;
        self
    }

    pub fn asset_class(mut self, asset_class: String) -> Self {
        self.asset_class = asset_class;
        self
    }

    pub fn issuer_name(mut self, issuer_name: String) -> Self {
        self.issuer_name = issuer_name;
        self
    }

    pub fn settlement_currency(mut self, settlement_currency: String) -> Self {
        self.settlement_currency = settlement_currency;
        self
    }

    pub fn build(self) -> Result<SecurityProto, Error> {
        let valid_to = match self.valid_to {
            Some(..) => Some(self.valid_to.unwrap().proto),
            None => None,
        };

        let proto = SecurityProto {
            as_of: Some(self.as_of.into()),
            valid_from: Some(self.valid_from.into()),
            valid_to,

            is_link: self.is_link,

            uuid: Some(self.uuid.into()),
            product_type: self.product_type.into(),
            instrument_type: 0,
            legs: vec![],
            asset_class: self.asset_class,
            issuer_name: self.issuer_name,
            // The settlement currency's code lives in CashDetailsProto on the
            // non_bond_details oneof.
            settlement_currency: if self.settlement_currency.is_empty() {
                None
            } else {
                use crate::fintekkers::models::security::{CashDetailsProto};
                use crate::fintekkers::models::security::security_proto::NonBondDetails;
                Some(Box::new(object_types::stamp_own(SecurityProto {
                    uuid: Some(UUIDWrapper::new_random().into()),
                    product_type: ProductTypeProto::Currency.into(),
                    non_bond_details: Some(NonBondDetails::CashDetails(CashDetailsProto {
                        cash_id: self.settlement_currency,
                    })),
                    ..Default::default()
                })))
            },

            quantity_type: 0,
            description: "".to_string(),
            identifiers: vec![],

            bond_details: None,
            tips_extension: None,
            frn_extension: None,
            mbs_extension: None,
            non_bond_details: None,
            ..Default::default()
        };
        Ok(object_types::stamp(proto, ObjectTypeProto::ObjectTypeSecurity))
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use crate::fintekkers::models::security::security_proto::NonBondDetails;
    use crate::fintekkers::models::security::{
        BondDetailsProto, TipsExtensionProto, FrnExtensionProto,
        IndexDetailsProto, CashDetailsProto, EquityDetailsProto,
        CouponTypeProto, CouponFrequencyProto,
    };
    use crate::fintekkers::models::security::index::IndexTypeProto;
    use crate::fintekkers::models::util::DecimalValueProto;
    use crate::fintekkers::models::util::LocalDateProto;
    use crate::fintekkers::wrappers::models::utils::decimal::decode_decimal;

    /// The decimal for `value`; an empty string is a set but empty decimal.
    fn decimal(value: &str) -> Option<DecimalValueProto> {
        if value.is_empty() {
            return Some(DecimalValueProto::default());
        }
        Some(crate::fintekkers::wrappers::models::utils::decimal::decimal_proto_str(value))
    }

    fn date(year: u32, month: u32, day: u32) -> Option<LocalDateProto> {
        Some(LocalDateProto { year, month, day })
    }

    fn round_trip(proto: &SecurityProto) -> SecurityProto {
        let bytes = proto.encode_to_vec();
        SecurityProto::decode(bytes.as_slice()).unwrap()
    }

    #[test]
    fn test_proto_to_date() {
        let result = SecurityProtoBuilder::new()
            .settlement_currency("CAD".to_string())
            .asset_class("Asset Class".to_string())
            .build()
            .unwrap();

        assert!(result.asset_class.contains("Asset"));
    }

    fn cash_id_of(currency: &SecurityProto) -> &str {
        // Cash currency code lives in CashDetailsProto on the non_bond_details oneof.
        match currency.non_bond_details.as_ref() {
            Some(NonBondDetails::CashDetails(cd)) => &cd.cash_id,
            _ => "",
        }
    }

    #[test]
    fn test_settlement_currency_passed_through() {
        let result = SecurityProtoBuilder::new()
            .settlement_currency("USD".to_string())
            .build()
            .unwrap();

        let currency = result.settlement_currency.expect("settlement_currency should be Some");
        assert_eq!(currency.product_type, ProductTypeProto::Currency as i32);
        assert_eq!(cash_id_of(&currency), "USD");
    }

    #[test]
    fn test_settlement_currency_none_when_empty() {
        let result = SecurityProtoBuilder::new()
            .build()
            .unwrap();

        assert!(result.settlement_currency.is_none());
    }

    #[test]
    fn test_settlement_currency_round_trip() {
        let result = SecurityProtoBuilder::new()
            .settlement_currency("BTC".to_string())
            .build()
            .unwrap();

        let parsed = round_trip(&result);
        let currency = parsed.settlement_currency.expect("settlement_currency should survive round-trip");
        assert_eq!(currency.product_type, ProductTypeProto::Currency as i32);
        assert_eq!(cash_id_of(&currency), "BTC");
        assert!(currency.uuid.is_some(), "uuid should survive round-trip");
    }

    #[test]
    fn test_bond_details_round_trip() {
        let proto = SecurityProto {
            product_type: ProductTypeProto::TreasuryNote as i32,
            asset_class: "Fixed Income".to_string(),
            bond_details: Some(BondDetailsProto {
                coupon_rate: decimal("5.0"),
                coupon_type: CouponTypeProto::Fixed as i32,
                coupon_frequency: CouponFrequencyProto::Semiannually as i32,
                face_value: decimal("1000"),
                issue_date: date(2020, 1, 15),
                dated_date: date(2020, 1, 15),
                maturity_date: date(2030, 1, 15),
                issuance_info: vec![],
                callable: false,
                #[allow(deprecated)] // LM-550: call_date is deprecated; still listed so the literal stays exhaustive.
                call_date: None,
                day_count: None,
                call_schedule: Vec::new(),
            }),
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        let bond = parsed.bond_details.expect("bond_details must round-trip");
        assert_eq!(decode_decimal(bond.coupon_rate.as_ref().unwrap()).unwrap().to_string(), "5.0");
        assert_eq!(bond.coupon_type, CouponTypeProto::Fixed as i32);
        assert_eq!(bond.maturity_date.as_ref().unwrap().year, 2030);
        assert_eq!(decode_decimal(bond.face_value.as_ref().unwrap()).unwrap().to_string(), "1000");
        assert!(parsed.tips_extension.is_none(), "non-TIPS must not populate tips_extension");
        assert!(parsed.frn_extension.is_none(), "non-FRN must not populate frn_extension");
    }

    #[test]
    fn test_tips_round_trip_uses_bond_details_plus_tips_extension() {
        // TIPS carries shared bond fields in bond_details AND TIPS-specific
        // extras in tips_extension. Both co-exist.
        let proto = SecurityProto {
            product_type: ProductTypeProto::Tips as i32,
            bond_details: Some(BondDetailsProto {
                coupon_rate: decimal("0.625"),
                coupon_type: CouponTypeProto::Fixed as i32,
                coupon_frequency: CouponFrequencyProto::Semiannually as i32,
                face_value: decimal("1000"),
                issue_date: None,
                dated_date: None,
                maturity_date: date(2030, 1, 15),
                issuance_info: vec![],
                callable: false,
                #[allow(deprecated)] // LM-550: call_date is deprecated; still listed so the literal stays exhaustive.
                call_date: None,
                day_count: None,
                call_schedule: Vec::new(),
            }),
            tips_extension: Some(TipsExtensionProto {
                base_cpi: decimal("256.394"),
                index_date: date(2020, 1, 1),
                inflation_index_type: IndexTypeProto::CpiU as i32,
            }),
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        let bond = parsed.bond_details.expect("bond_details must round-trip on TIPS");
        assert_eq!(decode_decimal(bond.coupon_rate.as_ref().unwrap()).unwrap().to_string(), "0.625");
        let tips = parsed.tips_extension.expect("tips_extension must round-trip");
        assert_eq!(decode_decimal(tips.base_cpi.as_ref().unwrap()).unwrap().to_string(), "256.394");
        assert_eq!(tips.inflation_index_type, IndexTypeProto::CpiU as i32);
        assert!(parsed.frn_extension.is_none());
    }

    #[test]
    fn test_frn_round_trip_uses_bond_details_plus_frn_extension() {
        let proto = SecurityProto {
            product_type: ProductTypeProto::TreasuryFrn as i32,
            bond_details: Some(BondDetailsProto {
                coupon_rate: None,
                coupon_type: CouponTypeProto::Float as i32,
                coupon_frequency: CouponFrequencyProto::Quarterly as i32,
                face_value: decimal("100"),
                issue_date: None,
                dated_date: None,
                maturity_date: date(2028, 1, 15),
                issuance_info: vec![],
                callable: false,
                #[allow(deprecated)] // LM-550: call_date is deprecated; still listed so the literal stays exhaustive.
                call_date: None,
                day_count: None,
                call_schedule: Vec::new(),
            }),
            frn_extension: Some(FrnExtensionProto {
                spread: decimal("50"),
                reference_rate_index: IndexTypeProto::TBill13Week as i32,
                reset_frequency: CouponFrequencyProto::Quarterly as i32,
            }),
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        let bond = parsed.bond_details.expect("bond_details must round-trip on FRN");
        assert_eq!(bond.maturity_date.as_ref().unwrap().year, 2028);
        let frn = parsed.frn_extension.expect("frn_extension must round-trip");
        assert_eq!(decode_decimal(frn.spread.as_ref().unwrap()).unwrap().to_string(), "50");
        assert_eq!(frn.reference_rate_index, IndexTypeProto::TBill13Week as i32);
        assert_eq!(frn.reset_frequency, CouponFrequencyProto::Quarterly as i32);
        assert!(parsed.tips_extension.is_none());
    }

    #[test]
    fn test_non_bond_details_index_round_trip() {
        let proto = SecurityProto {
            product_type: ProductTypeProto::EquityIndex as i32,
            non_bond_details: Some(NonBondDetails::IndexDetails(IndexDetailsProto {
                index_type: IndexTypeProto::CpiU as i32,
                constituents: vec![],
            })),
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        match &parsed.non_bond_details {
            Some(NonBondDetails::IndexDetails(idx)) => {
                assert_eq!(idx.index_type, IndexTypeProto::CpiU as i32);
            }
            other => panic!("Expected IndexDetails, got {:?}", other),
        }
        assert!(parsed.bond_details.is_none(), "non-bond must not populate bond_details");
    }

    #[test]
    fn test_non_bond_details_cash_round_trip() {
        let proto = SecurityProto {
            product_type: ProductTypeProto::Currency as i32,
            non_bond_details: Some(NonBondDetails::CashDetails(CashDetailsProto {
                cash_id: "USD".to_string(),
            })),
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        match &parsed.non_bond_details {
            Some(NonBondDetails::CashDetails(cash)) => {
                assert_eq!(cash.cash_id, "USD");
            }
            other => panic!("Expected CashDetails, got {:?}", other),
        }
    }

    #[test]
    fn test_non_bond_details_equity_round_trip() {
        let proto = SecurityProto {
            product_type: ProductTypeProto::CommonStock as i32,
            non_bond_details: Some(NonBondDetails::EquityDetails(EquityDetailsProto::default())),
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        match &parsed.non_bond_details {
            Some(NonBondDetails::EquityDetails(_)) => {}
            other => panic!("Expected EquityDetails, got {:?}", other),
        }
    }

    #[test]
    fn test_no_structured_set_returns_none() {
        // Sanity: a SecurityProto with no product_details populated round-trips
        // with bond_details / extensions / non_bond_details all None.
        let proto = SecurityProto {
            product_type: ProductTypeProto::TreasuryNote as i32,
            ..Default::default()
        };

        let parsed = round_trip(&proto);
        assert!(parsed.bond_details.is_none());
        assert!(parsed.tips_extension.is_none());
        assert!(parsed.frn_extension.is_none());
        assert!(parsed.non_bond_details.is_none());
    }

    #[test]
    fn test_get_valid_from_reads_proto() {
        use crate::fintekkers::models::util::LocalTimestampProto;
        use prost_types::Timestamp;

        let ts = LocalTimestampProto {
            timestamp: Some(Timestamp { seconds: 1_000_000, nanos: 0 }),
            time_zone: "UTC".to_string(),
        };
        let proto = SecurityProtoBuilder::new()
            .valid_from(LocalTimestampWrapper::new(ts.clone()))
            .build()
            .unwrap();
        let wrapper = SecurityWrapper::new(proto);

        let valid_from = wrapper.get_valid_from();
        let from_seconds = valid_from.proto.timestamp.as_ref().unwrap().seconds;
        assert_eq!(from_seconds, 1_000_000);
    }

    #[test]
    fn test_get_valid_to_returns_none_when_unset() {
        let proto = SecurityProtoBuilder::new().build().unwrap();
        let wrapper = SecurityWrapper::new(proto);

        assert!(wrapper.get_valid_to().is_none());
    }

    #[test]
    fn test_get_valid_to_reads_proto_when_set() {
        use crate::fintekkers::models::util::LocalTimestampProto;
        use prost_types::Timestamp;

        let ts = LocalTimestampProto {
            timestamp: Some(Timestamp { seconds: 2_000_000, nanos: 0 }),
            time_zone: "America/New_York".to_string(),
        };
        let proto = SecurityProtoBuilder::new()
            .valid_to(LocalTimestampWrapper::new(ts.clone()))
            .build()
            .unwrap();
        let wrapper = SecurityWrapper::new(proto);

        let valid_to = wrapper.get_valid_to();
        assert!(valid_to.is_some());
        let to_seconds = valid_to.unwrap().proto.timestamp.as_ref().unwrap().seconds;
        assert_eq!(to_seconds, 2_000_000);
    }

    // ---- Phase A (second-brain#316): canonical soft-delete check ----
    // SecurityProto.deleted_at is removed (tag 15 reserved); the time-based
    // is_deleted(as_of) check on valid_to is the single source of truth.

    fn ts_at(seconds: i64) -> LocalTimestampWrapper {
        use crate::fintekkers::models::util::LocalTimestampProto;
        use prost_types::Timestamp;
        LocalTimestampWrapper::new(LocalTimestampProto {
            timestamp: Some(Timestamp { seconds, nanos: 0 }),
            time_zone: "UTC".to_string(),
        })
    }

    #[test]
    fn is_deleted_null_valid_to_returns_false() {
        let proto = SecurityProtoBuilder::new().build().unwrap();
        let wrapper = SecurityWrapper::new(proto);
        assert!(!wrapper.is_deleted(Utc::now()));
        assert!(!wrapper.is_deleted_now());
    }

    #[test]
    fn is_deleted_past_valid_to_returns_true() {
        let proto = SecurityProtoBuilder::new()
            .valid_to(ts_at(1_000_000_000)) // 2001-09-09
            .build()
            .unwrap();
        let wrapper = SecurityWrapper::new(proto);
        assert!(wrapper.is_deleted_now());
    }

    #[test]
    fn is_deleted_future_valid_to_returns_false() {
        let future_seconds = Utc::now().timestamp() + 86_400; // tomorrow
        let proto = SecurityProtoBuilder::new()
            .valid_to(ts_at(future_seconds))
            .build()
            .unwrap();
        let wrapper = SecurityWrapper::new(proto);
        assert!(!wrapper.is_deleted_now());

        // Becomes deleted once as_of catches up.
        let later = Utc::now() + chrono::Duration::seconds(86_401);
        assert!(wrapper.is_deleted(later));
    }

    #[test]
    fn is_deleted_as_of_switches_answer() {
        use chrono::TimeZone;
        // valid_to = 2026-01-01 UTC
        let cutoff_seconds = Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap().timestamp();
        let proto = SecurityProtoBuilder::new()
            .valid_to(ts_at(cutoff_seconds))
            .build()
            .unwrap();
        let wrapper = SecurityWrapper::new(proto);

        let earlier = Utc.with_ymd_and_hms(2025, 6, 1, 0, 0, 0).unwrap();
        let later = Utc.with_ymd_and_hms(2026, 6, 1, 0, 0, 0).unwrap();
        assert!(!wrapper.is_deleted(earlier));
        assert!(wrapper.is_deleted(later));
    }

    #[test]
    fn legacy_deleted_at_bytes_are_silently_dropped_on_parse() {
        // Hand-craft a SecurityProto with a tag-15 LocalTimestampProto field
        // (the now-removed `deleted_at`). proto3 must ignore unknown fields;
        // the reserved tag drops the value without error. See spec §4.2.
        let base = SecurityProtoBuilder::new().build().unwrap();
        let mut bytes = base.encode_to_vec();

        // Inner google.protobuf.Timestamp { seconds: 1700000000 }:
        //   key = (1<<3)|0 = 0x08
        let mut inner_ts: Vec<u8> = vec![0x08];
        let mut value: u64 = 1_700_000_000;
        while value >= 0x80 {
            inner_ts.push(((value & 0x7F) | 0x80) as u8);
            value >>= 7;
        }
        inner_ts.push(value as u8);

        // LocalTimestampProto { timestamp: <Timestamp> } (field 1, len-delim).
        let mut outer: Vec<u8> = vec![0x0A, inner_ts.len() as u8];
        outer.extend_from_slice(&inner_ts);

        // SecurityProto.deleted_at (field 15, len-delim):
        //   key = (15<<3)|2 = 0x7A
        bytes.push(0x7A);
        bytes.push(outer.len() as u8);
        bytes.extend_from_slice(&outer);

        // Reparse — must succeed; the legacy field is silently dropped.
        let reparsed = SecurityProto::decode(bytes.as_slice())
            .expect("proto3 must accept and drop the reserved tag 15");

        // valid_to should remain unpopulated (deleted_at must NOT be
        // silently mapped onto another field).
        assert!(reparsed.valid_to.is_none());
    }

    // ---- Lazy hydrate (FinTekkers/second-brain — lazy-link-hydration ADR) ----

    fn make_as_of(seconds: i64) -> LocalTimestampProto {
        use prost_types::Timestamp;
        LocalTimestampProto {
            timestamp: Some(Timestamp { seconds, nanos: 0 }),
            time_zone: "UTC".to_string(),
        }
    }

    fn make_full_proto(uuid: Uuid, as_of: LocalTimestampProto, issuer: &str) -> SecurityProto {
        SecurityProto {
            uuid: Some(uuid_proto_from(uuid)),
            as_of: Some(as_of),
            issuer_name: issuer.into(),
            asset_class: "Equity".into(),
            ..Default::default()
        }
    }

    // ---- A. Hydration on accessors ----

    #[test]
    fn lazy_a_link_safe_accessors_do_not_hydrate() {
        // Empty cache; is_link / uuid_wrapper must work without panicking.
        let uuid = Uuid::new_v4();
        let proto = link_of(uuid, make_as_of(0));
        let wrapper = SecurityWrapper::new(proto);
        assert!(wrapper.is_link());
        assert_eq!(wrapper.uuid_wrapper().as_uuid(), uuid);
    }

    #[test]
    fn lazy_a_field_accessor_hydrates_from_cache() {
        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_000);
        let resolved = make_full_proto(uuid, as_of.clone(), "ACME-resolved");
        link_cache::security().put(uuid, resolved, Some(as_of.clone()));

        let wrapper = SecurityWrapper::new(link_of(uuid, as_of));
        assert!(wrapper.is_link());
        assert_eq!(wrapper.issuer_name(), "ACME-resolved");
        assert_eq!(wrapper.asset_class(), "Equity");
        link_cache::security().evict(uuid);
    }

    // ---- B. Cache behavior ----

    #[test]
    fn lazy_b_ii_second_call_reuses_resolved_slot_after_cache_evict() {
        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_001);
        let resolved = make_full_proto(uuid, as_of.clone(), "stable");
        link_cache::security().put(uuid, resolved, Some(as_of.clone()));

        let wrapper = SecurityWrapper::new(link_of(uuid, as_of));
        assert_eq!(wrapper.issuer_name(), "stable");
        // Cache eviction must NOT affect a wrapper that already hydrated —
        // the resolved slot owns its own clone of the proto.
        link_cache::security().evict(uuid);
        assert_eq!(wrapper.asset_class(), "Equity");
    }

    #[test]
    fn lazy_b_iii_fresh_wrapper_same_uuid_as_of_hits_cache() {
        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_002);
        let resolved = make_full_proto(uuid, as_of.clone(), "shared");
        link_cache::security().put(uuid, resolved, Some(as_of.clone()));

        let a = SecurityWrapper::new(link_of(uuid, as_of.clone()));
        let b = SecurityWrapper::new(link_of(uuid, as_of));
        assert_eq!(a.issuer_name(), "shared");
        assert_eq!(b.issuer_name(), "shared");
        link_cache::security().evict(uuid);
    }

    // ---- C. asOf semantics — covered by link_cache unit tests
    //
    // Pre-#244 lazy_c verified that a cache miss on asOf-mismatch panics
    // with "LinkCache miss". Post-#244 the miss path falls back to the
    // fetcher, so the panic-shape assertion no longer holds in this
    // module. The underlying behavior (cache.get(uuid, T1) returns None
    // when only T2 is cached) is covered cleanly by the link_cache unit
    // tests in fintekkers::wrappers::util::link_cache::tests, which don't
    // touch the wrapper's global fetcher state and so can't race.

    // ---- D. Resolve failure ----
    //
    // The "no fetcher + cache miss" panic path is covered by the integration
    // test in tests/security_roundtrip_test.rs — that runs in a separate
    // process so the global fetcher slot is guaranteed empty. Replicating
    // it here would race against the lazy_e tests below which install a
    // fetcher in the shared lib-test process.

    // ---- E. Fetcher path (parity with Java/Python) ----

    use super::{set_security_fetcher, clear_security_fetcher};
    use crate::fintekkers::wrappers::util::link_resolver::LinkResolverError;
    use std::sync::{Arc, Mutex};
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// Single-threaded gate for the fetcher-path tests. Both lazy_e tests
    /// install global fetcher state; parallel execution would let one
    /// observe another's installed fetcher mid-flight. Acquire this mutex
    /// at the top of every test that touches `set_security_fetcher` so the
    /// fetcher group serializes against itself but still runs in parallel
    /// with unrelated tests.
    static FETCHER_TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn lazy_e_cache_miss_calls_fetcher_then_writes_through_then_error_panics() {
        // Two assertions in one test to avoid the global-fetcher-slot race
        // between parallel #[test] cases:
        //   1) successful fetcher: returns proto, populates cache, second
        //      read for same (uuid, as_of) hits cache (no second call).
        //   2) failing fetcher (NotFound): accessor read panics with
        //      'fetcher returned error', and the panic doesn't leak the
        //      fetcher into other tests (catch_unwind + RAII cleanup).
        //
        // Important: do NOT call link_cache::security().clear() — that
        // wipes other concurrent tests' entries and causes spurious
        // failures elsewhere. Use unique UUIDs (Uuid::new_v4 already does)
        // and evict only what this test puts.
        use std::panic;

        let _serialize = FETCHER_TEST_LOCK.lock().expect("test lock poisoned");

        // ---- Sub-assertion 1: happy path ----
        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_040);
        let resolved = make_full_proto(uuid, as_of.clone(), "FROM-FETCHER");
        let calls = Arc::new(AtomicUsize::new(0));
        let calls_inner = calls.clone();
        set_security_fetcher(Arc::new(move |_uuid, _as_of| {
            calls_inner.fetch_add(1, Ordering::SeqCst);
            Ok(resolved.clone())
        }));

        let wrapper = SecurityWrapper::new(link_of(uuid, as_of.clone()));
        assert_eq!(wrapper.issuer_name(), "FROM-FETCHER");
        assert_eq!(calls.load(Ordering::SeqCst), 1);

        let cached = link_cache::security().get(uuid, Some(&as_of));
        assert!(cached.is_some(), "fetcher must write-through to LinkCache");

        let wrapper2 = SecurityWrapper::new(link_of(uuid, as_of.clone()));
        assert_eq!(wrapper2.issuer_name(), "FROM-FETCHER");
        assert_eq!(
            calls.load(Ordering::SeqCst),
            1,
            "second read must hit cache, not refetch"
        );

        // ---- Sub-assertion 2: error path ----
        set_security_fetcher(Arc::new(|uuid, _as_of| {
            Err(LinkResolverError::NotFound {
                uuid,
                as_of_bucket: "latest".to_string(),
            })
        }));
        let err_uuid = Uuid::new_v4();
        let wrapper_err = SecurityWrapper::new(link_of(err_uuid, make_as_of(1_700_000_050)));
        let panic_result = panic::catch_unwind(panic::AssertUnwindSafe(|| {
            let _ = wrapper_err.issuer_name();
        }));
        assert!(panic_result.is_err(), "accessor read must panic on fetcher error");
        let panic_msg = panic_result
            .err()
            .and_then(|e| {
                e.downcast_ref::<String>().cloned().or_else(|| {
                    e.downcast_ref::<&str>().map(|s| s.to_string())
                })
            })
            .unwrap_or_default();
        assert!(
            panic_msg.contains("fetcher returned error"),
            "panic message should include 'fetcher returned error', got: {panic_msg}"
        );

        // Targeted cleanup: clear the fetcher (global) and evict only the
        // UUIDs this test put into the cache. Do not call clear() — other
        // concurrent tests have their own entries.
        clear_security_fetcher();
        link_cache::security().evict(uuid);
        link_cache::security().evict(err_uuid);
    }

    // ---------- LM-258: a TBILL has no coupon ----------

    const TBILL_ID: &str = "1f0e8a4c-58b1-4d0e-9a3c-7d2b6e5f4a10";

    /// A security of `product_type`; `coupon` None leaves coupon_rate unset.
    fn coupon_security(product_type: ProductTypeProto, coupon: Option<&str>) -> SecurityProto {
        SecurityProto {
            uuid: Some(uuid_proto_from(Uuid::parse_str(TBILL_ID).unwrap())),
            product_type: product_type as i32,
            bond_details: Some(BondDetailsProto {
                coupon_rate: coupon.and_then(decimal),
                face_value: decimal("1000"),
                ..Default::default()
            }),
            ..Default::default()
        }
    }

    fn assert_coupon_rejected(coupon: &str) {
        let proto = coupon_security(ProductTypeProto::Tbill, Some(coupon));
        let err = require_valid_security(&proto).expect_err("TBILL with a coupon must be rejected");
        assert!(matches!(err, Error::Validation(_)), "expected Error::Validation, got {:?}", err);
        let violations = err.violations();
        assert_eq!(violations.len(), 1);
        assert_eq!(violations[0].field, COUPON_RATE);
        assert_eq!(violations[0].field, "bond_details.coupon_rate");
        let object_id = violations[0].object_id.as_ref().expect("object_id must be set");
        assert_eq!(Uuid::from_slice(&object_id.raw_uuid).unwrap().to_string(), TBILL_ID);
        let message = err.to_string();
        assert!(message.contains(TBILL_ID), "message should name the security id: {message}");
        assert!(message.contains("coupon_rate"), "message should name coupon_rate: {message}");
        let status: tonic::Status = err.into();
        assert_eq!(status.code(), tonic::Code::InvalidArgument);
        assert!(status.message().contains(TBILL_ID));
    }

    #[test]
    fn tbill_with_coupon_six_is_rejected() {
        assert_coupon_rejected("6.0");
    }

    #[test]
    fn tbill_with_negative_coupon_is_rejected() {
        assert_coupon_rejected("-1.0");
    }

    #[test]
    fn tbill_with_no_coupon_message_is_accepted() {
        let proto = coupon_security(ProductTypeProto::Tbill, None);
        assert!(proto.bond_details.as_ref().unwrap().coupon_rate.is_none());
        assert!(validate_security(&proto).is_empty());
        assert!(require_valid_security(&proto).is_ok());
    }

    #[test]
    fn tbill_with_empty_coupon_value_is_accepted() {
        let proto = coupon_security(ProductTypeProto::Tbill, Some(""));
        assert!(proto.bond_details.as_ref().unwrap().coupon_rate.is_some());
        assert!(validate_security(&proto).is_empty());
        assert!(require_valid_security(&proto).is_ok());
    }

    #[test]
    fn tbill_with_zero_coupon_is_accepted() {
        for zero in ["0", "0.00"] {
            let proto = coupon_security(ProductTypeProto::Tbill, Some(zero));
            assert!(validate_security(&proto).is_empty(), "{zero}");
            assert!(require_valid_security(&proto).is_ok(), "{zero}");
        }
    }

    #[test]
    fn treasury_note_with_coupon_six_is_accepted() {
        let proto = coupon_security(ProductTypeProto::TreasuryNote, Some("6.0"));
        assert!(validate_security(&proto).is_empty());
        assert!(require_valid_security(&proto).is_ok());
    }
}
