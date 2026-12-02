"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeWarning = exports.selectClose = exports.latest = exports.matchesSources = void 0;
const price_source_pb_1 = require("../../../fintekkers/models/price/price_source_pb");
const price_kind_pb_1 = require("../../../fintekkers/models/price/price_kind_pb");
const Price_1 = __importDefault(require("./Price"));
const uuid_1 = require("../utils/uuid");
/** UNKNOWN_PRICE_SOURCE (0) is a price stored before sources existed: it reads as MARKET. */
function sourceKey(source) {
    return source === price_source_pb_1.PriceSourceProto.UNKNOWN_PRICE_SOURCE ? price_source_pb_1.PriceSourceProto.MARKET : source;
}
/**
 * True when the price's source is one of `sources`. No sources means every
 * source except TRADE_REPORT. UNKNOWN_PRICE_SOURCE and MARKET are the same
 * source on both sides; an unrecognised number matches only itself.
 */
function matchesSources(p, sources) {
    const source = p.getPriceSource();
    if (sources.length === 0) {
        return source !== price_source_pb_1.PriceSourceProto.TRADE_REPORT;
    }
    const key = sourceKey(source);
    return sources.some(s => sourceKey(s) === key);
}
exports.matchesSources = matchesSources;
/** [seconds, nanos] of the price's as_of; a price with none sorts before every other. */
function asOfOf(p) {
    var _a;
    const timestamp = (_a = p.getAsOf()) === null || _a === void 0 ? void 0 : _a.getTimestamp();
    return timestamp ? [timestamp.getSeconds(), timestamp.getNanos()] : [-Infinity, 0];
}
function uuidOf(p) {
    var _a;
    const raw = (_a = p.getUuid()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw).toString() : '';
}
/** Negative when `a` is later than `b`, so the first after sorting is the latest. */
function laterFirst(a, b) {
    const [aSeconds, aNanos] = asOfOf(a);
    const [bSeconds, bNanos] = asOfOf(b);
    if (aSeconds !== bSeconds)
        return aSeconds > bSeconds ? -1 : 1;
    if (aNanos !== bNanos)
        return aNanos > bNanos ? -1 : 1;
    const aUuid = uuidOf(a);
    const bUuid = uuidOf(b);
    return aUuid < bUuid ? -1 : aUuid > bUuid ? 1 : 0;
}
/** The price with the greatest as_of; on an exact tie, the smallest UUID string. Undefined when empty. */
function latest(prices) {
    let best;
    for (const p of prices) {
        if (best === undefined || laterFirst(p, best) < 0)
            best = p;
    }
    return best;
}
exports.latest = latest;
/**
 * The close among one UTC day's prices; the caller has already dropped
 * rows outside that day. TRADE_REPORT prices are never returned. The latest
 * CLOSE price comes back alone; with none, the latest remaining price comes
 * back with a warning naming its kind, source and as_of. `date` is the day,
 * YYYY-MM-DD, used only in the warning.
 */
function selectClose(prices, date) {
    const candidates = prices.filter(p => matchesSources(p, []));
    const close = latest(candidates.filter(p => p.getPriceKind() === price_kind_pb_1.PriceKindProto.CLOSE));
    if (close) {
        return { price: new Price_1.default(close) };
    }
    const fallback = latest(candidates);
    if (fallback) {
        return { price: new Price_1.default(fallback), warning: closeWarning(date, fallback) };
    }
    return {};
}
exports.selectClose = selectClose;
/** `No CLOSE price on <date>; returned the latest <KIND> <SOURCE> price at <as_of>`. */
function closeWarning(date, p) {
    const kind = enumName(price_kind_pb_1.PriceKindProto, p.getPriceKind());
    const source = enumName(price_source_pb_1.PriceSourceProto, sourceKey(p.getPriceSource()));
    return `No CLOSE price on ${date}; returned the latest ${kind} ${source} price at ${utcSeconds(p)}`;
}
exports.closeWarning = closeWarning;
/**
 * The enum name for `value`, or the number when unrecognised. The generated
 * enums are plain objects with no reverse mapping, so this searches them.
 */
function enumName(values, value) {
    const name = Object.keys(values).find(key => values[key] === value);
    return name !== null && name !== void 0 ? name : String(value);
}
/** as_of in UTC as YYYY-MM-DDTHH:MM:SSZ, sub-second digits dropped. */
function utcSeconds(p) {
    var _a, _b, _c;
    const seconds = (_c = (_b = (_a = p.getAsOf()) === null || _a === void 0 ? void 0 : _a.getTimestamp()) === null || _b === void 0 ? void 0 : _b.getSeconds()) !== null && _c !== void 0 ? _c : 0;
    return new Date(seconds * 1000).toISOString().slice(0, 19) + 'Z';
}
//# sourceMappingURL=priceSelection.js.map