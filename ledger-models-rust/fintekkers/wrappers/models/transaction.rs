use crate::fintekkers::models::portfolio::PortfolioProto;
use crate::fintekkers::models::position::PositionStatusProto;
use crate::fintekkers::models::price::{PriceProto, PriceTypeProto};
use crate::fintekkers::models::security::security_proto::NonBondDetails;
use crate::fintekkers::models::security::{ProductTypeProto, SecurityProto};
use crate::fintekkers::models::transaction::{
    PositionEffectProto, SettlementStatusProto, TransactionProto, TransactionTypeProto,
};
use crate::fintekkers::models::util::{LocalDateProto, LocalTimestampProto, ObjectTypeProto, UuidProto};
use crate::fintekkers::requests::transaction::CreateTransactionRequestProto;
use crate::fintekkers::requests::util::errors::FieldViolationProto;
use crate::fintekkers::wrappers::models::default_price_types::resolve_trade_price_type;
use crate::fintekkers::wrappers::models::option_rules::is_option;
use crate::fintekkers::wrappers::models::product_inputs::ProductInputError;
use crate::fintekkers::wrappers::models::utils::datetime::LocalTimestampWrapper;
use crate::fintekkers::wrappers::models::utils::decimal::{decimal_proto, decode_decimal, CompactDecimal};
use crate::fintekkers::wrappers::models::portfolio::PortfolioWrapper;
use crate::fintekkers::wrappers::models::price::PRICE_TYPE_FIELD;
use crate::fintekkers::wrappers::models::security::{validate_security, SecurityWrapper};
use crate::fintekkers::wrappers::models::utils::errors::{object_id_of, Error};
use crate::fintekkers::wrappers::models::utils::serialization::ProtoSerializationUtil;
use crate::fintekkers::wrappers::models::utils::uuid_wrapper::UUIDWrapper;
use chrono::{DateTime, Datelike, NaiveDate};
use chrono_tz::Tz;
use rust_decimal::Decimal;
use crate::fintekkers::wrappers::util::link_cache;
use crate::fintekkers::wrappers::util::link_resolver::LinkResolverError;
use crate::fintekkers::wrappers::util::service_address::{
    self, Service, ServiceAddress, ServiceAddressError,
};
use std::collections::HashSet;
use std::sync::{Arc, OnceLock, RwLock};
use uuid::Uuid;

/// LM-646: the typed settlement status `TransactionWrapper::settlement_status`
/// returns. An alias of the generated enum, so there is no second copy of
/// its values.
pub use crate::fintekkers::models::transaction::SettlementStatusProto as SettlementStatus;

// ---------- Fetcher hook (parity with Security/Portfolio wrappers) ----------

/// Sync fetcher signature: "(uuid, as_of) → TransactionProto". Mirrors
/// [`crate::fintekkers::wrappers::models::security::SecurityFetchFn`] and
/// [`crate::fintekkers::wrappers::models::portfolio::PortfolioFetchFn`].
pub type TransactionFetchFn = Arc<
    dyn Fn(Uuid, Option<&LocalTimestampProto>) -> Result<TransactionProto, LinkResolverError>
        + Send
        + Sync,
>;

static TRANSACTION_FETCHER: OnceLock<RwLock<Option<TransactionFetchFn>>> = OnceLock::new();

fn transaction_fetcher_slot() -> &'static RwLock<Option<TransactionFetchFn>> {
    TRANSACTION_FETCHER.get_or_init(|| RwLock::new(None))
}

/// Register the fetcher used when a link-mode `TransactionWrapper` misses the
/// `LinkCache`. Called once at process start by the service-client layer;
/// tests register a closure that returns canned protos.
pub fn set_transaction_fetcher(fetcher: TransactionFetchFn) {
    *transaction_fetcher_slot().write().unwrap() = Some(fetcher);
}

/// Test helper — clear any registered fetcher.
pub fn clear_transaction_fetcher() {
    *transaction_fetcher_slot().write().unwrap() = None;
}

fn current_transaction_fetcher() -> Option<TransactionFetchFn> {
    {
        let read = transaction_fetcher_slot().read().unwrap();
        if let Some(f) = read.as_ref() {
            return Some(f.clone());
        }
    }
    let mut write = transaction_fetcher_slot().write().unwrap();
    if write.is_none() {
        *write = Some(default_transaction_fetch_fn());
    }
    write.clone()
}

// ---------- Default gRPC fetcher ----------

use crate::fintekkers::services::transaction_service::transaction_client::TransactionClient;
use crate::fintekkers::requests::transaction::QueryTransactionResponseProto;
use crate::fintekkers::wrappers::util::object_types;
use std::sync::mpsc;

struct TransactionFetchRequest {
    uuid: Uuid,
    as_of: Option<LocalTimestampProto>,
    reply: mpsc::Sender<Result<TransactionProto, LinkResolverError>>,
}

static TRANSACTION_WORKER_TX: OnceLock<mpsc::Sender<TransactionFetchRequest>> = OnceLock::new();

fn transaction_worker_tx() -> mpsc::Sender<TransactionFetchRequest> {
    TRANSACTION_WORKER_TX
        .get_or_init(spawn_transaction_worker)
        .clone()
}

