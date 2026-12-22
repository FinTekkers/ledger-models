import { FieldProto } from "../../../fintekkers/models/position/field_pb";
import { BondDetailsProto, SecurityProto } from "../../../fintekkers/models/security/security_pb";
import type { UUIDProto } from "../../../fintekkers/models/util/uuid_pb";
import type { LocalTimestampProto } from "../../../fintekkers/models/util/local_timestamp_pb";
import { ZonedDateTime } from "../utils/datetime";
import { UUID } from "../utils/uuid";
import { localDateProtoToDate } from "../utils/date";
import { ProductTypeProto } from "../../../fintekkers/models/security/product_type_pb";
import type { IdentifierTypeProto } from "../../../fintekkers/models/security/identifier/identifier_type_pb";
import { Identifier } from "./identifier";
import { isDescendantOf } from "./product_hierarchy";
import type { DayCountConventionProto } from "../../../fintekkers/models/security/day_count_convention_pb";
import { resolveDayCount } from "./day_count";
import * as LinkCacheModule from "../../util/link-cache";
import LinkResolver from "../../util/link-resolver";
import { stampOwn } from "../../util/object-types";
import { SecurityMetricTypeProto } from "../../../fintekkers/models/security/security_metric_type_pb";
import { getSecurityMetricService } from "../../services/security-metric-service/SecurityMetricService";
import type { CallScheduleEntryProto } from "../../../fintekkers/models/security/bond/call_schedule_pb";
import { CallScheduleEntry } from "./call_schedule";
import { productClassFor } from "./product_class";
import { ModelValidationError, violation } from "../errors";
import { MissingSecurityId, type DateInput, type MetricResult, type MetricSeries, type SecurityMetricInput } from "./security_metric";

class Security {
  proto: SecurityProto;

  constructor(proto: SecurityProto) {
    this.proto = proto;
  }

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
  static linkOf(uuid: UUID, asOf: ZonedDateTime): SecurityProto {
    if (!uuid) throw new Error("uuid is required for linkOf");
    if (!asOf) throw new Error("asOf is required for linkOf; use linkOfLatest(uuid) for latest-version semantics");
    const proto = stampOwn(new SecurityProto());
    proto.setIsLink(true);
    proto.setUuid(Security._uuidToProto(uuid));
    proto.setAsOf(Security._zonedDateTimeToProto(asOf));
    return proto;
  }

  /**
   * Build a SecurityProto link reference (is_link=true) with only uuid set.
   * Resolution returns the latest version. Explicit escape hatch — most
   * callers should prefer linkOf(uuid, asOf).
   */
  static linkOfLatest(uuid: UUID): SecurityProto {
    if (!uuid) throw new Error("uuid is required for linkOfLatest");
    const proto = stampOwn(new SecurityProto());
    proto.setIsLink(true);
    proto.setUuid(Security._uuidToProto(uuid));
    return proto;
  }

  private static _uuidToProto(uuid: UUID): UUIDProto {
    return uuid.toUUIDProto();
  }

  private static _zonedDateTimeToProto(asOf: ZonedDateTime): LocalTimestampProto {
    return asOf.toProto();
  }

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
  async hydrate(resolver?: LinkResolver): Promise<this> {
    if (!this.proto.getIsLink()) return this;
    const uuidProto = this.proto.getUuid();
    if (!uuidProto) {
      throw new Error("Cannot hydrate a link-mode Security with no UUID set.");
    }
    const uuid = UUID.fromU8Array(uuidProto.getRawUuid_asU8());
    const asOfProto = this.proto.getAsOf() ?? undefined;
    const r = resolver ?? LinkResolver.getDefault();
    const resolved = await r.getSecurity(uuid, asOfProto);
    this.proto = resolved.proto;
    return this;
  }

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
  private ensureHydrated(): void {
    if (!this.proto.getIsLink()) return;
    const uuidProto = this.proto.getUuid();
    if (!uuidProto) {
      throw new Error("Cannot read fields on link-mode Security with no UUID set.");
    }
    const uuidKey = UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
    const asOfProto = this.proto.getAsOf();
    const asOf = asOfProto ? new ZonedDateTime(asOfProto) : null;
    const cached = LinkCacheModule.SECURITY.get(uuidKey, asOf);
    if (cached) {
      this.proto = cached;
      return;
    }
    throw new Error(
      `Cannot read fields on link-mode Security uuid=${uuidKey} `
      + `— LinkCache miss. Call \`await security.hydrate()\` first, `
      + `or pre-warm via LinkResolver. `
      + `See docs/adr/lazy-link-hydration.md.`
    );
  }

