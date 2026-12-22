import { promisify } from 'util';
import * as grpc from '@grpc/grpc-js';

import Price from '../../models/price/Price';
import { PositionFilter } from '../../models/position/positionfilter';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { DateRangeProto } from '../../../fintekkers/models/util/date_range_pb';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import type { PriceProto } from '../../../fintekkers/models/price/price_pb';
import type { PriceSourceProto } from '../../../fintekkers/models/price/price_source_pb';
import type { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';

import { PriceClient } from '../../../fintekkers/services/price-service/price_service_grpc_pb';
import { PriceHorizonProto, QueryPriceRequestProto } from '../../../fintekkers/requests/price/query_price_request_pb';
import type { QueryPriceResponseProto } from '../../../fintekkers/requests/price/query_price_response_pb';
import { CreatePriceRequestProto } from '../../../fintekkers/requests/price/create_price_request_pb';
import type { CreatePriceResponseProto } from '../../../fintekkers/requests/price/create_price_response_pb';

import { UUID } from '../../models/utils/uuid';
import * as dt from '../../models/utils/datetime';
import EnvConfig from '../../models/utils/requestcontext';
import { Service, target, type Endpoint } from '../../util/serviceaddress';
import LinkResolver from '../../util/link-resolver';
import * as LinkCacheModule from '../../util/link-cache';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { stamp } from '../../util/object-types';
import { latest, matchesSources, selectClose, type ClosePrice } from '../../models/price/priceSelection';

/** The largest `limit` searchRange sends on one request. */
export const MAX_SEARCH_RESULTS = 10_000;

/** The `limit` getPrice and getClosePrice send on each page request (LM-532). */
const PAGE_LIMIT = 1_000;

const WEEK_SECONDS = 7 * 24 * 60 * 60;
const DAY_SECONDS = 24 * 60 * 60;

export interface PriceSearchRangeOptions {
  /** First as_of in the range, inclusive. */
  start: LocalTimestampProto;
  /** Last as_of in the range, inclusive. */
  end: LocalTimestampProto;
  /** Rows per request, 1..MAX_SEARCH_RESULTS. Default MAX_SEARCH_RESULTS. */
  limit?: number;
  /** The request's as_of. Default: now, taken once for every window. */
  asOf?: LocalTimestampProto;
  /**
   * Sent as price_sources on every window, and applied to the rows (LM-532).
   * Default: every source except TRADE_REPORT.
   */
  sources?: PriceSourceProto[];
}

/** The largest `limit` the int32 proto field holds. */
const MAX_INT32 = 2_147_483_647;

/**
 * Optional fields search() sends (LM-661). Each one, when set, is copied to
 * the QueryPriceRequestProto field of the same name, as its proto comment
 * defines it; when unset, the field is not written, so the request is
 * exactly the one search() sent before these options existed.
 */
export interface PriceSearchOptions {
  /**
   * `limit`: caps the total items across the Search stream. An integer in
   * 1..2^31-1. search() reads one stream, so it never sends a second page.
   */
  limit?: number;
  /**
   * `date_range`: sent as a stamped copy; the caller's object is not
   * changed. Leave `start` unset for an open-start query. Not with `horizon`.
   */
  dateRange?: DateRangeProto;
  /** `horizon`, e.g. PRICE_HORIZON_MAX. Not with `dateRange`. */
  horizon?: PriceHorizonProto;
}

export type PriceSearchErrorCode =
  | 'INVALID_ARGUMENT'  // bad limit, start after end, or both dateRange and horizon
  | 'SERVER_REPORTED'   // a response had an entry in errors_or_warnings
  | 'UNSPLITTABLE'      // more than `limit` prices at one timestamp
  | 'OUT_OF_RANGE';     // a price to keep lies outside its date_range

export class PriceSearchError extends Error {
  readonly code: PriceSearchErrorCode;
  readonly messages: string[];

  constructor(code: PriceSearchErrorCode, messages: string[]) {
    super(`${code}: ${messages.join('; ')}`);
    this.name = 'PriceSearchError';
    this.code = code;
    this.messages = messages;
    Object.setPrototypeOf(this, PriceSearchError.prototype);
  }
}

interface WindowResult {
  prices: PriceProto[];
  /** The server capped this window: truncated, row_cap or next_page_token. */
  capped: boolean;
  /** Text of every entry in errors_or_warnings. */
  reported: string[];
}

const NANOS_PER_SECOND = BigInt(1_000_000_000);

function toNanos(ts: LocalTimestampProto): bigint {
  const timestamp = ts.getTimestamp();
  if (!timestamp) {
    throw new PriceSearchError('INVALID_ARGUMENT', ['start and end need a timestamp']);
  }
  return BigInt(timestamp.getSeconds()) * NANOS_PER_SECOND + BigInt(timestamp.getNanos());
}

/** `like` with its timestamp set to `nanos`; the time zone is kept. */
function fromNanos(nanos: bigint, like: LocalTimestampProto): LocalTimestampProto {
  // Floor division: Timestamp nanos are never negative, even before 1970.
  let seconds = nanos / NANOS_PER_SECOND;
  let rest = nanos % NANOS_PER_SECOND;
  if (rest < BigInt(0)) {
    rest += NANOS_PER_SECOND;
    seconds -= BigInt(1);
  }
  const timestamp = new Timestamp();
  timestamp.setSeconds(Number(seconds));
  timestamp.setNanos(Number(rest));
  return like.cloneMessage().setTimestamp(timestamp);
}

function secondsOf(p: PriceProto): number | undefined {
  return p.getAsOf()?.getTimestamp()?.getSeconds();
}

function utcTimestamp(seconds: number, nanos: number): LocalTimestampProto {
  return new LocalTimestampProto()
    .setTimestamp(new Timestamp().setSeconds(seconds).setNanos(nanos))
    .setTimeZone('UTC');
}

/** Seconds since the epoch at 00:00:00Z of `date` (YYYY-MM-DD); throws on any other shape. */
function utcDayStart(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const millis = match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : NaN;
  if (!match || new Date(millis).toISOString().slice(0, 10) !== date) {
    throw new Error(`date must be a calendar date as YYYY-MM-DD, got '${date}'`);
  }
  return millis / 1000;
}

/**
 * The Search request search() sends (LM-661): as_of, the filter, `sources`
 * as price_sources, and each option that is set. With no options it is
 * today's request.
 *
 * Throws PriceSearchError INVALID_ARGUMENT when `limit` is not an integer in
 * 1..2^31-1, or when both `dateRange` and `horizon` are set (they share the
 * time_range oneof).
 */
export function buildPriceSearchRequest(
  asOf: LocalTimestampProto,
  positionFilter: PositionFilter,
  sources: PriceSourceProto[] = [],
  options: PriceSearchOptions = {},
): QueryPriceRequestProto {
  const { limit, dateRange, horizon } = options;
  if (limit != null && (!Number.isInteger(limit) || limit < 1 || limit > MAX_INT32)) {
    throw new PriceSearchError('INVALID_ARGUMENT', [`limit must be an integer in 1..${MAX_INT32}, got ${limit}`]);
  }
  if (dateRange != null && horizon != null) {
    throw new PriceSearchError('INVALID_ARGUMENT', ['set dateRange or horizon, not both']);
  }

  const searchRequest = new QueryPriceRequestProto();
  stamp(searchRequest, ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST);
  searchRequest.setAsOf(asOf);
  searchRequest.setSearchPriceInput(positionFilter.toProto());
  searchRequest.setPriceSourcesList(sources);
  if (limit != null) {
    searchRequest.setLimit(limit);
  }
  if (dateRange != null) {
    searchRequest.setDateRange(stamp(dateRange.cloneMessage(), ObjectTypeProto.OBJECT_TYPE_DATE_RANGE));
  }
  if (horizon != null) {
    searchRequest.setHorizon(horizon);
  }
  return searchRequest;
}

function messageText(detail: { getMessageForDeveloper(): string; getMessageForUser(): string } | undefined): string {
  return detail?.getMessageForDeveloper() || detail?.getMessageForUser() || 'no message';
}

class PriceService {
  private client: PriceClient;

  /**
   * `endpoint` (LM-532) targets that address instead of the one the
   * environment gives, e.g. `resolve(Service.PRICE, env)`; plaintext when
   * `endpoint.plaintext`, as EnvConfig treats loopback hosts.
   */
  constructor(apiKey?: string, endpoint?: Endpoint) {
    if (endpoint) {
      const credentials = endpoint.plaintext ? grpc.credentials.createInsecure() : grpc.credentials.createSsl();
      this.client = new PriceClient(target(endpoint), credentials, { interceptors: apiKey ? [apiKeyInterceptor(apiKey)] : [] });
    } else if (apiKey) {
      const { credentials, interceptors } = EnvConfig.getAuthenticatedClientOptions(apiKey, Service.PRICE);
      this.client = new PriceClient(EnvConfig.urlFor(Service.PRICE), credentials, { interceptors });
    } else {
      this.client = new PriceClient(EnvConfig.urlFor(Service.PRICE), EnvConfig.credentialsFor(Service.PRICE));
    }
  }

  close(): void {
    this.client.close();
  }

  async validateCreateOrUpdate(price: Price | PriceProto): Promise<SummaryProto> {
    const priceProto = price instanceof Price ? price.proto : price;

    const createRequest = new CreatePriceRequestProto();
    stamp(createRequest, ObjectTypeProto.OBJECT_TYPE_CREATE_PRICE_REQUEST);
    createRequest.setCreatePriceInput(priceProto);

    const validateAsync = promisify(this.client.validateCreateOrUpdate.bind(this.client));
    const response = await validateAsync(createRequest);
    return response as SummaryProto;
  }

  async createOrUpdate(price: Price | PriceProto): Promise<CreatePriceResponseProto> {
    const priceProto = price instanceof Price ? price.proto : price;

    const createRequest = new CreatePriceRequestProto();
    stamp(createRequest, ObjectTypeProto.OBJECT_TYPE_CREATE_PRICE_REQUEST);
    createRequest.setCreatePriceInput(priceProto);

    const createAsync = promisify(this.client.createOrUpdate.bind(this.client));
    const response = await createAsync(createRequest) as CreatePriceResponseProto;
    // Write-through to LinkCache. price_response is a repeated field.
    for (const persisted of response.getPriceResponseList()) {
      const uuidProto = persisted.getUuid();
      const asOfProto = persisted.getAsOf();
      if (uuidProto && asOfProto) {
        const uuidKey = UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
        LinkCacheModule.PRICE.put(uuidKey, persisted, new dt.ZonedDateTime(asOfProto));
      }
    }
    return response;
  }

  async searchPriceAsOfNow(positionFilter: PositionFilter): Promise<Price[]> {
    const now = dt.ZonedDateTime.now().toProto();
    return this.search(now, positionFilter);
  }

  /**
   * Search for prices matching the given filter, returning Price wrapper objects.
   *
   * `sources` (LM-532) is sent as price_sources and applied to the rows, as
   * today's server ignores it. Default: every source except TRADE_REPORT.
   *
   * `options` (LM-661) sets limit, date_range or horizon; see
   * PriceSearchOptions and buildPriceSearchRequest. One stream is read and
   * next_page_token is not followed. Bad options reject with
   * PriceSearchError INVALID_ARGUMENT and send nothing.
   */
  async search(
    asOf: LocalTimestampProto,
    positionFilter: PositionFilter,
    sources: PriceSourceProto[] = [],
    options?: PriceSearchOptions,
  ): Promise<Price[]> {
    const searchRequest = buildPriceSearchRequest(asOf, positionFilter, sources, options);

    const tmpClient = this.client;
    const results: Price[] = [];

    async function processStreamSynchronously(): Promise<Price[]> {
      const stream = tmpClient.search(searchRequest);

      return new Promise<Price[]>((resolve, reject) => {
        stream.on('data', (response: QueryPriceResponseProto) => {
          response.getPriceResponseList().forEach((priceProto) => {
            if (matchesSources(priceProto, sources)) results.push(new Price(priceProto));
          });
        });

        stream.on('end', () => {
          resolve(results);
        });

        stream.on('error', (err) => {
          console.error('Error in the price stream:', err);
          reject(err);
        });
      });
    }

    return await processStreamSynchronously();
  }

  /**
   * Every price matching the filter with an as_of in [start, end], read in
   * chunks of at most `limit` rows (LM-494). search() sends no limit, so the
   * server applies its default cap and the caller silently gets the newest
   * rows only; this method never returns partial data.
   *
   * Each request sets `limit` and `date_range`. A window that comes back
   * full is discarded and split in half, until every window fits. Windows
   * never overlap and every split halves one, so the read always ends and
   * never asks for the same window twice.
   *
   * Rejects with PriceSearchError:
   * - INVALID_ARGUMENT: `limit` is not an integer in 1..MAX_SEARCH_RESULTS,
   *   or start is after end. No request is sent.
   * - SERVER_REPORTED: a response had an entry in errors_or_warnings.
   * - UNSPLITTABLE: more than `limit` prices share one timestamp.
   * - OUT_OF_RANGE: a window's rows include a price whose as_of is outside
   *   that window, so the server is not honouring date_range.
   * A gRPC stream error rejects unchanged, as in search().
   *
   * `options.sources` is sent on every window and applied to the rows only
   * after all windows are read, so the splitting counts every row the server
   * returned (LM-532).
   *
   * Server requirement: a server that returns fewer rows than asked must
   * say so with `truncated`, `row_cap` or `next_page_token`. A server that
   * cuts rows with none of those signals cannot be detected here.
   */
  async searchRange(positionFilter: PositionFilter, options: PriceSearchRangeOptions): Promise<Price[]> {
    const limit = options.limit ?? MAX_SEARCH_RESULTS;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_RESULTS) {
      throw new PriceSearchError('INVALID_ARGUMENT', [`limit must be an integer in 1..${MAX_SEARCH_RESULTS}, got ${limit}`]);
    }
    const startNanos = toNanos(options.start);
    const endNanos = toNanos(options.end);
    if (startNanos > endNanos) {
      throw new PriceSearchError('INVALID_ARGUMENT', ['start is after end']);
    }
    const asOf = options.asOf ?? dt.ZonedDateTime.now().toProto();
    const sources = options.sources ?? [];
    const filterProto = positionFilter.toProto();

    const kept: PriceProto[] = [];
    // LIFO: the left half is pushed last, so windows finish oldest first.
    const windows: Array<[bigint, bigint]> = [[startNanos, endNanos]];
    while (windows.length > 0) {
      const [s, e] = windows.pop()!;

      const request = new QueryPriceRequestProto();
      stamp(request, ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST);
      request.setAsOf(asOf);
      request.setSearchPriceInput(filterProto);
      request.setLimit(limit);
      request.setPriceSourcesList(sources);
      const dateRange = new DateRangeProto();
      stamp(dateRange, ObjectTypeProto.OBJECT_TYPE_DATE_RANGE);
      dateRange.setStart(fromNanos(s, options.start));
      dateRange.setEnd(fromNanos(e, options.start));
      request.setDateRange(dateRange);

      const result = await this.streamWindow(request);
      if (result.reported.length > 0) {
        throw new PriceSearchError('SERVER_REPORTED', result.reported);
      }
      // A window holding exactly `limit` rows may have more, so it splits;
      // one timestamp cannot split, and without a cap signal it is complete.
      if (!result.capped && (result.prices.length < limit || s === e)) {
        const outside = result.prices.find((p) => {
          const at = p.getAsOf();
          return at?.getTimestamp() !== undefined && (toNanos(at) < s || toNanos(at) > e);
        });
        if (outside) {
          throw new PriceSearchError('OUT_OF_RANGE', ['the server returned a price outside the requested date_range']);
        }
        kept.push(...result.prices);
        continue;
      }
      if (s === e) {
        throw new PriceSearchError('UNSPLITTABLE', [`more than ${limit} prices at one timestamp`]);
      }
      const m = s + (e - s) / BigInt(2);
      windows.push([m + BigInt(1), e]);
      windows.push([s, m]);
    }

    // Windows are disjoint, so this de-dupe is only a safety net.
    const seen = new Set<string>();
    const prices: Price[] = [];
    for (const priceProto of kept) {
      if (!matchesSources(priceProto, sources)) continue;
      const uuid = priceProto.getUuid();
      if (uuid) {
        const key = UUID.fromU8Array(uuid.getRawUuid_asU8()).toString();
        if (seen.has(key)) continue;
        seen.add(key);
      }
      prices.push(new Price(priceProto));
    }
    return prices;
  }

  /** Streams one searchRange window, collecting rows and server signals. */
  private streamWindow(request: QueryPriceRequestProto): Promise<WindowResult> {
    const stream = this.client.search(request);
    const result: WindowResult = { prices: [], capped: false, reported: [] };

    return new Promise<WindowResult>((resolve, reject) => {
      stream.on('data', (response: QueryPriceResponseProto) => {
        result.prices.push(...response.getPriceResponseList());
        if (response.getTruncated() || response.getRowCap() > 0 || response.getNextPageToken() !== '') {
          result.capped = true;
        }
        const summary = response.getErrorsOrWarnings();
        if (summary) {
          summary.getErrorsList().forEach((error) => result.reported.push(messageText(error.getDetail())));
          summary.getWarningsList().forEach((warning) => result.reported.push(messageText(warning.getDetail())));
        }
      });

      stream.on('end', () => {
        resolve(result);
      });

      stream.on('error', (err) => {
        reject(err);
      });
    });
  }

  /**
   * The latest price for the security with an as_of in [asOf - 7 days, asOf]
   * (LM-532), or undefined when there is none. asOf defaults to now.
   *
   * `sources` is sent as price_sources and applied to the rows; empty means
   * every source except TRADE_REPORT. UNKNOWN_PRICE_SOURCE and MARKET match
   * each other. On an exact as_of tie the smallest price UUID wins. Every
   * page is read. A gRPC error rejects; it is never "no price".
   */
  async getPrice(securityId: string, asOf?: LocalTimestampProto, sources: PriceSourceProto[] = []): Promise<Price | undefined> {
    const effectiveAsOf = asOf ?? dt.ZonedDateTime.now().toProto();
    const request = this.securityRequest(securityId, effectiveAsOf);
    request.setHorizon(PriceHorizonProto.PRICE_HORIZON_1_WEEK);
    request.setPriceSourcesList(sources);

    const asOfTimestamp = effectiveAsOf.getTimestamp();
    if (!asOfTimestamp) {
      throw new Error('asOf needs a timestamp');
    }
    const end = BigInt(asOfTimestamp.getSeconds()) * NANOS_PER_SECOND + BigInt(asOfTimestamp.getNanos());
    const start = end - BigInt(WEEK_SECONDS) * NANOS_PER_SECOND;
    const rows = (await this.searchAllPages(request)).filter((p) => {
      const at = p.getAsOf()?.getTimestamp();
      if (!at) return false;
      const nanos = BigInt(at.getSeconds()) * NANOS_PER_SECOND + BigInt(at.getNanos());
      return nanos >= start && nanos <= end && matchesSources(p, sources);
    });
    const found = latest(rows);
    return found ? new Price(found) : undefined;
  }

  /**
   * The close for the security on `date` (YYYY-MM-DD), the UTC day (LM-532).
   * The latest CLOSE price that day comes back with no warning; with none,
   * the latest other price that day with a warning; else neither. A
   * TRADE_REPORT price, or a price from another day, is never returned.
   * Every page is read. A gRPC error rejects; it is never "no price".
   */
  async getClosePrice(securityId: string, date: string): Promise<ClosePrice> {
    const dayStart = utcDayStart(date);
    const request = this.securityRequest(securityId, dt.ZonedDateTime.now().toProto());
    const dateRange = new DateRangeProto();
    stamp(dateRange, ObjectTypeProto.OBJECT_TYPE_DATE_RANGE);
    dateRange.setStart(utcTimestamp(dayStart, 0));
    dateRange.setEnd(utcTimestamp(dayStart + DAY_SECONDS - 1, 999_999_999));
    request.setDateRange(dateRange);

    const rows = (await this.searchAllPages(request)).filter((p) => {
      const seconds = secondsOf(p);
      return seconds !== undefined && seconds >= dayStart && seconds < dayStart + DAY_SECONDS;
    });
    return selectClose(rows, date);
  }

  /** A page request for one security: SECURITY_ID filter, as_of and limit; no frequency. */
  private securityRequest(securityId: string, asOf: LocalTimestampProto): QueryPriceRequestProto {
    const filter = new PositionFilter()
      .addEqualsFilter(FieldProto.SECURITY_ID, new UUID(UUID.fromString(securityId)));
    const request = new QueryPriceRequestProto();
    stamp(request, ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST);
    request.setSearchPriceInput(filter.toProto());
    request.setAsOf(asOf);
    request.setLimit(PAGE_LIMIT);
    return request;
  }

  /**
   * Every row for `request`, one Search per page: the request is sent again
   * with page_token set to the last message's next_page_token until that is
   * empty.
   */
  private async searchAllPages(request: QueryPriceRequestProto): Promise<PriceProto[]> {
    const rows: PriceProto[] = [];
    let pageToken = '';
    do {
      const page = request.cloneMessage().setPageToken(pageToken);
      pageToken = await new Promise<string>((resolve, reject) => {
        const stream = this.client.search(page);
        let next = '';
        stream.on('data', (response: QueryPriceResponseProto) => {
          rows.push(...response.getPriceResponseList());
          next = response.getNextPageToken();
        });
        stream.on('end', () => resolve(next));
        stream.on('error', (err) => reject(err));
      });
    } while (pageToken !== '');
    return rows;
  }

  /**
   * Backward-compatible alias for search().
   */
  async searchPrice(asOf: LocalTimestampProto, positionFilter: PositionFilter): Promise<PriceProto[]> {
    const prices = await this.search(asOf, positionFilter);
    return prices.map(p => p.proto);
  }

  /**
   * Search prices by security UUID string.
   * Convenience method so callers can write:
   *   priceService.searchBySecurityId('18e8c4e6-3da0-47c9-...')
   */
  async searchBySecurityId(securityId: string, asOf?: LocalTimestampProto): Promise<Price[]> {
    const effectiveAsOf = asOf ?? dt.ZonedDateTime.now().toProto();
    const securityUuid = new UUID(UUID.fromString(securityId));
    const filter = new PositionFilter()
      .addEqualsFilter(FieldProto.SECURITY_ID, securityUuid);

    return this.search(effectiveAsOf, filter);
  }

  /**
   * Search prices and hydrate each Price's embedded Security from link
   * to full entity in a single batched lookup. Equivalent to:
   *
   *   const prices = await priceService.search(asOf, filter);
   *   await new LinkResolver().resolveSecurities(prices);
   *
   * but with the LinkResolver instance reusable across calls (cache hits
   * benefit subsequent lookups).
   *
   * Pass a shared `linkResolver` to share caching across multiple
   * service-wrapper calls in the same request scope. If omitted, a new
   * resolver is constructed per call (no cross-call cache reuse).
   *
   * Mutates each returned Price.proto's embedded SecurityProto in place
   * (link → full). See LinkResolver for cache + dedupe semantics.
   */
  async searchWithSecurities(
    asOf: LocalTimestampProto,
    positionFilter: PositionFilter,
    linkResolver?: LinkResolver,
  ): Promise<Price[]> {
    const prices = await this.search(asOf, positionFilter);
    const resolver = linkResolver ?? new LinkResolver();
    await resolver.resolveSecurities(prices);
    return prices;
  }
}

/** Sends `x-api-key` on every call; works on plaintext and TLS channels alike. */
function apiKeyInterceptor(apiKey: string): grpc.Interceptor {
  return (options, nextCall) => new grpc.InterceptingCall(nextCall(options), {
    start(metadata, listener, next) {
      metadata.add('x-api-key', apiKey);
      next(metadata, listener);
    },
  });
}

export { PriceService };
