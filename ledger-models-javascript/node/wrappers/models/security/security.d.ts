import { FieldProto } from "../../../fintekkers/models/position/field_pb";
import { SecurityProto } from "../../../fintekkers/models/security/security_pb";
import { ZonedDateTime } from "../utils/datetime";
import { UUID } from "../utils/uuid";
import type { IdentifierTypeProto } from "../../../fintekkers/models/security/identifier/identifier_type_pb";
import { Identifier } from "./identifier";
import type { DayCountConventionProto } from "../../../fintekkers/models/security/day_count_convention_pb";
import LinkResolver from "../../util/link-resolver";
import { CallScheduleEntry } from "./call_schedule";
import { type DateInput, type MetricResult, type MetricSeries, type SecurityMetricInput } from "./security_metric";
declare class Security {
    proto: SecurityProto;
    constructor(proto: SecurityProto);
    /**
     * Build a SecurityProto link reference (is_link=true) with uuid and as_of
     * populated. Use this whenever you embed a Security inside another message
     * that itself carries an as_of (Position, Transaction, Price, etc.) — the
     * link MUST carry the same as_of as the parent so the resolver hydrates
     * the correct point-in-time vintage. See docs/adr/is_link_pattern.md.
     *
     * @param uuid The Security UUID to reference.
     * @param asOf The as-of timestamp; required. For "always latest" semantics
     *             use linkOfLatest(uuid) instead.
     */
    static linkOf(uuid: UUID, asOf: ZonedDateTime): SecurityProto;
    /**
     * Build a SecurityProto link reference (is_link=true) with only uuid set.
     * Resolution returns the latest version. Explicit escape hatch — most
     * callers should prefer linkOf(uuid, asOf).
     */
    static linkOfLatest(uuid: UUID): SecurityProto;
    private static _uuidToProto;
    private static _zonedDateTimeToProto;
    /**
     * Async hydration — fetches the full proto via the default
     * `LinkResolver` (or one you pass in) and swaps it onto this wrapper.
     * Returns `this` so it can be chained.
     *
     *   const sec = await new Security(linkProto).hydrate();
     *   console.log(sec.getIssuerName());
     *
     * Mirrors the Java / Python / Rust auto-resolve story — except in TS
     * the fetch is necessarily async (no sync-from-async bridge in
     * idiomatic Node.js), so the user pays one extra `await`. The default
     * resolver is the process-wide singleton from
     * `LinkResolver.getDefault()`; override per call by passing your own.
     *
     * On a non-link wrapper, this is a no-op and returns immediately.
     */
    hydrate(resolver?: LinkResolver): Promise<this>;
    /**
     * Lazy hydration. If this Security is in link mode, swap in the resolved
     * proto from LinkCache. On cache miss, throws — caller must pre-warm via
     * LinkResolver or call `hydrate()` first. See docs/adr/lazy-link-hydration.md.
     *
     * TS variant is cache-only (no sync fetcher hook) because the gRPC stubs
     * are async and chaining the resolver into every getter would force every
     * accessor to become async. Pre-warming through LinkResolver / `hydrate()`
     * keeps the sync getter API.
     */
    private ensureHydrated;
    /**
     * Resolve a link-mode SecurityProto to its full form from LinkCache, without
     * building a wrapper (LM-440). Pass the result to `Security.create` so the
     * subclass is chosen from the resolved product type, e.g. a Treasury link
     * becomes a BondSecurity. Cache-only, like `ensureHydrated`.
     *
     * A non-link input is returned unchanged. Returns null when the link has
     * no UUID or the cache misses.
     */
    static resolveLink(proto: SecurityProto): SecurityProto | null;
    /**
     * Factory method to create the appropriate Security subclass based on
     * the proto's product_type. Dispatch rules:
     *   - TIPS                       -> TIPSBond
     *   - TREASURY_FRN               -> FloatingRateNote
     *   - MORTGAGE_BACKED            -> MortgageBackedSecurity
     *   - any other descendant of BOND in hierarchy.json -> BondSecurity
     *   - any descendant of INDEX in hierarchy.json     -> IndexSecurity
     *   - everything else (equity, cash, fx, etc.)       -> base Security
     */
    static create(proto: SecurityProto): Security;
    /**
     * Type guard: true iff this Security is a BondSecurity (under BOND,
     * e.g. TIPS or TREASURY_FRN). Use to narrow before calling bond-specific getters:
     *
     *   if (sec.isBond()) {
     *     // sec: BondSecurity here — TS knows about getCouponRate(), etc.
     *     console.log(sec.getMaturityDate());
     *   }
     *
     * Implemented as a runtime check on the proto's securityType so it
     * works regardless of how the wrapper was constructed.
     */
    isBond(): this is import('./BondSecurity').default;
    /**
     * Type guard: true iff this Security is a MortgageBackedSecurity (a
     * descendant of STRUCTURED_BOND in hierarchy.json — MBS_PASSTHROUGH today,
     * CMBS/ABS/CLO when those leaves become active).
     */
    isMbs(): this is import('./MortgageBackedSecurity').default;
    /**
     * Type guard: true iff this Security is an IndexSecurity (any descendant
     * of INDEX in hierarchy.json — CPI_SERIES, SOFR_SERIES, EQUITY_INDEX, ...).
     */
    isIndex(): this is import('./IndexSecurity').default;
    /**
     * Runtime predicate: true iff this Security wraps a cash currency
     * (product_type == CURRENCY). No dedicated CashSecurity wrapper exists
     * yet so this isn't a TS type-guard — the return is base Security.
     */
    isCash(): boolean;
    /**
     * Runtime predicate: true iff this Security wraps a stock-shape product
     * type (any descendant of STOCK in hierarchy.json — COMMON_STOCK,
     * PREFERRED_STOCK, ADR, ETF). No dedicated EquitySecurity wrapper exists
     * yet so this isn't a TS type-guard — the return is base Security.
     */
    isEquity(): boolean;
    /**
     * Runtime predicate: true iff this Security wraps an FX spot
     * (product_type == FX_SPOT). No dedicated FxSpotSecurity wrapper exists
     * yet so this isn't a TS type-guard — the return is base Security.
     */
    isFxSpot(): boolean;
    toString(): string;
    getFields(): FieldProto[];
    getField(field: FieldProto): any;
    getID(): UUID;
    /**
     * True iff this Security is a link reference (only the uuid is populated;
     * other fields should not be relied on). See docs/adr/is_link_pattern.md.
     * Pair with LinkResolver to hydrate to a full entity.
     */
    isLink(): boolean;
    getAsOf(): ZonedDateTime;
    getAssetClass(): string;
    /**
     * The Java model class name for this security's product type, e.g.
     * BondSecurity, from catalog/fields.json (LM-634). Throws
     * UnmappedProductClassError when the product type has no row.
     */
    getProductClass(): string;
    getProductType(): string;
    /**
     * Returns every Identifier attached to this security as typed wrappers.
     * Empty list if none are set. Throws on a link-mode Security.
     */
    getIdentifiers(): Identifier[];
    /**
     * Returns the first Identifier matching the given IdentifierTypeProto,
     * or undefined if none is present. Throws on a link-mode Security.
     */
    getIdentifierByType(type: IdentifierTypeProto): Identifier | undefined;
    /**
     * Returns the issue date if set, else null. Per-type semantic:
     *   - Bond / TIPS / FRN: auction date (bond_details.issue_date).
     *   - Equity (equity_details set): equity_details.first_trade_date, the IPO
     *     or first trade date; null when unset. Never reads
     *     bond_details.issue_date (LM-633).
     *   - CPI series: first observation date.
     *   - Cash / FX: typically null.
     *
     * Returns null, rather than throwing, when the date is unset: an equity
     * with no first_trade_date, or cash/etc. with no bond_details.issue_date.
     * Never a placeholder such as 1970-01-01. Issue date is optional on the
     * base Security. For bond-specific code paths, prefer narrowing first via
     * isBond() and calling BondSecurity.getIssueDate() (which is non-nullable
     * on a properly-formed bond).
     */
    getIssueDate(): Date | null;
    /**
     * Returns bond_details.maturity_date if set, else null. Any security type
     * may carry it; on a security with no maturity (equity, cash, FX, ...)
     * this returns null rather than throwing or a placeholder date.
     */
    getMaturityDate(): Date | null;
    /**
     * Returns bond_details.callable: true when the issuer may redeem the bond
     * before maturity (LM-465). False when there are no bond details.
     */
    isCallable(): boolean;
    /**
     * Returns bond_details.call_date, the first date the issuer may redeem the
     * bond at par, or null when unset. It is not the maturity date:
     * getMaturityDate() stays the legal final maturity (LM-465).
     * The field is deprecated by LM-550 (use getCallSchedule()); this getter
     * stays pass-through and never reads the schedule.
     */
    getCallDate(): Date | null;
    /**
     * Returns bond_details.call_schedule (LM-550), in stored order. Empty when
     * there are no bond details or no entries. Never derived from call_date.
     */
    getCallSchedule(): CallScheduleEntry[];
    /**
     * Replaces bond_details.call_schedule with `entries`, in the given order;
     * an empty array clears it. Creates bond_details if missing. Does not sort,
     * validate or touch call_date.
     *
     * Throws ModelValidationError naming bond_details.call_schedule on a link
     * that is not hydrated: hydration replaces the proto, so the write would be
     * lost, and a sync setter cannot hydrate first.
     */
    setCallSchedule(entries: CallScheduleEntry[]): void;
    /**
     * Returns the bond's day-count convention: bond_details.day_count when set
     * (UNKNOWN_DAY_COUNT counts as unset), else the product default from
     * hierarchy.json default_day_count, else UNKNOWN_DAY_COUNT. Never guesses a
     * convention (LM-498, docs/adr/day_count_convention.md).
     */
    getDayCount(): DayCountConventionProto;
    /**
     * Returns the canonical bond_details sub-message if set, else undefined.
     * TIPS and FRN extras live in their own tips_extension / frn_extension
     * fields and co-exist with bond_details.
     */
    protected getBondLikeDetails(): any | undefined;
    getIssuerName(): string;
    /**
     * Time-based soft-delete check. A Security is considered deleted iff it
     * carries a `valid_to` that has already elapsed at `asOf`. A future-dated
     * `valid_to` means the row is still live today and becomes deleted
     * automatically when `asOf` catches up. An unset `valid_to` is always
     * active.
     *
     * Canonical soft-delete check across the platform — the predecessor
     * `SecurityProto.deleted_at` field has been removed (tag 15 reserved).
     * See /specs/soft-delete-validto-collapse.md
     * (FinTekkers/second-brain#316).
     */
    isDeleted(asOf?: Date): boolean;
    /**
     * The UUID metrics are looked up by. A link-mode Security is never
     * hydrated: its UUID is enough. No UUID is a MissingSecurityId.
     */
    private metricSecurityId;
    /**
     * The latest value of `metric` on or before `on` (default today), through
     * the process-wide `getSecurityMetricService()` (LM-485). Undefined when
     * there is no point on or before `on` (absent is never 0).
     *
     *   const shares = await spy.getMetric('SHARES_OUTSTANDING', '2026-11-23');
     *   shares?.value; shares?.date; shares?.ageDays;
     */
    getMetric(metric: SecurityMetricInput, on?: DateInput): Promise<MetricResult | undefined>;
    /** Every point of `metric` from `from` to `to` (default today), both inclusive, in date order (LM-485). */
    getMetricHistory(metric: SecurityMetricInput, from: DateInput, to?: DateInput): Promise<MetricSeries>;
    /** `getMetric(SHARES_OUTSTANDING, on)`. */
    sharesOutstanding(on?: DateInput): Promise<MetricResult | undefined>;
    /** `getMetric(NAV_PER_SHARE, on)`. */
    navPerShare(on?: DateInput): Promise<MetricResult | undefined>;
    /** `getMetric(TOTAL_NET_ASSETS, on)`. */
    totalNetAssets(on?: DateInput): Promise<MetricResult | undefined>;
    /** `getMetricHistory(SHARES_OUTSTANDING, from, to)`. */
    sharesOutstandingHistory(from: DateInput, to?: DateInput): Promise<MetricSeries>;
    /** `getMetricHistory(NAV_PER_SHARE, from, to)`. */
    navPerShareHistory(from: DateInput, to?: DateInput): Promise<MetricSeries>;
    /** `getMetricHistory(TOTAL_NET_ASSETS, from, to)`. */
    totalNetAssetsHistory(from: DateInput, to?: DateInput): Promise<MetricSeries>;
    equals(other: Security): boolean;
}
export default Security;