  /**
   * Resolve a link-mode SecurityProto to its full form from LinkCache, without
   * building a wrapper (LM-440). Pass the result to `Security.create` so the
   * subclass is chosen from the resolved product type, e.g. a Treasury link
   * becomes a BondSecurity. Cache-only, like `ensureHydrated`.
   *
   * A non-link input is returned unchanged. Returns null when the link has
   * no UUID or the cache misses.
   */
  static resolveLink(proto: SecurityProto): SecurityProto | null {
    if (!proto.getIsLink()) return proto;
    const uuidProto = proto.getUuid();
    if (!uuidProto) return null;
    const uuidKey = UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
    const asOfProto = proto.getAsOf();
    const asOf = asOfProto ? new ZonedDateTime(asOfProto) : null;
    const cached = LinkCacheModule.SECURITY.get(uuidKey, asOf);
    return cached && !cached.getIsLink() ? cached : null;
  }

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
  static create(proto: SecurityProto): Security {
    const productType = proto.getProductType();
    const ptName = (Object.keys(ProductTypeProto) as Array<keyof typeof ProductTypeProto>)
      .find(k => ProductTypeProto[k] === productType);

    // TIPS / FRN / MBS have dedicated wrappers with extension-specific accessors.
    if (productType === ProductTypeProto.TIPS) {
      const TIPSBond = require('./TIPSBond').default;
      return new TIPSBond(proto);
    }
    if (productType === ProductTypeProto.TREASURY_FRN) {
      const FloatingRateNote = require('./FloatingRateNote').default;
      return new FloatingRateNote(proto);
    }
    if (productType === ProductTypeProto.MORTGAGE_BACKED) {
      const MortgageBackedSecurity = require('./MortgageBackedSecurity').default;
      return new MortgageBackedSecurity(proto);
    }

    // Any other BOND descendant -> generic BondSecurity wrapper.
    if (ptName && isDescendantOf(ptName as string, 'BOND')) {
      const BondSecurity = require('./BondSecurity').default;
      return new BondSecurity(proto);
    }

    // INDEX descendants get the IndexSecurity wrapper.
    if (ptName && isDescendantOf(ptName as string, 'INDEX')) {
      const IndexSecurity = require('./IndexSecurity').default;
      return new IndexSecurity(proto);
    }

    return new Security(proto);
  }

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
  isBond(): this is import('./BondSecurity').default {
    const t = this.proto.getProductType();
    const ptName = (Object.keys(ProductTypeProto) as Array<keyof typeof ProductTypeProto>)
      .find(k => ProductTypeProto[k] === t);
    if (!ptName) return false;
    return isDescendantOf(ptName as string, 'BOND');
  }

  /**
   * Type guard: true iff this Security is a MortgageBackedSecurity (a
   * descendant of STRUCTURED_BOND in hierarchy.json — MBS_PASSTHROUGH today,
   * CMBS/ABS/CLO when those leaves become active).
   */
  isMbs(): this is import('./MortgageBackedSecurity').default {
    return this.proto.getProductType() === ProductTypeProto.MORTGAGE_BACKED;
  }

  /**
   * Type guard: true iff this Security is an IndexSecurity (any descendant
   * of INDEX in hierarchy.json — CPI_SERIES, SOFR_SERIES, EQUITY_INDEX, ...).
   */
  isIndex(): this is import('./IndexSecurity').default {
    const t = this.proto.getProductType();
    const ptName = (Object.keys(ProductTypeProto) as Array<keyof typeof ProductTypeProto>)
      .find(k => ProductTypeProto[k] === t);
    if (!ptName) return false;
    return isDescendantOf(ptName as string, 'INDEX');
  }

  /**
   * Runtime predicate: true iff this Security wraps a cash currency
   * (product_type == CURRENCY). No dedicated CashSecurity wrapper exists
   * yet so this isn't a TS type-guard — the return is base Security.
   */
  isCash(): boolean {
    return this.proto.getProductType() === ProductTypeProto.CURRENCY;
  }

