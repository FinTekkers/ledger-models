import type { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { PriceSourceProto } from '../../../fintekkers/models/price/price_source_pb';
import { PriceKindProto } from '../../../fintekkers/models/price/price_kind_pb';
import Price from './Price';
import { UUID } from '../utils/uuid';

/**
 * LM-532: which stored prices a caller gets back, by source and kind. Pure:
 * protos in, a choice out. PriceService.getPrice and getClosePrice use these;
 * the same rules run in Java (PriceSelection), Python (price_selection) and
 * Rust (price_selection), checked against test-fixtures/price/lm-532-cases.json.
 */

/** The close for a day: a CLOSE price, else the latest other price with a warning, else neither. */
export interface ClosePrice {
    price?: Price;
    warning?: string;
}

/** UNKNOWN_PRICE_SOURCE (0) is a price stored before sources existed: it reads as MARKET. */
function sourceKey(source: number): number {
    return source === PriceSourceProto.UNKNOWN_PRICE_SOURCE ? PriceSourceProto.MARKET : source;
}

/**
 * True when the price's source is one of `sources`. No sources means every
 * source except TRADE_REPORT. UNKNOWN_PRICE_SOURCE and MARKET are the same
 * source on both sides; an unrecognised number matches only itself.
 */
export function matchesSources(p: PriceProto, sources: PriceSourceProto[]): boolean {
    const source = p.getPriceSource();
    if (sources.length === 0) {
        return source !== PriceSourceProto.TRADE_REPORT;
    }
    const key = sourceKey(source);
    return sources.some(s => sourceKey(s) === key);
}

/** [seconds, nanos] of the price's as_of; a price with none sorts before every other. */
function asOfOf(p: PriceProto): [number, number] {
    const timestamp = p.getAsOf()?.getTimestamp();
    return timestamp ? [timestamp.getSeconds(), timestamp.getNanos()] : [-Infinity, 0];
}

function uuidOf(p: PriceProto): string {
    const raw = p.getUuid()?.getRawUuid_asU8();
    return raw && raw.length === 16 ? UUID.fromU8Array(raw).toString() : '';
}

/** Negative when `a` is later than `b`, so the first after sorting is the latest. */
function laterFirst(a: PriceProto, b: PriceProto): number {
    const [aSeconds, aNanos] = asOfOf(a);
    const [bSeconds, bNanos] = asOfOf(b);
    if (aSeconds !== bSeconds) return aSeconds > bSeconds ? -1 : 1;
    if (aNanos !== bNanos) return aNanos > bNanos ? -1 : 1;
    const aUuid = uuidOf(a);
    const bUuid = uuidOf(b);
    return aUuid < bUuid ? -1 : aUuid > bUuid ? 1 : 0;
}

/** The price with the greatest as_of; on an exact tie, the smallest UUID string. Undefined when empty. */
export function latest(prices: PriceProto[]): PriceProto | undefined {
    let best: PriceProto | undefined;
    for (const p of prices) {
        if (best === undefined || laterFirst(p, best) < 0) best = p;
    }
    return best;
}

/**
 * The close among one UTC day's prices; the caller has already dropped
 * rows outside that day. TRADE_REPORT prices are never returned. The latest
 * CLOSE price comes back alone; with none, the latest remaining price comes
 * back with a warning naming its kind, source and as_of. `date` is the day,
 * YYYY-MM-DD, used only in the warning.
 */
export function selectClose(prices: PriceProto[], date: string): ClosePrice {
    const candidates = prices.filter(p => matchesSources(p, []));
    const close = latest(candidates.filter(p => p.getPriceKind() === PriceKindProto.CLOSE));
    if (close) {
        return { price: new Price(close) };
    }
    const fallback = latest(candidates);
    if (fallback) {
        return { price: new Price(fallback), warning: closeWarning(date, fallback) };
    }
    return {};
}

/** `No CLOSE price on <date>; returned the latest <KIND> <SOURCE> price at <as_of>`. */
export function closeWarning(date: string, p: PriceProto): string {
    const kind = enumName(PriceKindProto, p.getPriceKind());
    const source = enumName(PriceSourceProto, sourceKey(p.getPriceSource()));
    return `No CLOSE price on ${date}; returned the latest ${kind} ${source} price at ${utcSeconds(p)}`;
}

/**
 * The enum name for `value`, or the number when unrecognised. The generated
 * enums are plain objects with no reverse mapping, so this searches them.
 */
function enumName(values: Record<string, string | number>, value: number): string {
    const name = Object.keys(values).find(key => values[key] === value);
    return name ?? String(value);
}

/** as_of in UTC as YYYY-MM-DDTHH:MM:SSZ, sub-second digits dropped. */
function utcSeconds(p: PriceProto): string {
    const seconds = p.getAsOf()?.getTimestamp()?.getSeconds() ?? 0;
    return new Date(seconds * 1000).toISOString().slice(0, 19) + 'Z';
}
