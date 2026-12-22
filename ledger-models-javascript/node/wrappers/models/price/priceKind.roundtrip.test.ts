// LM-532: PriceProto price_kind / trade_size / trade_time and
// QueryPriceRequestProto price_sources / price_kinds. Bytes written before
// LM-532 come from test-fixtures/price/lm-532-cases.json, shared with the
// Java, Python and Rust tests.
import * as fs from 'fs';
import * as path from 'path';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { PriceKindProto } from '../../../fintekkers/models/price/price_kind_pb';
import { PriceSourceProto } from '../../../fintekkers/models/price/price_source_pb';
import { PriceTypeProto } from '../../../fintekkers/models/price/price_type_pb';
import { TradeSizeProto } from '../../../fintekkers/models/price/trade_size_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { PriceFrequencyProto, QueryPriceRequestProto } from '../../../fintekkers/requests/price/query_price_request_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import { matchesSources } from './priceSelection';
import { validate } from './price_rules';

const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/price/lm-532-cases.json');
const PRE = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).pre;

function bytes(hex: string): Uint8Array {
    return new Uint8Array(Buffer.from(hex, 'hex'));
}

function uuidOf(p: { getRawUuid_asU8(): Uint8Array } | undefined): string {
    return UUID.fromU8Array(p!.getRawUuid_asU8()).toString();
}

function utc(seconds: number, nanos = 0): LocalTimestampProto {
    return new LocalTimestampProto().setTimestamp(new Timestamp().setSeconds(seconds).setNanos(nanos)).setTimeZone('UTC');
}

describe('bytes written before LM-532', () => {
    test('an old price reads as MARKET with no kind and no trade fields, and is valid', () => {
        const proto = PriceProto.deserializeBinary(bytes(PRE.price_hex));
        const expected = PRE.price;

        expect(proto.getPriceSource()).toBe(PriceSourceProto.UNKNOWN_PRICE_SOURCE);
        // UNKNOWN_PRICE_SOURCE reads as MARKET.
        expect(matchesSources(proto, [PriceSourceProto.MARKET])).toBe(true);
        expect(proto.getPriceKind()).toBe(PriceKindProto.UNKNOWN_PRICE_KIND);
        expect(proto.hasTradeSize()).toBe(false);
        expect(proto.hasTradeTime()).toBe(false);

        expect(uuidOf(proto.getUuid())).toBe(expected.uuid);
        expect(uuidOf(proto.getSecurity()!.getUuid())).toBe(expected.security_uuid);
        expect(proto.getAsOf()!.getTimestamp()!.getSeconds()).toBe(expected.as_of_seconds);
        expect(proto.getAsOf()!.getTimeZone()).toBe(expected.time_zone);
        expect(proto.getPriceType()).toBe(PriceTypeProto[expected.price_type as keyof typeof PriceTypeProto]);
        expect(toCanonicalString(decodeDecimal(proto.getPrice()!))).toBe(expected.price);
        expect(toCanonicalString(decodeDecimal(proto.getBid()!))).toBe(expected.bid);
        expect(toCanonicalString(decodeDecimal(proto.getAsk()!))).toBe(expected.ask);

        expect(validate(proto)).toEqual([]);
    });

    test('an old query has no price_sources or price_kinds', () => {
        const proto = QueryPriceRequestProto.deserializeBinary(bytes(PRE.query_hex));
        const expected = PRE.query;

        expect(proto.getPriceSourcesList()).toEqual([]);
        expect(proto.getPriceKindsList()).toEqual([]);
        expect(proto.getAsOf()!.getTimestamp()!.getSeconds()).toBe(expected.as_of_seconds);
        expect(proto.getFrequency()).toBe(PriceFrequencyProto[expected.frequency as keyof typeof PriceFrequencyProto]);
        const range = proto.getDateRange()!;
        expect(range.getStart()!.getTimestamp()!.getSeconds()).toBe(expected.date_range_start_seconds);
        expect(range.getStart()!.getTimestamp()!.getNanos()).toBe(0);
        expect(range.getEnd()!.getTimestamp()!.getSeconds()).toBe(expected.date_range_end_seconds);
        expect(range.getEnd()!.getTimestamp()!.getNanos()).toBe(expected.date_range_end_nanos);
        expect(proto.getLimit()).toBe(expected.limit);
        expect(proto.getPageToken()).toBe(expected.page_token);
    });
});