  /**
   * Runtime predicate: true iff this Security wraps a stock-shape product
   * type (any descendant of STOCK in hierarchy.json — COMMON_STOCK,
   * PREFERRED_STOCK, ADR, ETF). No dedicated EquitySecurity wrapper exists
   * yet so this isn't a TS type-guard — the return is base Security.
   */
  isEquity(): boolean {
    const t = this.proto.getProductType();
    const ptName = (Object.keys(ProductTypeProto) as Array<keyof typeof ProductTypeProto>)
      .find(k => ProductTypeProto[k] === t);
    if (!ptName) return false;
    return isDescendantOf(ptName as string, 'STOCK');
  }

  /**
   * Runtime predicate: true iff this Security wraps an FX spot
   * (product_type == FX_SPOT). No dedicated FxSpotSecurity wrapper exists
   * yet so this isn't a TS type-guard — the return is base Security.
   */
  isFxSpot(): boolean {
    return this.proto.getProductType() === ProductTypeProto.FX_SPOT;
  }


  toString(): string {
    const ids = this.proto.getIsLink() ? [] : this.proto.getIdentifiersList();
    const idStr = ids && ids.length > 0
      ? new Identifier(ids[0]).toString()
      : '<no-identifier>';
    const issuer = this.proto.getIsLink() ? '<link>' : this.getIssuerName();
    return `ID[${this.getID().toString()}], ${idStr}[${issuer}]`;
  }

  getFields(): FieldProto[] {
    return [FieldProto.ID, FieldProto.SECURITY_ID, FieldProto.AS_OF, FieldProto.ASSET_CLASS, FieldProto.IDENTIFIER];
  }

  getField(field: FieldProto): any {
    switch (field) {
      case FieldProto.ID:
      case FieldProto.SECURITY_ID:
        return this.getID();
      case FieldProto.AS_OF:
        return this.getAsOf();
      case FieldProto.ASSET_CLASS:
        return this.getAssetClass();
      case FieldProto.PRODUCT_CLASS:
        return this.getProductClass();
      case FieldProto.PRODUCT_TYPE:
        return this.getProductType();
      case FieldProto.IDENTIFIER: {
        const list = this.proto.getIdentifiersList();
        return list && list.length > 0 ? new Identifier(list[0]) : null;
      }
      case FieldProto.TENOR:
      case FieldProto.ADJUSTED_TENOR:
        throw new Error('Not implemented yet');
      case FieldProto.MATURITY_DATE:
        // Any security type may carry bond_details dates. Mirrors Java's
        // Security.getField: null when unset, never a placeholder such as
        // 2999-12-31 (LM-441).
        return this.getMaturityDate();
      case FieldProto.ISSUE_DATE:
        // Null when unset, never a placeholder such as 1900-01-01 (LM-441).
        return this.getIssueDate();
      default:
        throw new Error(`Field not mapped in Security wrapper: ${field}`);
    }
  }

  getID(): UUID {
    const uuid = this.proto.getUuid();
    if (!uuid) throw new Error("UUID is required");
    return UUID.fromU8Array(uuid.getRawUuid_asU8());
  }

  /**
   * True iff this Security is a link reference (only the uuid is populated;
   * other fields should not be relied on). See docs/adr/is_link_pattern.md.
   * Pair with LinkResolver to hydrate to a full entity.
   */
  isLink(): boolean {
    return this.proto.getIsLink();
  }

  getAsOf(): ZonedDateTime {
    const asOf = this.proto.getAsOf();
    if (!asOf) throw new Error("AsOf is required");
    return new ZonedDateTime(asOf);
  }

  getAssetClass(): string {
    this.ensureHydrated();
    return this.proto.getAssetClass();
  }

  /**
   * The Java model class name for this security's product type, e.g.
   * BondSecurity, from catalog/fields.json (LM-634). Throws
   * UnmappedProductClassError when the product type has no row.
   */
  getProductClass(): string {
    this.ensureHydrated();
    return productClassFor(this.proto.getProductType());
  }

  getProductType(): string {
    this.ensureHydrated();
    const securityType = this.proto.getProductType();
    const securityTypeString = (Object.keys(ProductTypeProto) as Array<keyof typeof ProductTypeProto>).find(
      key => ProductTypeProto[key] === securityType
    );

    return securityTypeString || 'PRODUCT_TYPE_UNKNOWN';
  }

