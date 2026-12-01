import type { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { PriceSourceProto } from '../../../fintekkers/models/price/price_source_pb';
import Price from './Price';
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
/**
 * True when the price's source is one of `sources`. No sources means every
 * source except TRADE_REPORT. UNKNOWN_PRICE_SOURCE and MARKET are the same
 * source on both sides; an unrecognised number matches only itself.
 */
export declare function matchesSources(p: PriceProto, sources: PriceSourceProto[]): boolean;
/** The price with the greatest as_of; on an exact tie, the smallest UUID string. Undefined when empty. */
export declare function latest(prices: PriceProto[]): PriceProto | undefined;
/**
 * The close among one UTC day's prices; the caller has already dropped
 * rows outside that day. TRADE_REPORT prices are never returned. The latest
 * CLOSE price comes back alone; with none, the latest remaining price comes
 * back with a warning naming its kind, source and as_of. `date` is the day,
 * YYYY-MM-DD, used only in the warning.
 */
export declare function selectClose(prices: PriceProto[], date: string): ClosePrice;
/** `No CLOSE price on <date>; returned the latest <KIND> <SOURCE> price at <as_of>`. */
export declare function closeWarning(date: string, p: PriceProto): string;