describe('round trip', () => {
    const SOURCES = [PriceSourceProto.QUOTE, PriceSourceProto.TRADE_REPORT, PriceSourceProto.EVALUATED];
    const KINDS = [PriceKindProto.OPEN, PriceKindProto.CLOSE, PriceKindProto.INTRADAY];

    test.each(SOURCES.flatMap(source => KINDS.map((kind): [PriceSourceProto, PriceKindProto] => [source, kind])))('price source %s kind %s', (source, kind) => {
        const back = PriceProto.deserializeBinary(new PriceProto().setPriceSource(source).setPriceKind(kind).serializeBinary());
        expect(back.getPriceSource()).toBe(source);
        expect(back.getPriceKind()).toBe(kind);
    });

    test('trade report with trade_size and trade_time', () => {
        const proto = new PriceProto()
            .setPriceSource(PriceSourceProto.TRADE_REPORT)
            .setPriceKind(PriceKindProto.INTRADAY)
            .setTradeSize(new TradeSizeProto().setQuantity(encodeDecimal(parseDecimalString('1000000'))).setIsCapped(true))
            .setTradeTime(utc(1796144400, 123456789));

        const back = PriceProto.deserializeBinary(proto.serializeBinary());

        expect(back.getPriceSource()).toBe(PriceSourceProto.TRADE_REPORT);
        expect(back.getPriceKind()).toBe(PriceKindProto.INTRADAY);
        expect(back.hasTradeSize()).toBe(true);
        expect(toCanonicalString(decodeDecimal(back.getTradeSize()!.getQuantity()!))).toBe('1000000');
        expect(back.getTradeSize()!.getIsCapped()).toBe(true);
        expect(back.getTradeTime()!.getTimestamp()!.getSeconds()).toBe(1796144400);
        expect(back.getTradeTime()!.getTimestamp()!.getNanos()).toBe(123456789);
        expect(back.getTradeTime()!.getTimeZone()).toBe('UTC');
    });

    test('query price_sources and price_kinds', () => {
        const proto = new QueryPriceRequestProto().setPriceSourcesList(SOURCES).setPriceKindsList(KINDS);
        const back = QueryPriceRequestProto.deserializeBinary(proto.serializeBinary());
        expect(back.getPriceSourcesList()).toEqual(SOURCES);
        expect(back.getPriceKindsList()).toEqual(KINDS);
    });
});

// LM-667: PLACEHOLDER and NYFED_OPERATION are added without renumbering. JS
// has no market-price helper, so only the raw values are checked.
describe('LM-667 price sources', () => {
    test('PLACEHOLDER is 6 and NYFED_OPERATION is 7', () => {
        expect(PriceSourceProto.PLACEHOLDER).toBe(6);
        expect(PriceSourceProto.NYFED_OPERATION).toBe(7);
    });

    test.each([PriceSourceProto.PLACEHOLDER, PriceSourceProto.NYFED_OPERATION])('source %s round-trips', source => {
        const back = PriceProto.deserializeBinary(new PriceProto().setPriceSource(source).serializeBinary());
        expect(back.getPriceSource()).toBe(source);
    });

    test('an unset source still reads as UNKNOWN_PRICE_SOURCE (0), which is MARKET', () => {
        const back = PriceProto.deserializeBinary(new PriceProto().serializeBinary());
        expect(back.getPriceSource()).toBe(PriceSourceProto.UNKNOWN_PRICE_SOURCE);
        expect(back.getPriceSource()).toBe(0);
        expect(matchesSources(back, [PriceSourceProto.MARKET])).toBe(true);
    });
});
