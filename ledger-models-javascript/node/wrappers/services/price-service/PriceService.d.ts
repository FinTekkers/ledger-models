import Price from '../../models/price/Price';
import { PositionFilter } from '../../models/position/positionfilter';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { DateRangeProto } from '../../../fintekkers/models/util/date_range_pb';
import type { PriceProto } from '../../../fintekkers/models/price/price_pb';
import type { PriceSourceProto } from '../../../fintekkers/models/price/price_source_pb';
import type { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';
import { PriceHorizonProto, QueryPriceRequestProto } from '../../../fintekkers/requests/price/query_price_request_pb';
import type { CreatePriceResponseProto } from '../../../fintekkers/requests/price/create_price_response_pb';
import { type Endpoint } from '../../util/serviceaddress';
import LinkResolver from '../../util/link-resolver';
import { type ClosePrice } from '../../models/price/priceSelection';
/** The largest `limit` searchRange sends on one request. */
export declare const MAX_SEARCH_RESULTS = 10000;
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
export type PriceSearchErrorCode = 'INVALID_ARGUMENT' | 'SERVER_REPORTED' | 'UNSPLITTABLE' | 'OUT_OF_RANGE';
export declare class PriceSearchError extends Error {
    readonly code: PriceSearchErrorCode;
    readonly messages: string[];
    constructor(code: PriceSearchErrorCode, messages: string[]);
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
export declare function buildPriceSearchRequest(asOf: LocalTimestampProto, positionFilter: PositionFilter, sources?: PriceSourceProto[], options?: PriceSearchOptions): QueryPriceRequestProto;
declare class PriceService {
    private client;
    /**
     * `endpoint` (LM-532) targets that address instead of the one the
     * environment gives, e.g. `resolve(Service.PRICE, env)`; plaintext when
     * `endpoint.plaintext`, as EnvConfig treats loopback hosts.
     */
    constructor(apiKey?: string, endpoint?: Endpoint);
    close(): void;
    validateCreateOrUpdate(price: Price | PriceProto): Promise<SummaryProto>;
    createOrUpdate(price: Price | PriceProto): Promise<CreatePriceResponseProto>;
    searchPriceAsOfNow(positionFilter: PositionFilter): Promise<Price[]>;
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
    search(asOf: LocalTimestampProto, positionFilter: PositionFilter, sources?: PriceSourceProto[], options?: PriceSearchOptions): Promise<Price[]>;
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
    searchRange(positionFilter: PositionFilter, options: PriceSearchRangeOptions): Promise<Price[]>;
    /** Streams one searchRange window, collecting rows and server signals. */
    private streamWindow;
    /**
     * The latest price for the security with an as_of in [asOf - 7 days, asOf]
     * (LM-532), or undefined when there is none. asOf defaults to now.
     *
     * `sources` is sent as price_sources and applied to the rows; empty means
     * every source except TRADE_REPORT. UNKNOWN_PRICE_SOURCE and MARKET match
     * each other. On an exact as_of tie the smallest price UUID wins. Every
     * page is read. A gRPC error rejects; it is never "no price".
     */
    getPrice(securityId: string, asOf?: LocalTimestampProto, sources?: PriceSourceProto[]): Promise<Price | undefined>;
    /**
     * The close for the security on `date` (YYYY-MM-DD), the UTC day (LM-532).
     * The latest CLOSE price that day comes back with no warning; with none,
     * the latest other price that day with a warning; else neither. A
     * TRADE_REPORT price, or a price from another day, is never returned.
     * Every page is read. A gRPC error rejects; it is never "no price".
     */
    getClosePrice(securityId: string, date: string): Promise<ClosePrice>;
    /** A page request for one security: SECURITY_ID filter, as_of and limit; no frequency. */
    private securityRequest;
    /**
     * Every row for `request`, one Search per page: the request is sent again
     * with page_token set to the last message's next_page_token until that is
     * empty.
     */
    private searchAllPages;
    /**
     * Backward-compatible alias for search().
     */
    searchPrice(asOf: LocalTimestampProto, positionFilter: PositionFilter): Promise<PriceProto[]>;
    /**
     * Search prices by security UUID string.
     * Convenience method so callers can write:
     *   priceService.searchBySecurityId('18e8c4e6-3da0-47c9-...')
     */
    searchBySecurityId(securityId: string, asOf?: LocalTimestampProto): Promise<Price[]>;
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
    searchWithSecurities(asOf: LocalTimestampProto, positionFilter: PositionFilter, linkResolver?: LinkResolver): Promise<Price[]>;
}
export { PriceService };