fn spawn_transaction_worker() -> mpsc::Sender<TransactionFetchRequest> {
    let (tx, rx) = mpsc::channel::<TransactionFetchRequest>();
    std::thread::Builder::new()
        .name("transaction-fetcher".into())
        .spawn(move || {
            let rt = tokio::runtime::Builder::new_multi_thread()
                .worker_threads(1)
                .enable_all()
                .build()
                .expect("failed to build default transaction-fetcher runtime");
            rt.block_on(async move {
                let mut client: Option<TransactionClient<tonic::transport::Channel>> = None;
                while let Ok(req) = rx.recv() {
                    let client_ref = match &mut client {
                        Some(c) => c,
                        None => {
                            match connect_default_transaction_client().await {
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
                    let request = object_types::query_transaction_request(
                        vec![UuidProto { raw_uuid: req.uuid.as_bytes().to_vec() }],
                        req.as_of,
                    );
                    let result: Result<TransactionProto, LinkResolverError> = client_ref
                        .get_by_ids(request)
                        .await
                        .map_err(LinkResolverError::Rpc)
                        .and_then(|resp: tonic::Response<QueryTransactionResponseProto>| {
                            resp.into_inner()
                                .transaction_response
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
        .expect("failed to spawn transaction-fetcher worker");
    tx
}

/// Where the default transaction client connects: the broker when `BROKER_HOST`
/// is set, else `LEDGER_SERVICE_HOST/_PORT`, else `API_URL`, else
/// `localhost`, on the ledger port. `env` is a variable lookup, so tests
/// can check this without touching the process environment.
pub(crate) fn default_transaction_endpoint_with(
    env: impl Fn(&str) -> Option<String>,
) -> Result<ServiceAddress, ServiceAddressError> {
    service_address::resolve_with(Service::Transaction, env)
}

async fn connect_default_transaction_client(
) -> Result<TransactionClient<tonic::transport::Channel>, LinkResolverError> {
    let address = default_transaction_endpoint_with(|name| std::env::var(name).ok())
        .map_err(|e| LinkResolverError::Malformed(e.to_string()))?;
    let channel = address
        .endpoint()
        .map_err(|e| LinkResolverError::Malformed(e.to_string()))?
        .connect()
        .await
        .map_err(|e| LinkResolverError::Malformed(e.to_string()))?;
    Ok(TransactionClient::new(channel))
}

fn default_transaction_fetch_fn() -> TransactionFetchFn {
    Arc::new(|uuid, as_of| {
        let (reply_tx, reply_rx) = mpsc::channel();
        transaction_worker_tx()
            .send(TransactionFetchRequest {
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

// ---------- Wrapper ----------

/// Nested Price defaults, filled once at construction (parity with Java
/// `Transaction(TransactionProto)`, Python `Transaction.__init__` and the JS
/// `Transaction` constructor): a non-link price with no UUID (unset or empty
/// raw_uuid) gets a random UUID; a non-link price with no as_of gets the
/// transaction's as_of, the rule Python `create_from` and JS `Price.create`
/// use. Set values are never overwritten; link prices pass through as sent.
/// The nested security has its own fill: `fill_security_defaults`.
fn fill_price_defaults(mut proto: TransactionProto) -> TransactionProto {
    let txn_as_of = proto.as_of.clone();
    if let Some(price) = proto.price.as_mut().filter(|p| !p.is_link) {
        if price.uuid.as_ref().map_or(true, |u| u.raw_uuid.is_empty()) {
            price.uuid = Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() });
        }
        if price.as_of.is_none() {
            price.as_of = txn_as_of;
        }
    }
    proto
}

fn missing_uuid(uuid: &Option<UuidProto>) -> bool {
    uuid.as_ref().map_or(true, |u| u.raw_uuid.is_empty())
}

/// Nested Security defaults, filled once at construction (LM-276, parity with
/// Java `Transaction(TransactionProto)`, Python `Transaction.__init__` and the
/// JS `Transaction` constructor): a non-link security with no UUID (unset or
/// empty raw_uuid) gets a random UUID, and so does its non-link
/// settlement_currency. Without this, `security()` wraps a UUID-less proto with
/// no stable ID. Set UUIDs are never overwritten; a link security (and anything
/// inside it) and a link currency pass through as sent. Applies to the wrapped
/// proto only, not to a proto hydrated later via `resolved`.
fn fill_security_defaults(mut proto: TransactionProto) -> TransactionProto {
    if let Some(security) = proto.security.as_mut().filter(|s| !s.is_link) {
        if missing_uuid(&security.uuid) {
            security.uuid = Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() });
        }
        if let Some(currency) = security.settlement_currency.as_mut().filter(|c| !c.is_link) {
            if missing_uuid(&currency.uuid) {
                currency.uuid = Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() });
            }
        }
    }
    proto
}

pub struct TransactionWrapper {
    proto: TransactionProto,
    /// Lazy hydration slot. Mirror of SecurityWrapper.resolved.
    resolved: OnceLock<TransactionProto>,
}

impl AsRef<TransactionProto> for TransactionWrapper {
    fn as_ref(&self) -> &TransactionProto {
        &self.proto
    }
}

impl TransactionWrapper {
    pub fn new(proto: TransactionProto) -> Self {
        TransactionWrapper { proto: fill_security_defaults(fill_price_defaults(proto)), resolved: OnceLock::new() }
    }

    /// True iff the original wrapped proto was a link reference. Mirrors
    /// SecurityWrapper / PortfolioWrapper.
    pub fn is_link(&self) -> bool {
        self.proto.is_link
    }

    pub fn uuid_wrapper(&self) -> UUIDWrapper {
        UUIDWrapper::new(self.proto.uuid.as_ref().unwrap().clone())
    }

    /// The transaction's as_of. Unset or a blank time zone is
    /// `Error::Validation` naming `transaction.as_of` /
    /// `transaction.as_of.time_zone`; never defaulted. `new` stays
    /// infallible, so this is where Rust rejects the input.
    pub fn try_as_of(&self) -> Result<DateTime<Tz>, Error> {
        ProtoSerializationUtil::deserialize_required_timestamp(self.proto.as_of.as_ref(), "transaction.as_of")
    }

    fn active(&self) -> &TransactionProto {
        self.resolved.get().unwrap_or(&self.proto)
    }

    /// Lazy hydration. On a link-mode proto, look up the LinkCache first;
    /// on a miss, fall back to the registered fetcher (see
    /// [`set_transaction_fetcher`]) and write through to the cache. Mirrors
    /// Java / Python / TS wrapper behavior.
    fn ensure_hydrated(&self) {
        if !self.proto.is_link {
            return;
        }
        if self.resolved.get().is_some() {
            return;
        }
        let uuid_proto = self.proto.uuid.as_ref()
            .expect("Cannot read fields on link-mode TransactionWrapper with no UUID set");
        let uuid_bytes: [u8; 16] = uuid_proto.raw_uuid.as_slice().try_into()
            .expect("TransactionWrapper UUID must be 16 bytes");
        let uuid = Uuid::from_bytes(uuid_bytes);
        let as_of = self.proto.as_of.as_ref();

        // 1. Cache hit?
        if let Some(arc) = link_cache::transaction().get(uuid, as_of) {
            let _ = self.resolved.set((*arc).clone());
            return;
        }

        // 2. Fetcher fallback.
        if let Some(fetcher) = current_transaction_fetcher() {
            match fetcher(uuid, as_of) {
                Ok(resolved) => {
                    let resolved_as_of = resolved.as_of.clone().or_else(|| as_of.cloned());
                    link_cache::transaction().put(uuid, resolved.clone(), resolved_as_of);
                    let _ = self.resolved.set(resolved);
                    return;
                }
                Err(e) => panic!(
                    "Cannot read fields on link-mode TransactionWrapper uuid={} \
                     — fetcher returned error: {}. See docs/adr/lazy-link-hydration.md.",
                    uuid, e
                ),
            }
        }

        // 3. No cache, no fetcher.
        panic!(
            "Cannot read fields on link-mode TransactionWrapper uuid={} \
             — LinkCache miss and no fetcher registered. \
             Call transaction::set_transaction_fetcher(...) at process start, \
             or pre-warm via LinkResolver. \
             See docs/adr/lazy-link-hydration.md.",
            uuid
        );
    }

    // ---------- accessors ----------

    /// Returns the transaction's `transaction_type` enum value as i32.
    pub fn transaction_type_i32(&self) -> i32 {
        self.ensure_hydrated();
        self.active().transaction_type
    }

    /// Returns the trade name string. Empty when not set.
    pub fn trade_name(&self) -> &str {
        self.ensure_hydrated();
        &self.active().trade_name
    }

    /// Returns true if the transaction is marked cancelled.
    pub fn is_cancelled(&self) -> bool {
        self.ensure_hydrated();
        self.active().is_cancelled
    }

    /// LM-646: the settlement status; `Unspecified` when it is unset. An
    /// unrecognised wire number also reads as `Unspecified` (Java reads
    /// `UNRECOGNIZED`, Python and JS the raw number); `as_ref()` still
    /// carries the number.
    pub fn settlement_status(&self) -> SettlementStatus {
        self.ensure_hydrated();
        SettlementStatus::from_i32(self.active().settlement_status).unwrap_or(SettlementStatus::Unspecified)
    }

    /// LM-646: sets the settlement status here and on each cash child, as Java
    /// `Transaction.setSettlementStatus` does. A link transaction, hydrated or
    /// not, is `Error::Validation` on `settlement_status`, the same in
    /// Python and JS: a link stub carries no status of its own.
    pub fn set_settlement_status(&mut self, status: SettlementStatus) -> Result<(), Error> {
        if self.proto.is_link {
            return Err(Error::Validation(vec![FieldViolationProto {
                field: SETTLEMENT_STATUS.to_string(),
                object_id: object_id_of(self.proto.uuid.as_ref()),
                message: SETTLEMENT_STATUS_ON_LINK.to_string(),
                code: String::new(),
            }]));
        }
        self.proto.settlement_status = status as i32;
        for child in self.proto.child_transactions.iter_mut().filter(|c| is_cash_child(c)) {
            child.settlement_status = status as i32;
        }
        Ok(())
    }

    /// LM-646: the settlement date, or `Ok(None)` when it is unset. A date that
    /// does not exist (e.g. month 13) is `Err(Error::DateConversion)`.
    pub fn try_settlement_date(&self) -> Result<Option<NaiveDate>, Error> {
        self.ensure_hydrated();
        self.active().settlement_date.as_ref().map(ProtoSerializationUtil::deserialize_date).transpose()
    }

    /// Returns the position status enum value as i32.
    pub fn position_status_i32(&self) -> i32 {
        self.ensure_hydrated();
        self.active().position_status
    }

    /// Embedded Security as a wrapper. Returns `None` if the underlying
    /// proto has no security set. The returned `SecurityWrapper` is itself
    /// lazy — link-mode embedded securities hydrate on accessor read via
    /// the security `LinkCache` + Fetcher path.
    pub fn security(&self) -> Option<SecurityWrapper> {
        self.ensure_hydrated();
        self.active().security.as_ref().map(|s| SecurityWrapper::new(s.clone()))
    }

    /// Embedded Portfolio as a wrapper. Same lazy semantic as `security()`.
    pub fn portfolio(&self) -> Option<PortfolioWrapper> {
        self.ensure_hydrated();
        self.active().portfolio.as_ref().map(|p| PortfolioWrapper::new(p.clone()))
    }
}

/// Field-path prefix for the inline security's violations.
pub const SECURITY_PREFIX: &str = "security.";
/// Field path of the child list; violations are on `child_transactions[i]`.
pub const CHILD_TRANSACTIONS: &str = "child_transactions";
/// Message prefix of the second-cash-child violation, the same in every language.
pub const SECOND_CASH_CHILD: &str = "second cash child";
/// Message prefix of the repeated-child-ID violation, the same in every language.
pub const DUPLICATE_CHILD_ID: &str = "duplicate child id";
/// Field-path prefix for the trade price's violations (LM-463).
pub const PRICE_PREFIX: &str = "price.";
/// Message of the unknown-trade-price-type violation, the same in every language.
pub const UNKNOWN_TRADE_PRICE_TYPE: &str = "price_type is UNKNOWN_PRICE_TYPE on an inline trade price";
/// Field name of the quantity, for violations on it.
pub const QUANTITY: &str = "quantity";
/// Field name of the security, for violations on it.
pub const SECURITY: &str = "security";
/// Message prefixes of the principal paydown shape violations (LM-603), the same in every language.
pub const PAYDOWN_OFFSET_MISSING: &str = "missing principal paydown offset";
pub const PAYDOWN_OFFSET_EXTRA: &str = "second principal paydown offset";
pub const PAYDOWN_OFFSET_NOT_CASH: &str = "principal paydown offset not on cash";
pub const PAYDOWN_OFFSET_QUANTITY: &str = "principal paydown offset quantity differs from the paydown";
/// Field names and messages of the settlement lifecycle violations (LM-645), the same in every language.
pub const SETTLEMENT_DATE: &str = "settlement_date";
pub const SETTLEMENT_STATUS: &str = "settlement_status";
pub const IS_CANCELLED: &str = "is_cancelled";
pub const SETTLEMENT_DATE_REQUIRED: &str = "settlement_date is required when settlement_status is PENDING or SETTLED";
pub const FEE_NOT_CASH: &str = "FEE is only allowed on a cash security";
pub const SETTLED_TO_PENDING: &str = "a SETTLED transaction cannot move back to PENDING";
pub const CANCELLED_FROZEN: &str = "a cancelled transaction cannot change its settlement_status or is_cancelled";
/// Message prefix for any other status move the proto comments do not allow, e.g. back to UNSPECIFIED.
pub const SETTLEMENT_STATUS_MOVE_NOT_ALLOWED: &str = "settlement_status move not allowed";
/// LM-646: the settlement status setter refuses a link transaction, the same in Python, JS and Rust.
pub const SETTLEMENT_STATUS_ON_LINK: &str = "settlement_status cannot be set on a link transaction";
/// Field name and message prefixes of the option event and position effect violations (LM-688), the same in every language.
pub const POSITION_EFFECT: &str = "position_effect";
pub const POSITION_EFFECT_OPEN_NOT_OPTION: &str = "position_effect OPEN is only allowed on an option";
pub const OPTION_EVENT_LEG_MISSING: &str = "missing option event leg";
pub const OPTION_EVENT_EXTRA_LEG: &str = "extra option event leg";
pub const OPTION_EXPIRY_HAS_CHILD: &str = "an option expiry has no children";
/// Field name, message and code of the trade-after-expiry violation (LM-687), the same in every language.
/// Field name and message prefixes of the premium basis adjustment violations (LM-690), the same in every language.
pub const PREMIUM_BASIS_ADJUSTMENT: &str = "premium_basis_adjustment";
pub const PREMIUM_ADJUSTMENT_MISSING: &str = "missing premium_basis_adjustment";
pub const PREMIUM_ADJUSTMENT_NOT_ALLOWED: &str = "premium_basis_adjustment is only allowed on an option event's underlier leg";
pub const TRADE_DATE: &str = "trade_date";
pub const TRADE_AFTER_EXPIRY: &str = "trade_date is after the option's expiry_date";
pub const OPTION_TRADE_AFTER_EXPIRY: &str = "OPTION_TRADE_AFTER_EXPIRY";

/// Transaction input rules: Rust counterpart of Java's
/// `TransactionRules.validate` (docs/adr/typed-input-errors.md). Pure: proto
/// in, violations out. [`validate_security`] runs on an inline security, with
/// field paths prefixed `security.`. Child structure (LM-438) is checked at
/// every level of `child_transactions`: at most one cash child, and no two
/// children with the same UUID. Each violation is on `child_transactions[i]`
/// (nested: `child_transactions[1].child_transactions[0]`) and its
/// `object_id` is the UUID of the transaction that owns the list. A child
/// with no UUID, or an empty one, is never a duplicate. A child whose
/// security is a link is not counted as cash: hydrate it first.
/// Trade price (LM-463): an inline `price` (not `is_link`) whose raw
/// `price_type` is UNKNOWN_PRICE_TYPE gives one violation on
/// `price.price_type`, with `object_id` the price's UUID. Every other value
/// passes, including an unrecognised number. A link price is never checked,
/// and child transactions' prices are not checked.
/// Principal paydown shape (LM-603), checked on every `PRINCIPAL_PAYDOWN` at
/// any level: exactly one `PRINCIPAL_PAYDOWN_OFFSET` child, its cash inflow,
/// on a cash security, with the paydown's quantity (compared by value, so 100
/// equals 100.00). No offset child gives a violation on `child_transactions`;
/// each further offset one on `child_transactions[i]`; an offset with no
/// security, or an inline non-cash one, one on
/// `child_transactions[i].security`; an offset whose quantity is unset or
/// differs one on `child_transactions[i].quantity`. The quantity check is
/// skipped when the paydown's own quantity is unset. `object_id` is the
/// paydown's UUID. An offset whose security is a link is accepted: a separate
/// exemption from `is_cash_child`, which counts a link as not cash, because a
/// pure validator cannot fetch it. A second inline-cash offset also gets the
/// second-cash-child violation on the same field, reported first.
/// Settlement lifecycle (LM-645 in Java, ported in LM-646; see
/// docs/adr/cash_settlement_lifecycle.md): a top-level `settlement_status` of
/// PENDING or SETTLED with no `settlement_date` gives one violation on
/// `settlement_date`; UNSPECIFIED, unset and unrecognised numbers pass as
/// before. Exception (LM-676): a PENDING DEPOSIT with `dividend_id` set needs
/// no `settlement_date`, as a dividend's pay date may not be known yet; the
/// same row as SETTLED, or without `dividend_id`, still needs one. A FEE on
/// an inline non-cash security gives one violation on `security`; a link
/// security is not checked. [`validate_transition`] checks
/// a move from a stored transaction to its update. `object_id` is the
/// transaction's UUID. The field names and messages are Java's.
/// Option events (LM-688; see docs/adr/option_events_and_position_effect.md),
/// checked at every level: an `OPTION_EXERCISE` or `OPTION_ASSIGNMENT` has
/// exactly two children, directly on it: one underlier (non-cash) leg and one
/// cash leg, in either order. A missing leg gives one violation on
/// `child_transactions` ([`OPTION_EVENT_LEG_MISSING`]); each child past the one
/// underlier and the one cash leg one on `child_transactions[i]`
/// ([`OPTION_EVENT_EXTRA_LEG`]). A child whose security is a link fills
/// whichever slot the inline children leave open. An `OPTION_EXPIRY` has no
/// children: each one gives a violation on `child_transactions[i]`
/// ([`OPTION_EXPIRY_HAS_CHILD`]). `object_id` is the event's UUID.
/// Position effect (LM-688): `position_effect` OPEN on an inline non-option
/// security gives one violation on `position_effect`, at every level: on a
/// child it is `child_transactions[i].position_effect` with `object_id` the
/// owner of the list, else the transaction's own UUID. CLOSE, unset and
/// unrecognised numbers pass, and so does OPEN on a link security, which the
/// service checks again once resolved.
/// Premium basis adjustment (LM-690; see
/// docs/adr/option_events_and_position_effect.md), checked at every level:
/// `premium_basis_adjustment` is required on the underlier (inline non-cash)
/// leg of an `OPTION_EXERCISE` or `OPTION_ASSIGNMENT`, zero allowed: missing
/// gives one violation on `child_transactions[i].premium_basis_adjustment`
/// ([`PREMIUM_ADJUSTMENT_MISSING`]). It is refused on every other transaction:
/// the event's cash leg, any other child, and every top-level transaction
/// ([`PREMIUM_ADJUSTMENT_NOT_ALLOWED`], on `premium_basis_adjustment`). A leg
/// whose security is a link is not checked. `object_id` is the owner of the
/// list for a child, else the transaction's own UUID. Rust only validates it;
/// Java and JS build the legs.
/// Trade after expiry (LM-687; see docs/adr/option_contract.md): a top-level
/// `trade_date` after the inline security's `option_details.expiry_date`
/// gives one violation on `trade_date`, code `OPTION_TRADE_AFTER_EXPIRY`,
/// `object_id` the transaction's UUID. A trade on `expiry_date` passes. The
/// dates are compared as calendar dates (year, month, day). It is skipped
/// when the security is a link or has no option_details, or when either date
/// is unset.
/// `TransactionWrapper::new` does not call this, so stored rows that break a
/// rule still load; writers call it before sending.
pub fn validate_transaction(proto: &TransactionProto) -> Vec<FieldViolationProto> {
    let mut out: Vec<FieldViolationProto> = proto
        .security
        .as_ref()
        .map(validate_security)
        .unwrap_or_default()
        .into_iter()
        .map(|mut v| {
            v.field = format!("{SECURITY_PREFIX}{}", v.field);
            v
        })
        .collect();
    add_position_effect_violation(proto, POSITION_EFFECT, object_id_of(proto.uuid.as_ref()), &mut out);
    if proto.premium_basis_adjustment.is_some() {
        let own_uuid = object_id_of(proto.uuid.as_ref());
        out.push(FieldViolationProto {
            field: PREMIUM_BASIS_ADJUSTMENT.to_string(),
            message: format!(
                "{PREMIUM_ADJUSTMENT_NOT_ALLOWED}: transaction {} is not an option event leg",
                display_id(own_uuid.as_ref())
            ),
            object_id: own_uuid,
            code: String::new(),
        });
    }
    add_child_violations(proto, "", &mut out);
    add_price_violation(proto, &mut out);
    add_settlement_date_violation(proto, &mut out);
    add_fee_violation(proto, &mut out);
    add_trade_after_expiry_violation(proto, &mut out);
    out
}

/// Field-level violations for moving a stored transaction from `prior` to
/// `next`; empty when the move is allowed. Same rules and order as Java
/// `TransactionRules.validateTransition`: nothing leaves cancelled (checked
/// first), SETTLED never moves back to PENDING, and the only other status
/// changes allowed are UNSPECIFIED to PENDING or SETTLED, and PENDING to
/// SETTLED. Keeping the status and changing `settlement_date` is allowed. It
/// does not call [`validate_transaction`]; callers run both. `object_id` is
/// `next`'s UUID, or `prior`'s when `next` has none.
pub fn validate_transition(prior: &TransactionProto, next: &TransactionProto) -> Vec<FieldViolationProto> {
    let id = object_id_of(next.uuid.as_ref()).or_else(|| object_id_of(prior.uuid.as_ref()));
    let violation = |field: &str, message: String| FieldViolationProto {
        field: field.to_string(),
        object_id: id.clone(),
        message,
        code: String::new(),
    };
    let mut out = Vec::new();
    // Raw numbers, so an unrecognised value is compared as Java compares it.
    let (from, to) = (prior.settlement_status, next.settlement_status);
    if prior.is_cancelled {
        if !next.is_cancelled {
            out.push(violation(IS_CANCELLED, CANCELLED_FROZEN.to_string()));
        }
        if from != to {
            out.push(violation(SETTLEMENT_STATUS, CANCELLED_FROZEN.to_string()));
        }
        return out;
    }
    if from == to {
        return out;
    }
    if from == SettlementStatusProto::Settled as i32 && to == SettlementStatusProto::Pending as i32 {
        out.push(violation(SETTLEMENT_STATUS, SETTLED_TO_PENDING.to_string()));
    } else if !is_allowed_status_move(from, to) {
        out.push(violation(
            SETTLEMENT_STATUS,
            format!("{SETTLEMENT_STATUS_MOVE_NOT_ALLOWED}: {} -> {}", status_name(from), status_name(to)),
        ));
    }
    out
}

/// `Err(Error::Validation(..))` carrying every violation if
/// [`validate_transition`] finds any.
pub fn require_valid_transition(prior: &TransactionProto, next: &TransactionProto) -> Result<(), Error> {
    let violations = validate_transition(prior, next);
    if violations.is_empty() {
        Ok(())
    } else {
        Err(Error::Validation(violations))
    }
}

/// A status change the proto comments allow: UNSPECIFIED to PENDING or SETTLED, and PENDING to SETTLED.
fn is_allowed_status_move(from: i32, to: i32) -> bool {
    let (pending, settled) = (SettlementStatusProto::Pending as i32, SettlementStatusProto::Settled as i32);
    if from == SettlementStatusProto::Unspecified as i32 {
        return to == pending || to == settled;
    }
    from == pending && to == settled
}

/// The enum name, or the number when this build does not know it (as Java).
fn status_name(value: i32) -> String {
    SettlementStatusProto::from_i32(value).map_or_else(|| value.to_string(), |s| s.as_str_name().to_string())
}

/// LM-645: PENDING and SETTLED need a settlement_date. Top level only: cash children copy the parent's.
/// LM-676: a PENDING DEPOSIT with `dividend_id` set is exempt, as the dividend's pay date may not be known yet.
fn add_settlement_date_violation(proto: &TransactionProto, out: &mut Vec<FieldViolationProto>) {
    let status = proto.settlement_status;
    if status != SettlementStatusProto::Pending as i32 && status != SettlementStatusProto::Settled as i32 {
        return;
    }
    if proto.settlement_date.is_some() || is_pending_dividend_credit(proto) {
        return;
    }
    out.push(FieldViolationProto {
        field: SETTLEMENT_DATE.to_string(),
        object_id: object_id_of(proto.uuid.as_ref()),
        message: SETTLEMENT_DATE_REQUIRED.to_string(),
        code: String::new(),
    });
}

/// LM-676: a PENDING DEPOSIT linked to a dividend, the credit before the dividend's pay date is known.
fn is_pending_dividend_credit(proto: &TransactionProto) -> bool {
    proto.settlement_status == SettlementStatusProto::Pending as i32
        && proto.transaction_type == TransactionTypeProto::Deposit as i32
        && proto.dividend_id.is_some()
}

/// LM-687: no trade after the option's expiry_date. A link security is not
/// checked, as it cannot be fetched here; dates are compared as calendar
/// dates, never as timestamps.
fn add_trade_after_expiry_violation(proto: &TransactionProto, out: &mut Vec<FieldViolationProto>) {
    let Some(security) = proto.security.as_ref().filter(|s| !s.is_link) else {
        return;
    };
    let Some(NonBondDetails::OptionDetails(option)) = security.non_bond_details.as_ref() else {
        return;
    };
    let (Some(trade), Some(expiry)) = (proto.trade_date.as_ref(), option.expiry_date.as_ref()) else {
        return;
    };
    let key = |d: &LocalDateProto| (d.year, d.month, d.day);
    if key(trade) > key(expiry) {
        out.push(FieldViolationProto {
            field: TRADE_DATE.to_string(),
            object_id: object_id_of(proto.uuid.as_ref()),
            message: TRADE_AFTER_EXPIRY.to_string(),
            code: OPTION_TRADE_AFTER_EXPIRY.to_string(),
        });
    }
}

/// LM-645: a FEE is booked on cash. A link security is not checked, as it cannot be fetched here.
fn add_fee_violation(proto: &TransactionProto, out: &mut Vec<FieldViolationProto>) {
    if proto.transaction_type != TransactionTypeProto::Fee as i32 {
        return;
    }
    match &proto.security {
        Some(s) if !s.is_link && !is_cash_child(proto) => out.push(FieldViolationProto {
            field: SECURITY.to_string(),
            object_id: object_id_of(proto.uuid.as_ref()),
            message: FEE_NOT_CASH.to_string(),
            code: String::new(),
        }),
        _ => {}
    }
}

/// `Err(Error::Validation(..))` carrying every violation if
/// [`validate_transaction`] finds any.
pub fn require_valid_transaction(proto: &TransactionProto) -> Result<(), Error> {
    let violations = validate_transaction(proto);
    if violations.is_empty() {
        Ok(())
    } else {
        Err(Error::Validation(violations))
    }
}

fn add_child_violations(parent: &TransactionProto, prefix: &str, out: &mut Vec<FieldViolationProto>) {
    let parent_uuid = object_id_of(parent.uuid.as_ref());
    let parent_id = display_id(parent_uuid.as_ref());
    let mut first_cash: Option<String> = None;
    let mut seen_ids: HashSet<Vec<u8>> = HashSet::new();
    for (i, child) in parent.child_transactions.iter().enumerate() {
        let field = format!("{prefix}{CHILD_TRANSACTIONS}[{i}]");
        let child_uuid = object_id_of(child.uuid.as_ref());
        let child_id = display_id(child_uuid.as_ref());
        if is_cash_child(child) {
            match &first_cash {
                Some(first) => out.push(FieldViolationProto {
                    field: field.clone(),
                    object_id: parent_uuid.clone(),
                    message: format!(
                        "{SECOND_CASH_CHILD}: transaction {parent_id} already has cash child {first}; {child_id} is a second one"
                    ),
                    code: String::new(),
                }),
                None => first_cash = Some(child_id.clone()),
            }
        }
        if let Some(u) = &child_uuid {
            if !seen_ids.insert(u.raw_uuid.clone()) {
                out.push(FieldViolationProto {
                    field: field.clone(),
                    object_id: parent_uuid.clone(),
                    message: format!(
                        "{DUPLICATE_CHILD_ID}: transaction {parent_id} already has a child with id {child_id}"
                    ),
                    code: String::new(),
                });
            }
        }
        add_position_effect_violation(child, &format!("{field}.{POSITION_EFFECT}"), parent_uuid.clone(), out);
        add_premium_adjustment_violation(parent, child, &format!("{field}.{PREMIUM_BASIS_ADJUSTMENT}"), out);
        add_child_violations(child, &format!("{field}."), out);
    }
    add_paydown_violations(parent, prefix, out);
    add_option_event_violations(parent, prefix, out);
}

/// LM-688: OPEN is how a position goes short, and only an option can be short. A link is not checked.
fn add_position_effect_violation(
    proto: &TransactionProto,
    field: &str,
    object_id: Option<UuidProto>,
    out: &mut Vec<FieldViolationProto>,
) {
    if proto.position_effect != PositionEffectProto::Open as i32 {
        return;
    }
    match &proto.security {
        Some(s) if !s.is_link && !is_option(s) => out.push(FieldViolationProto {
            field: field.to_string(),
            object_id,
            message: format!(
                "{POSITION_EFFECT_OPEN_NOT_OPTION}: transaction {} is not on an option",
                display_id(object_id_of(proto.uuid.as_ref()).as_ref())
            ),
            code: String::new(),
        }),
        _ => {}
    }
}

/// LM-690: an option event's underlier leg carries premium_basis_adjustment (zero allowed); no other child
/// does. A link leg is not checked, as the validator cannot tell whether it is cash.
fn add_premium_adjustment_violation(
    parent: &TransactionProto,
    child: &TransactionProto,
    field: &str,
    out: &mut Vec<FieldViolationProto>,
) {
    let kind = parent.transaction_type;
    let option_event =
        kind == TransactionTypeProto::OptionExercise as i32 || kind == TransactionTypeProto::OptionAssignment as i32;
    if option_event && is_link_leg(child) {
        return;
    }
    let parent_uuid = object_id_of(parent.uuid.as_ref());
    let parent_id = display_id(parent_uuid.as_ref());
    let child_id = display_id(object_id_of(child.uuid.as_ref()).as_ref());
    let message = if option_event && !is_cash_child(child) {
        if child.premium_basis_adjustment.is_some() {
            return;
        }
        format!("{PREMIUM_ADJUSTMENT_MISSING}: underlier leg {child_id} of option event {parent_id} has none")
    } else {
        if child.premium_basis_adjustment.is_none() {
            return;
        }
        format!("{PREMIUM_ADJUSTMENT_NOT_ALLOWED}: transaction {child_id} is not an option event's underlier leg")
    };
    out.push(FieldViolationProto { field: field.to_string(), object_id: parent_uuid, message, code: String::new() });
}

/// LM-688: an exercise or assignment has one underlier leg and one cash leg, in either order; an expiry has
/// no children. A link leg fills whichever slot the inline legs leave open.
fn add_option_event_violations(parent: &TransactionProto, prefix: &str, out: &mut Vec<FieldViolationProto>) {
    let parent_uuid = object_id_of(parent.uuid.as_ref());
    let parent_id = display_id(parent_uuid.as_ref());
    let child_id = |child: &TransactionProto| display_id(object_id_of(child.uuid.as_ref()).as_ref());
    let violation = |field: String, message: String| FieldViolationProto {
        field,
        object_id: parent_uuid.clone(),
        message,
        code: String::new(),
    };
    let kind = parent.transaction_type;
    if kind == TransactionTypeProto::OptionExpiry as i32 {
        for (i, child) in parent.child_transactions.iter().enumerate() {
            out.push(violation(
                format!("{prefix}{CHILD_TRANSACTIONS}[{i}]"),
                format!("{OPTION_EXPIRY_HAS_CHILD}: expiry {parent_id} has child {}", child_id(child)),
            ));
        }
        return;
    }
    if kind != TransactionTypeProto::OptionExercise as i32 && kind != TransactionTypeProto::OptionAssignment as i32 {
        return;
    }
    let inline = parent.child_transactions.iter().filter(|c| !is_link_leg(c));
    let inline_cash = inline.clone().any(is_cash_child);
    let inline_underlier = inline.into_iter().any(|c| !is_cash_child(c));
    let (mut underlier_filled, mut cash_filled) = (false, false);
    for (i, child) in parent.child_transactions.iter().enumerate() {
        let filled = if is_link_leg(child) {
            if !inline_underlier && !underlier_filled {
                underlier_filled = true;
                true
            } else if !inline_cash && !cash_filled {
                cash_filled = true;
                true
            } else {
                false
            }
        } else if is_cash_child(child) {
            !std::mem::replace(&mut cash_filled, true)
        } else {
            !std::mem::replace(&mut underlier_filled, true)
        };
        if !filled {
            out.push(violation(
                format!("{prefix}{CHILD_TRANSACTIONS}[{i}]"),
                format!(
                    "{OPTION_EVENT_EXTRA_LEG}: option event {parent_id} already has its underlier and cash legs; {} is extra",
                    child_id(child)
                ),
            ));
        }
    }
    if !underlier_filled {
        out.push(violation(
            format!("{prefix}{CHILD_TRANSACTIONS}"),
            format!("{OPTION_EVENT_LEG_MISSING}: option event {parent_id} has no underlier leg"),
        ));
    }
    if !cash_filled {
        out.push(violation(
            format!("{prefix}{CHILD_TRANSACTIONS}"),
            format!("{OPTION_EVENT_LEG_MISSING}: option event {parent_id} has no cash leg"),
        ));
    }
}

/// A leg whose security is a link: the validator cannot tell whether it is cash.
fn is_link_leg(child: &TransactionProto) -> bool {
    child.security.as_ref().is_some_and(|s| s.is_link)
}

/// LM-603: a PRINCIPAL_PAYDOWN has exactly one cash PRINCIPAL_PAYDOWN_OFFSET child with its quantity.
fn add_paydown_violations(parent: &TransactionProto, prefix: &str, out: &mut Vec<FieldViolationProto>) {
    if parent.transaction_type != TransactionTypeProto::PrincipalPaydown as i32 {
        return;
    }
    let parent_uuid = object_id_of(parent.uuid.as_ref());
    let parent_id = display_id(parent_uuid.as_ref());
    let paydown_quantity = quantity_of(parent);
    let mut first_offset: Option<String> = None;
    for (i, child) in parent.child_transactions.iter().enumerate() {
        if child.transaction_type != TransactionTypeProto::PrincipalPaydownOffset as i32 {
            continue;
        }
        let field = format!("{prefix}{CHILD_TRANSACTIONS}[{i}]");
        let child_id = display_id(object_id_of(child.uuid.as_ref()).as_ref());
        match &first_offset {
            Some(first) => out.push(FieldViolationProto {
                field: field.clone(),
                object_id: parent_uuid.clone(),
                message: format!(
                    "{PAYDOWN_OFFSET_EXTRA}: paydown {parent_id} already has offset {first}; {child_id} is a second one"
                ),
                code: String::new(),
            }),
            None => first_offset = Some(child_id.clone()),
        }
        // A link offset is accepted: the validator cannot fetch it (not the is_cash_child rule).
        let is_link = child.security.as_ref().is_some_and(|s| s.is_link);
        if !is_link && !is_cash_child(child) {
            out.push(FieldViolationProto {
                field: format!("{field}.{SECURITY}"),
                object_id: parent_uuid.clone(),
                message: format!("{PAYDOWN_OFFSET_NOT_CASH}: offset {child_id} of paydown {parent_id}"),
                code: String::new(),
            });
        }
        if let Some(paydown) = &paydown_quantity {
            let offset = quantity_of(child);
            if !offset.as_ref().is_some_and(|o| same_value(o, paydown)) {
                let has = offset.map_or_else(|| "no quantity".to_string(), |o| o.to_canonical_string());
                out.push(FieldViolationProto {
                    field: format!("{field}.{QUANTITY}"),
                    object_id: parent_uuid.clone(),
                    message: format!(
                        "{PAYDOWN_OFFSET_QUANTITY}: offset {child_id} has {has}, paydown {parent_id} has {paydown}"
                    ),
                    code: String::new(),
                });
            }
        }
    }
    if first_offset.is_none() {
        out.push(FieldViolationProto {
            field: format!("{prefix}{CHILD_TRANSACTIONS}"),
            object_id: parent_uuid,
            message: format!("{PAYDOWN_OFFSET_MISSING}: paydown {parent_id} has no PRINCIPAL_PAYDOWN_OFFSET child"),
            code: String::new(),
        });
    }
}

/// The transaction's quantity, or `None` when it is unset or not a valid decimal.
fn quantity_of(proto: &TransactionProto) -> Option<CompactDecimal> {
    proto.quantity.as_ref().and_then(|q| decode_decimal(q).ok())
}

/// Equal by value at any scale (100 equals 100.00), exact: never through `rust_decimal`.
fn same_value(a: &CompactDecimal, b: &CompactDecimal) -> bool {
    let scale = a.scale.max(b.scale);
    let ten = num_bigint::BigInt::from(10);
    &a.unscaled * ten.pow(scale - a.scale) == &b.unscaled * ten.pow(scale - b.scale)
}

/// LM-463: an inline trade price must have a price_type; a link price is never checked.
fn add_price_violation(proto: &TransactionProto, out: &mut Vec<FieldViolationProto>) {
    let Some(price) = proto.price.as_ref() else { return };
    if price.is_link {
        return;
    }
    // Raw number, so an unrecognised value is not rejected.
    if price.price_type == PriceTypeProto::UnknownPriceType as i32 {
        out.push(FieldViolationProto {
            field: format!("{PRICE_PREFIX}{PRICE_TYPE_FIELD}"),
            object_id: object_id_of(price.uuid.as_ref()),
            message: UNKNOWN_TRADE_PRICE_TYPE.to_string(),
            code: String::new(),
        });
    }
}

/// Same test as Java `Security.isCash()` on an inline security; a link is not cash.
fn is_cash_child(child: &TransactionProto) -> bool {
    match &child.security {
        Some(s) if !s.is_link => {
            s.product_type == ProductTypeProto::Currency as i32
                || matches!(s.non_bond_details, Some(NonBondDetails::CashDetails(_)))
        }
        _ => false,
    }
}

/// Hyphenated UUID for a message, or `null` when unset.
fn display_id(uuid: Option<&UuidProto>) -> String {
    uuid.and_then(|u| Uuid::from_slice(&u.raw_uuid).ok())
        .map(|u| u.to_string())
        .unwrap_or_else(|| "null".to_string())
}

// ---------- Create a transaction (LM-461) ----------

/// Builds a new transaction and its trade price: the Rust counterpart of
/// Python `Transaction.create_from` / `CreateTransactionRequest.create_transaction_request`,
/// with the same fields.
///
/// The trade price's `price_type` is `price_type` when given (passed through
/// unchanged), else the default for the security's product_type in
/// hierarchy.json `default_price_types` (bonds `PERCENTAGE`, stocks
/// `ABSOLUTE`). With neither, `build` is
/// [`ProductInputError::NoDefaultPriceType`] naming the product and nothing
/// is built. `Some(UNKNOWN_PRICE_TYPE)` counts as omitted. The price number
/// goes through as given. See docs/adr/default_price_types.md.
pub struct CreateTransaction {
    pub security: SecurityProto,
    pub portfolio: PortfolioProto,
    pub trade_date: NaiveDate,
    pub settlement_date: NaiveDate,
    pub position_status: PositionStatusProto,
    pub transaction_type: TransactionTypeProto,
    pub price: Decimal,
    pub quantity: Decimal,
    pub as_of: LocalTimestampWrapper,
    pub price_type: Option<PriceTypeProto>,
}

impl CreateTransaction {
    /// The stamped `TransactionProto`, with a stamped trade price. The caller's
    /// security and portfolio are copied in as given.
    pub fn build(self) -> Result<TransactionProto, ProductInputError> {
        let price_type = resolve_trade_price_type(Some(&self.security), self.price_type)?;
        let as_of: LocalTimestampProto = self.as_of.into();
        let price = object_types::stamp(
            PriceProto {
                uuid: Some(UUIDWrapper::new_random().into()),
                as_of: Some(as_of.clone()),
                price: Some(decimal_proto(&self.price)),
                security: Some(self.security.clone()),
                price_type: price_type as i32,
                ..Default::default()
            },
            ObjectTypeProto::ObjectTypePrice,
        );
        Ok(object_types::stamp(
            TransactionProto {
                uuid: Some(UUIDWrapper::new_random().into()),
                as_of: Some(as_of),
                is_cancelled: false,
                is_link: false,
                portfolio: Some(self.portfolio),
                security: Some(self.security),
                position_status: self.position_status as i32,
                price: Some(price),
                transaction_type: self.transaction_type as i32,
                quantity: Some(decimal_proto(&self.quantity)),
                trade_date: Some(local_date(self.trade_date)),
                settlement_date: Some(local_date(self.settlement_date)),
                trade_name: "No trade name".to_string(),
                ..Default::default()
            },
            ObjectTypeProto::ObjectTypeTransaction,
        ))
    }

    /// [`Self::build`] wrapped in a stamped `CreateTransactionRequestProto`.
    pub fn build_request(self) -> Result<CreateTransactionRequestProto, ProductInputError> {
        Ok(object_types::stamp(
            CreateTransactionRequestProto { create_transaction_input: Some(self.build()?), ..Default::default() },
            ObjectTypeProto::ObjectTypeCreateTransactionRequest,
        ))
    }
}

fn local_date(d: NaiveDate) -> LocalDateProto {
    LocalDateProto { year: d.year() as u32, month: d.month(), day: d.day() }
}

#[cfg(test)]
mod test {
    use super::*;
    use crate::fintekkers::models::portfolio::PortfolioProto;
    use crate::fintekkers::models::security::SecurityProto;
    use crate::fintekkers::models::util::{LocalTimestampProto, UuidProto};
    use prost_types::Timestamp;

    fn make_as_of(seconds: i64) -> LocalTimestampProto {
        LocalTimestampProto {
            timestamp: Some(Timestamp { seconds, nanos: 0 }),
            time_zone: "UTC".to_string(),
        }
    }

    fn full_txn(uuid: Uuid, as_of: LocalTimestampProto, trade_name: &str) -> TransactionProto {
        TransactionProto {
            uuid: Some(UuidProto { raw_uuid: uuid.as_bytes().to_vec() }),
            as_of: Some(as_of),
            is_link: false,
            trade_name: trade_name.to_string(),
            security: Some(SecurityProto {
                uuid: Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() }),
                is_link: false,
                issuer_name: "ACME".to_string(),
                ..Default::default()
            }),
            portfolio: Some(PortfolioProto {
                uuid: Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() }),
                is_link: false,
                portfolio_name: "PORT".to_string(),
                ..Default::default()
            }),
            ..Default::default()
        }
    }

    fn link_txn(uuid: Uuid, as_of: LocalTimestampProto) -> TransactionProto {
        TransactionProto {
            uuid: Some(UuidProto { raw_uuid: uuid.as_bytes().to_vec() }),
            as_of: Some(as_of),
            is_link: true,
            ..Default::default()
        }
    }

    #[test]
    fn non_link_accessors_read_through() {
        let uuid = Uuid::new_v4();
        let proto = full_txn(uuid, make_as_of(1_700_000_100), "TEST-TRADE");
        let txn = TransactionWrapper::new(proto);
        assert!(!txn.is_link());
        assert_eq!(txn.trade_name(), "TEST-TRADE");
        assert!(txn.security().is_some());
        assert_eq!(txn.security().unwrap().proto.issuer_name, "ACME");
        assert!(txn.portfolio().is_some());
    }

    #[test]
    fn lazy_cache_hit_hydrates() {
        // Fresh uuid → targeted evict at end; never .clear() (parallel tests).
        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_110);
        let resolved = full_txn(uuid, as_of.clone(), "FROM-CACHE");
        link_cache::transaction().put(uuid, resolved, Some(as_of.clone()));

        let t = TransactionWrapper::new(link_txn(uuid, as_of));
        assert!(t.is_link());
        assert_eq!(t.trade_name(), "FROM-CACHE");
        link_cache::transaction().evict(uuid);
    }

    // ---- Fetcher path (mirror Security/Portfolio lazy_e tests) ----
    use super::{set_transaction_fetcher, clear_transaction_fetcher};
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static FETCHER_TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn lazy_e_cache_miss_calls_fetcher_then_writes_through_then_error_panics() {
        // Mirror of the Security/Portfolio lazy_e tests. Two sub-assertions
        // in one test to avoid the global-fetcher-slot race.
        use std::panic;

        let _serialize = FETCHER_TEST_LOCK.lock().expect("test lock poisoned");

        // ---- Sub-assertion 1: happy path ----
        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_120);
        let resolved = full_txn(uuid, as_of.clone(), "FROM-FETCHER");
        let calls = Arc::new(AtomicUsize::new(0));
        let calls_inner = calls.clone();
        set_transaction_fetcher(Arc::new(move |_uuid, _as_of| {
            calls_inner.fetch_add(1, Ordering::SeqCst);
            Ok(resolved.clone())
        }));

        let wrapper = TransactionWrapper::new(link_txn(uuid, as_of.clone()));
        assert_eq!(wrapper.trade_name(), "FROM-FETCHER");
        assert_eq!(calls.load(Ordering::SeqCst), 1);

        let cached = link_cache::transaction().get(uuid, Some(&as_of));
        assert!(cached.is_some(), "fetcher must write-through to LinkCache");

        let wrapper2 = TransactionWrapper::new(link_txn(uuid, as_of.clone()));
        assert_eq!(wrapper2.trade_name(), "FROM-FETCHER");
        assert_eq!(
            calls.load(Ordering::SeqCst),
            1,
            "second read must hit cache, not refetch"
        );

        // ---- Sub-assertion 2: error path ----
        set_transaction_fetcher(Arc::new(|uuid, _as_of| {
            Err(LinkResolverError::NotFound {
                uuid,
                as_of_bucket: "latest".to_string(),
            })
        }));
        let err_uuid = Uuid::new_v4();
        let wrapper_err = TransactionWrapper::new(link_txn(err_uuid, make_as_of(1_700_000_130)));
        let panic_result = panic::catch_unwind(panic::AssertUnwindSafe(|| {
            let _ = wrapper_err.trade_name();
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

        clear_transaction_fetcher();
        link_cache::transaction().evict(uuid);
        link_cache::transaction().evict(err_uuid);
    }

    /// 16 threads concurrently call accessor on link-mode wrappers sharing
    /// a UUID. Same contract as the Portfolio race test.
    #[test]
    fn race_concurrent_accessor_reads_on_shared_uuid() {
        use std::thread;

        let _serialize = FETCHER_TEST_LOCK.lock().expect("test lock poisoned");

        let uuid = Uuid::new_v4();
        let as_of = make_as_of(1_700_000_210);
        let resolved = full_txn(uuid, as_of.clone(), "RACE-RESOLVED-TRADE");

        set_transaction_fetcher(Arc::new(move |_uuid, _as_of| Ok(resolved.clone())));
        link_cache::transaction().evict(uuid);

        let link = link_txn(uuid, as_of.clone());
        let threads_count = 16;
        let handles: Vec<_> = (0..threads_count)
            .map(|_| {
                let link_clone = link.clone();
                thread::spawn(move || {
                    let w = TransactionWrapper::new(link_clone);
                    w.trade_name().to_string()
                })
            })
            .collect();
        let mut seen_resolved = 0;
        for h in handles {
            let name = h.join().expect("thread panicked");
            if name == "RACE-RESOLVED-TRADE" {
                seen_resolved += 1;
            }
        }
        assert_eq!(seen_resolved, threads_count);
        let cached = link_cache::transaction().get(uuid, Some(&as_of));
        assert!(cached.is_some());
        assert_eq!(cached.unwrap().trade_name, "RACE-RESOLVED-TRADE");

        clear_transaction_fetcher();
        link_cache::transaction().evict(uuid);
    }

    // ---------- LM-253: nested Price defaults ----------
    // Case names match Java TransactionPriceDefaultsTest, Python
    // test_transaction_price_defaults.py and JS transaction_price_defaults.test.ts.

    use crate::fintekkers::models::price::PriceProto;
    use prost::Message;

    const AS_OF_RULE: &str =
        "price.as_of defaults to the transaction's as_of (transaction.py / Price.create)";

    fn txn_as_of() -> LocalTimestampProto {
        LocalTimestampProto {
            timestamp: Some(Timestamp { seconds: 1_718_461_800, nanos: 0 }),
            time_zone: "America/New_York".to_string(),
        }
    }

    fn price_as_of() -> LocalTimestampProto {
        LocalTimestampProto {
            timestamp: Some(Timestamp { seconds: 1_718_377_200, nanos: 0 }),
            time_zone: "Europe/London".to_string(),
        }
    }

    fn price(uuid: Option<UuidProto>, as_of: Option<LocalTimestampProto>) -> PriceProto {
        PriceProto {
            uuid,
            as_of,
            ..Default::default()
        }
    }

    fn txn_with_price(price: PriceProto, with_txn_as_of: bool) -> TransactionProto {
        TransactionProto {
            uuid: Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() }),
            as_of: if with_txn_as_of { Some(txn_as_of()) } else { None },
            price: Some(price),
            ..Default::default()
        }
    }

    fn price_of(txn: &TransactionWrapper) -> &PriceProto {
        txn.as_ref().price.as_ref().unwrap()
    }

    fn price_uuid_bytes(txn: &TransactionWrapper) -> Vec<u8> {
        price_of(txn).uuid.as_ref().map(|u| u.raw_uuid.clone()).unwrap_or_default()
    }

    #[test]
    fn missing_price_uuid_is_filled() {
        let txn = TransactionWrapper::new(txn_with_price(price(None, Some(price_as_of())), true));
        assert_eq!(price_uuid_bytes(&txn).len(), 16);
    }

    #[test]
    fn empty_raw_uuid_is_treated_as_missing() {
        let empty = Some(UuidProto { raw_uuid: vec![] });
        let txn = TransactionWrapper::new(txn_with_price(price(empty, Some(price_as_of())), true));
        assert_eq!(price_uuid_bytes(&txn).len(), 16);
    }

    #[test]
    fn price_uuid_is_assigned_once() {
        let txn = TransactionWrapper::new(txn_with_price(price(None, Some(price_as_of())), true));
        assert_eq!(price_uuid_bytes(&txn), price_uuid_bytes(&txn));
        assert_eq!(price_uuid_bytes(&txn).len(), 16);
        assert_eq!(txn.as_ref().encode_to_vec(), txn.as_ref().encode_to_vec());
    }

    #[test]
    fn round_trip_keeps_price_uuid() {
        let first = TransactionWrapper::new(txn_with_price(price(None, Some(price_as_of())), true));
        let decoded = TransactionProto::decode(first.as_ref().encode_to_vec().as_slice()).unwrap();
        let second = TransactionWrapper::new(decoded);
        assert_eq!(price_uuid_bytes(&second).len(), 16);
        assert_eq!(price_uuid_bytes(&second), price_uuid_bytes(&first));
    }

    #[test]
    fn existing_price_uuid_is_kept() {
        let existing = Uuid::new_v4().as_bytes().to_vec();
        let p = price(Some(UuidProto { raw_uuid: existing.clone() }), Some(price_as_of()));
        let txn = TransactionWrapper::new(txn_with_price(p, true));
        assert_eq!(price_uuid_bytes(&txn), existing);
    }

    #[test]
    fn missing_price_as_of_defaults_to_transaction_as_of() {
        let txn = TransactionWrapper::new(txn_with_price(price(None, None), true));
        assert_eq!(price_of(&txn).as_of, Some(txn_as_of()), "{}", AS_OF_RULE);
        assert_eq!(price_of(&txn).as_of, txn.as_ref().as_of, "{}", AS_OF_RULE);
    }

    #[test]
    fn existing_price_as_of_is_kept() {
        let txn = TransactionWrapper::new(txn_with_price(price(None, Some(price_as_of())), true));
        assert_eq!(price_of(&txn).as_of, Some(price_as_of()));
    }

    #[test]
    fn no_as_of_anywhere_leaves_price_as_of_unset() {
        let txn = TransactionWrapper::new(txn_with_price(price(None, None), false));
        assert!(price_of(&txn).as_of.is_none());
        assert_eq!(price_uuid_bytes(&txn).len(), 16);
    }

    #[test]
    fn try_as_of_unset_is_validation_error() {
        let txn = TransactionWrapper::new(txn_with_price(price(None, None), false));
        let err = txn.try_as_of().unwrap_err();
        assert!(matches!(err, Error::Validation(_)), "expected Error::Validation, got {:?}", err);
        assert_eq!(err.violations()[0].field, "transaction.as_of");
    }

    #[test]
    fn link_price_passes_through_unchanged() {
        let link = PriceProto { is_link: true, ..Default::default() };
        let txn = TransactionWrapper::new(txn_with_price(link.clone(), true));
        assert_eq!(price_of(&txn), &link);
    }

    // ---------- LM-276: nested Security defaults ----------
    // Case names match Java TransactionSecurityDefaultsTest, Python
    // test_transaction_security_defaults.py and JS
    // transaction_security_defaults.test.ts.

    fn currency(uuid: Option<UuidProto>) -> SecurityProto {
        SecurityProto {
            as_of: Some(txn_as_of()),
            uuid,
            product_type: crate::fintekkers::models::security::ProductTypeProto::Currency as i32,
            asset_class: "Cash".to_string(),
            issuer_name: "US Dollar".to_string(),
            ..Default::default()
        }
    }

    fn bond(uuid: Option<UuidProto>, settlement_currency: Option<SecurityProto>) -> SecurityProto {
        SecurityProto {
            as_of: Some(txn_as_of()),
            uuid,
            product_type: crate::fintekkers::models::security::ProductTypeProto::CorpBond as i32,
            asset_class: "Fixed Income".to_string(),
            issuer_name: "ACME Corp".to_string(),
            settlement_currency: settlement_currency.map(Box::new),
            ..Default::default()
        }
    }

    fn txn_with_security(security: SecurityProto) -> TransactionProto {
        TransactionProto {
            uuid: Some(UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() }),
            as_of: Some(txn_as_of()),
            security: Some(security),
            ..Default::default()
        }
    }

    fn security_of(txn: &TransactionWrapper) -> &SecurityProto {
        txn.as_ref().security.as_ref().unwrap()
    }

    fn currency_of(txn: &TransactionWrapper) -> &SecurityProto {
        security_of(txn).settlement_currency.as_deref().unwrap()
    }

    #[test]
    fn missing_security_uuid_is_filled_and_stable() {
        let txn = TransactionWrapper::new(txn_with_security(bond(None, Some(currency(None)))));

        let first = txn.security().unwrap().uuid_wrapper().as_uuid();
        assert_eq!(txn.security().unwrap().uuid_wrapper().as_uuid(), first);
        assert_eq!(txn.security().unwrap().uuid_wrapper().as_uuid(), first);
        assert_eq!(security_of(&txn).uuid.as_ref().unwrap().raw_uuid, first.as_bytes().to_vec());
    }

    #[test]
    fn missing_settlement_currency_uuid_is_filled_and_stable() {
        let txn = TransactionWrapper::new(txn_with_security(bond(None, Some(currency(None)))));

        let currency_id = || {
            let security = txn.security().unwrap();
            let currency = security.proto.settlement_currency.as_deref().unwrap().clone();
            SecurityWrapper::new(currency).uuid_wrapper().as_uuid()
        };
        let first = currency_id();
        assert_eq!(currency_id(), first);
        assert_eq!(currency_id(), first);
        assert_eq!(currency_of(&txn).uuid.as_ref().unwrap().raw_uuid.len(), 16);
    }

    #[test]
    fn existing_security_uuid_is_kept() {
        let security_id = UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() };
        let currency_id = UuidProto { raw_uuid: Uuid::new_v4().as_bytes().to_vec() };
        let input = txn_with_security(bond(Some(security_id.clone()), Some(currency(Some(currency_id.clone())))));
        let txn = TransactionWrapper::new(input.clone());

        assert_eq!(security_of(&txn).uuid, Some(security_id));
        assert_eq!(currency_of(&txn).uuid, Some(currency_id));
        assert_eq!(txn.as_ref(), &input);
    }

    #[test]
    fn link_security_gets_no_uuid() {
        let link = SecurityProto {
            is_link: true,
            as_of: Some(txn_as_of()),
            settlement_currency: Some(Box::new(currency(None))),
            ..Default::default()
        };
        let txn = TransactionWrapper::new(txn_with_security(link.clone()));

        assert_eq!(security_of(&txn), &link);
        assert!(security_of(&txn).uuid.is_none());
        assert!(currency_of(&txn).uuid.is_none());
    }

    #[test]
    fn link_settlement_currency_gets_no_uuid() {
        let link_currency = SecurityProto { is_link: true, ..Default::default() };
        let txn = TransactionWrapper::new(txn_with_security(bond(None, Some(link_currency))));

        assert_eq!(security_of(&txn).uuid.as_ref().unwrap().raw_uuid.len(), 16);
        assert!(currency_of(&txn).is_link);
        assert!(currency_of(&txn).uuid.is_none());
    }
}
