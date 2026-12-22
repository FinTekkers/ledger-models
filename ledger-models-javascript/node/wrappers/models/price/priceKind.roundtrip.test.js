"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
// LM-532: PriceProto price_kind / trade_size / trade_time and
// QueryPriceRequestProto price_sources / price_kinds. Bytes written before
// LM-532 come from test-fixtures/price/lm-532-cases.json, shared with the
// Java, Python and Rust tests.
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const price_pb_1 = require("../../../fintekkers/models/price/price_pb");
const price_kind_pb_1 = require("../../../fintekkers/models/price/price_kind_pb");
const price_source_pb_1 = require("../../../fintekkers/models/price/price_source_pb");
const price_type_pb_1 = require("../../../fintekkers/models/price/price_type_pb");
const trade_size_pb_1 = require("../../../fintekkers/models/price/trade_size_pb");
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const query_price_request_pb_1 = require("../../../fintekkers/requests/price/query_price_request_pb");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const priceSelection_1 = require("./priceSelection");
const price_rules_1 = require("./price_rules");
const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/price/lm-532-cases.json');
const PRE = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).pre;
function bytes(hex) {
    return new Uint8Array(Buffer.from(hex, 'hex'));
}
function uuidOf(p) {
    return uuid_1.UUID.fromU8Array(p.getRawUuid_asU8()).toString();
}
function utc(seconds, nanos = 0) {
    return new local_timestamp_pb_1.LocalTimestampProto().setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(seconds).setNanos(nanos)).setTimeZone('UTC');
}
describe('bytes written before LM-532', () => {
    test('an old price reads as MARKET with no kind and no trade fields, and is valid', () => {
        const proto = price_pb_1.PriceProto.deserializeBinary(bytes(PRE.price_hex));
        const expected = PRE.price;
        expect(proto.getPriceSource()).toBe(price_source_pb_1.PriceSourceProto.UNKNOWN_PRICE_SOURCE);
        // UNKNOWN_PRICE_SOURCE reads as MARKET.
        expect((0, priceSelection_1.matchesSources)(proto, [price_source_pb_1.PriceSourceProto.MARKET])).toBe(true);
        expect(proto.getPriceKind()).toBe(price_kind_pb_1.PriceKindProto.UNKNOWN_PRICE_KIND);
        expect(proto.hasTradeSize()).toBe(false);
        expect(proto.hasTradeTime()).toBe(false);
        expect(uuidOf(proto.getUuid())).toBe(expected.uuid);
        expect(uuidOf(proto.getSecurity().getUuid())).toBe(expected.security_uuid);
        expect(proto.getAsOf().getTimestamp().getSeconds()).toBe(expected.as_of_seconds);
        expect(proto.getAsOf().getTimeZone()).toBe(expected.time_zone);
        expect(proto.getPriceType()).toBe(price_type_pb_1.PriceTypeProto[expected.price_type]);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(proto.getPrice()))).toBe(expected.price);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(proto.getBid()))).toBe(expected.bid);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(proto.getAsk()))).toBe(expected.ask);
        expect((0, price_rules_1.validate)(proto)).toEqual([]);
    });
    test('an old query has no price_sources or price_kinds', () => {
        const proto = query_price_request_pb_1.QueryPriceRequestProto.deserializeBinary(bytes(PRE.query_hex));
        const expected = PRE.query;
        expect(proto.getPriceSourcesList()).toEqual([]);
        expect(proto.getPriceKindsList()).toEqual([]);
        expect(proto.getAsOf().getTimestamp().getSeconds()).toBe(expected.as_of_seconds);
        expect(proto.getFrequency()).toBe(query_price_request_pb_1.PriceFrequencyProto[expected.frequency]);
        const range = proto.getDateRange();
        expect(range.getStart().getTimestamp().getSeconds()).toBe(expected.date_range_start_seconds);
        expect(range.getStart().getTimestamp().getNanos()).toBe(0);
        expect(range.getEnd().getTimestamp().getSeconds()).toBe(expected.date_range_end_seconds);
        expect(range.getEnd().getTimestamp().getNanos()).toBe(expected.date_range_end_nanos);
        expect(proto.getLimit()).toBe(expected.limit);
        expect(proto.getPageToken()).toBe(expected.page_token);
    });
});
describe('round trip', () => {
    const SOURCES = [price_source_pb_1.PriceSourceProto.QUOTE, price_source_pb_1.PriceSourceProto.TRADE_REPORT, price_source_pb_1.PriceSourceProto.EVALUATED];
    const KINDS = [price_kind_pb_1.PriceKindProto.OPEN, price_kind_pb_1.PriceKindProto.CLOSE, price_kind_pb_1.PriceKindProto.INTRADAY];
    test.each(SOURCES.flatMap(source => KINDS.map((kind) => [source, kind])))('price source %s kind %s', (source, kind) => {
        const back = price_pb_1.PriceProto.deserializeBinary(new price_pb_1.PriceProto().setPriceSource(source).setPriceKind(kind).serializeBinary());
        expect(back.getPriceSource()).toBe(source);
        expect(back.getPriceKind()).toBe(kind);
    });
    test('trade report with trade_size and trade_time', () => {
        const proto = new price_pb_1.PriceProto()
            .setPriceSource(price_source_pb_1.PriceSourceProto.TRADE_REPORT)
            .setPriceKind(price_kind_pb_1.PriceKindProto.INTRADAY)
            .setTradeSize(new trade_size_pb_1.TradeSizeProto().setQuantity((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('1000000'))).setIsCapped(true))
            .setTradeTime(utc(1796144400, 123456789));
        const back = price_pb_1.PriceProto.deserializeBinary(proto.serializeBinary());
        expect(back.getPriceSource()).toBe(price_source_pb_1.PriceSourceProto.TRADE_REPORT);
        expect(back.getPriceKind()).toBe(price_kind_pb_1.PriceKindProto.INTRADAY);
        expect(back.hasTradeSize()).toBe(true);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(back.getTradeSize().getQuantity()))).toBe('1000000');
        expect(back.getTradeSize().getIsCapped()).toBe(true);
        expect(back.getTradeTime().getTimestamp().getSeconds()).toBe(1796144400);
        expect(back.getTradeTime().getTimestamp().getNanos()).toBe(123456789);
        expect(back.getTradeTime().getTimeZone()).toBe('UTC');
    });
    test('query price_sources and price_kinds', () => {
        const proto = new query_price_request_pb_1.QueryPriceRequestProto().setPriceSourcesList(SOURCES).setPriceKindsList(KINDS);
        const back = query_price_request_pb_1.QueryPriceRequestProto.deserializeBinary(proto.serializeBinary());
        expect(back.getPriceSourcesList()).toEqual(SOURCES);
        expect(back.getPriceKindsList()).toEqual(KINDS);
    });
});
// LM-667: PLACEHOLDER and NYFED_OPERATION are added without renumbering. JS
// has no market-price helper, so only the raw values are checked.
describe('LM-667 price sources', () => {
    test('PLACEHOLDER is 6 and NYFED_OPERATION is 7', () => {
        expect(price_source_pb_1.PriceSourceProto.PLACEHOLDER).toBe(6);
        expect(price_source_pb_1.PriceSourceProto.NYFED_OPERATION).toBe(7);
    });
    test.each([price_source_pb_1.PriceSourceProto.PLACEHOLDER, price_source_pb_1.PriceSourceProto.NYFED_OPERATION])('source %s round-trips', source => {
        const back = price_pb_1.PriceProto.deserializeBinary(new price_pb_1.PriceProto().setPriceSource(source).serializeBinary());
        expect(back.getPriceSource()).toBe(source);
    });
    test('an unset source still reads as UNKNOWN_PRICE_SOURCE (0), which is MARKET', () => {
        const back = price_pb_1.PriceProto.deserializeBinary(new price_pb_1.PriceProto().serializeBinary());
        expect(back.getPriceSource()).toBe(price_source_pb_1.PriceSourceProto.UNKNOWN_PRICE_SOURCE);
        expect(back.getPriceSource()).toBe(0);
        expect((0, priceSelection_1.matchesSources)(back, [price_source_pb_1.PriceSourceProto.MARKET])).toBe(true);
    });
});
//# sourceMappingURL=priceKind.roundtrip.test.js.map