  /**
   * Returns every Identifier attached to this security as typed wrappers.
   * Empty list if none are set. Throws on a link-mode Security.
   */
  getIdentifiers(): Identifier[] {
    this.ensureHydrated();
    const list = this.proto.getIdentifiersList();
    if (!list) return [];
    return list.map(p => new Identifier(p));
  }

  /**
   * Returns the first Identifier matching the given IdentifierTypeProto,
   * or undefined if none is present. Throws on a link-mode Security.
   */
  getIdentifierByType(type: IdentifierTypeProto): Identifier | undefined {
    this.ensureHydrated();
    const list = this.proto.getIdentifiersList();
    if (!list) return undefined;
    const found = list.find(p => p.getIdentifierType() === type);
    return found ? new Identifier(found) : undefined;
  }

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
  getIssueDate(): Date | null {
    this.ensureHydrated();
    if (this.proto.hasEquityDetails()) {
      const equity = this.proto.getEquityDetails();
      return equity && equity.hasFirstTradeDate() ? localDateProtoToDate(equity.getFirstTradeDate()) : null;
    }
    const bond = this.getBondLikeDetails();
    const date = bond ? bond.getIssueDate() : undefined;
    return localDateProtoToDate(date);
  }

  /**
   * Returns bond_details.maturity_date if set, else null. Any security type
   * may carry it; on a security with no maturity (equity, cash, FX, ...)
   * this returns null rather than throwing or a placeholder date.
   */
  getMaturityDate(): Date | null {
    this.ensureHydrated();
    const bond = this.getBondLikeDetails();
    const date = bond ? bond.getMaturityDate() : undefined;
    return localDateProtoToDate(date);
  }

  /**
   * Returns bond_details.callable: true when the issuer may redeem the bond
   * before maturity (LM-465). False when there are no bond details.
   */
  isCallable(): boolean {
    this.ensureHydrated();
    const bond = this.getBondLikeDetails();
    return bond ? bond.getCallable() : false;
  }

  /**
   * Returns bond_details.call_date, the first date the issuer may redeem the
   * bond at par, or null when unset. It is not the maturity date:
   * getMaturityDate() stays the legal final maturity (LM-465).
   * The field is deprecated by LM-550 (use getCallSchedule()); this getter
   * stays pass-through and never reads the schedule.
   */
  getCallDate(): Date | null {
    this.ensureHydrated();
    const bond = this.getBondLikeDetails();
    return bond && bond.hasCallDate() ? localDateProtoToDate(bond.getCallDate()) : null;
  }

  /**
   * Returns bond_details.call_schedule (LM-550), in stored order. Empty when
   * there are no bond details or no entries. Never derived from call_date.
   */
  getCallSchedule(): CallScheduleEntry[] {
    this.ensureHydrated();
    const bond = this.getBondLikeDetails();
    if (!bond) return [];
    return bond.getCallScheduleList().map((p: CallScheduleEntryProto) => CallScheduleEntry.fromProto(p));
  }

  /**
   * Replaces bond_details.call_schedule with `entries`, in the given order;
   * an empty array clears it. Creates bond_details if missing. Does not sort,
   * validate or touch call_date.
   *
   * Throws ModelValidationError naming bond_details.call_schedule on a link
   * that is not hydrated: hydration replaces the proto, so the write would be
   * lost, and a sync setter cannot hydrate first.
   */
  setCallSchedule(entries: CallScheduleEntry[]): void {
    if (this.proto.getIsLink()) {
      const raw = this.proto.getUuid()?.getRawUuid_asU8();
      const id = raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
      throw new ModelValidationError([violation('bond_details.call_schedule', id,
        'cannot set the call schedule on a link-mode security; set it on the full security')]);
    }
    const protos = entries.map((e) => e.toProto());
    let bond: BondDetailsProto | undefined = this.proto.getBondDetails();
    if (!bond) {
      bond = new BondDetailsProto();
      this.proto.setBondDetails(bond);
    }
    bond.setCallScheduleList(protos);
  }

  /**
   * Returns the bond's day-count convention: bond_details.day_count when set
   * (UNKNOWN_DAY_COUNT counts as unset), else the product default from
   * hierarchy.json default_day_count, else UNKNOWN_DAY_COUNT. Never guesses a
   * convention (LM-498, docs/adr/day_count_convention.md).
   */
  getDayCount(): DayCountConventionProto {
    this.ensureHydrated();
    return resolveDayCount(this.proto);
  }

  /**
   * Returns the canonical bond_details sub-message if set, else undefined.
   * TIPS and FRN extras live in their own tips_extension / frn_extension
   * fields and co-exist with bond_details.
   */
  protected getBondLikeDetails(): any | undefined {
    if (typeof this.proto.getBondDetails !== 'function') return undefined;
    return this.proto.getBondDetails() ?? undefined;
  }

  getIssuerName(): string {
    this.ensureHydrated();
    return this.proto.getIssuerName();
  }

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
  isDeleted(asOf: Date = new Date()): boolean {
    if (!this.proto.hasValidTo()) return false;
    const validToProto = this.proto.getValidTo();
    if (!validToProto) return false;
    const ts = validToProto.getTimestamp();
    if (!ts) return false;
    const validToMs = ts.getSeconds() * 1000 + Math.floor(ts.getNanos() / 1e6);
    return validToMs < asOf.getTime();
  }

  /**
   * The UUID metrics are looked up by. A link-mode Security is never
   * hydrated: its UUID is enough. No UUID is a MissingSecurityId.
   */
  private metricSecurityId(): UUID {
    const uuid = UUID.fromUUIDProto(this.proto.getUuid());
    if (!uuid) throw new MissingSecurityId();
    return uuid;
  }

  /**
   * The latest value of `metric` on or before `on` (default today), through
   * the process-wide `getSecurityMetricService()` (LM-485). Undefined when
   * there is no point on or before `on` (absent is never 0).
   *
   *   const shares = await spy.getMetric('SHARES_OUTSTANDING', '2026-11-23');
   *   shares?.value; shares?.date; shares?.ageDays;
   */
  async getMetric(metric: SecurityMetricInput, on?: DateInput): Promise<MetricResult | undefined> {
    const uuid = this.metricSecurityId();
    const results = await getSecurityMetricService().get(metric, [uuid], on);
    return results.get(uuid.toString());
  }

  /** Every point of `metric` from `from` to `to` (default today), both inclusive, in date order (LM-485). */
  async getMetricHistory(metric: SecurityMetricInput, from: DateInput, to?: DateInput): Promise<MetricSeries> {
    const uuid = this.metricSecurityId();
    return getSecurityMetricService().getHistory(metric, uuid, from, to);
  }

  /** `getMetric(SHARES_OUTSTANDING, on)`. */
  sharesOutstanding(on?: DateInput): Promise<MetricResult | undefined> {
    return this.getMetric(SecurityMetricTypeProto.SHARES_OUTSTANDING, on);
  }

  /** `getMetric(NAV_PER_SHARE, on)`. */
  navPerShare(on?: DateInput): Promise<MetricResult | undefined> {
    return this.getMetric(SecurityMetricTypeProto.NAV_PER_SHARE, on);
  }

  /** `getMetric(TOTAL_NET_ASSETS, on)`. */
  totalNetAssets(on?: DateInput): Promise<MetricResult | undefined> {
    return this.getMetric(SecurityMetricTypeProto.TOTAL_NET_ASSETS, on);
  }

  /** `getMetricHistory(SHARES_OUTSTANDING, from, to)`. */
  sharesOutstandingHistory(from: DateInput, to?: DateInput): Promise<MetricSeries> {
    return this.getMetricHistory(SecurityMetricTypeProto.SHARES_OUTSTANDING, from, to);
  }

  /** `getMetricHistory(NAV_PER_SHARE, from, to)`. */
  navPerShareHistory(from: DateInput, to?: DateInput): Promise<MetricSeries> {
    return this.getMetricHistory(SecurityMetricTypeProto.NAV_PER_SHARE, from, to);
  }

  /** `getMetricHistory(TOTAL_NET_ASSETS, from, to)`. */
  totalNetAssetsHistory(from: DateInput, to?: DateInput): Promise<MetricSeries> {
    return this.getMetricHistory(SecurityMetricTypeProto.TOTAL_NET_ASSETS, from, to);
  }

  equals(other: Security): boolean {
    if (other instanceof Security) {
      return this.getID().equals(other.getID());
    } else {
      return false;
    }
  }
}

export default Security;
