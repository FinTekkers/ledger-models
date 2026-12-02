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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-532: PriceService.getPrice and getClosePrice through the real gRPC
 * client against an in-memory Price server on 127.0.0.1
 * (price_fake_server.ts), driven by test-fixtures/price/lm-532-cases.json,
 * which the Java, Python and Rust suites share.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const price_pb_1 = require("../../fintekkers/models/price/price_pb");
const price_kind_pb_1 = require("../../fintekkers/models/price/price_kind_pb");
const price_source_pb_1 = require("../../fintekkers/models/price/price_source_pb");
const price_type_pb_1 = require("../../fintekkers/models/price/price_type_pb");
const security_pb_1 = require("../../fintekkers/models/security/security_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const field_pb_1 = require("../../fintekkers/models/position/field_pb");
const query_price_request_pb_1 = require("../../fintekkers/requests/price/query_price_request_pb");
const positionfilter_1 = require("../models/position/positionfilter");
const decimal_1 = require("../models/utils/decimal");
const uuid_1 = require("../models/utils/uuid");
const serviceaddress_1 = require("../util/serviceaddress");
const PriceService_1 = require("./price-service/PriceService");
const price_fake_server_1 = require("./price_fake_server");
const FIXTURE = path.resolve(__dirname, '../../../../test-fixtures/price/lm-532-cases.json');
const CASES = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const SECURITY_UUID = CASES.security_uuid;
const ALL = CASES.cases;
/** Every case id this suite handles; a new id in the fixture must be added here. */
const KNOWN_IDS = [
    'close_exists',
    'close_latest_of_two',
    'no_price_that_day_earlier_day_exists',
    'no_close_fallback',
    'trade_report_close_never_returned',
    'legacy_unset_fallback',
    'getprice_default_vs_trade_report',
    'two_pages',
    'market_filter_matches_unset',
    'unknown_filter_matches_market',
];
function seconds(iso) {
    return Date.parse(iso) / 1000;
}
function utc(iso) {
    return new local_timestamp_pb_1.LocalTimestampProto().setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(seconds(iso)).setNanos(0)).setTimeZone('UTC');
}
function priceRow(uuid, r) {
    const p = new price_pb_1.PriceProto()
        .setUuid(new uuid_1.UUID(uuid_1.UUID.fromString(uuid)).toUUIDProto())
        .setSecurity(new security_pb_1.SecurityProto().setUuid(new uuid_1.UUID(uuid_1.UUID.fromString(SECURITY_UUID)).toUUIDProto()).setIsLink(true))
        .setAsOf(utc(r.as_of))
        .setPriceType(price_type_pb_1.PriceTypeProto.PERCENTAGE)
        .setPrice((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(r.price)));
    if (r.source !== undefined)
        p.setPriceSource(price_source_pb_1.PriceSourceProto[r.source]);
    if (r.kind !== undefined)
        p.setPriceKind(price_kind_pb_1.PriceKindProto[r.kind]);
    return p;
}
function rowsOf(c) {
    const rows = [];
    if (c.filler) {
        for (let i = 0; i < c.filler.count; i++) {
            rows.push(priceRow(c.filler.uuid_prefix + String(i).padStart(12, '0'), c.filler));
        }
    }
    for (const r of c.rows)
        rows.push(priceRow(r.uuid, r));
    return rows;
}
function clientFor(fake) {
    return new PriceService_1.PriceService(undefined, (0, serviceaddress_1.resolve)(serviceaddress_1.Service.PRICE, { PRICE_SERVICE_HOST: '127.0.0.1', PRICE_SERVICE_PORT: String(fake.port) }));
}
function uuidOf(p) {
    return p ? uuid_1.UUID.fromU8Array(p.getUuid().getRawUuid_asU8()).toString() : null;
}
function expectRequest(request, expected) {
    expect(request.getPriceSourcesList()).toEqual(expected.price_sources.map(s => price_source_pb_1.PriceSourceProto[s]));
    expect(request.getPriceKindsList()).toEqual(expected.price_kinds.map(k => price_kind_pb_1.PriceKindProto[k]));
    expect(request.getFrequency()).toBe(query_price_request_pb_1.PriceFrequencyProto.PRICE_FREQUENCY_UNSPECIFIED);
    expect(request.getLimit()).toBe(1000);
    expect(request.getPageToken()).toBe('');
    expect(request.getSearchPriceInput().getFiltersList().map(f => f.getField())).toEqual([field_pb_1.FieldProto.SECURITY_ID]);
    if (expected.date_range) {
        const range = request.getDateRange();
        const start = range.getStart();
        const end = range.getEnd();
        expect([start.getTimestamp().getSeconds(), start.getTimestamp().getNanos(), start.getTimeZone()])
            .toEqual([seconds(expected.date_range.start), expected.date_range.start_nanos, 'UTC']);
        expect([end.getTimestamp().getSeconds(), end.getTimestamp().getNanos(), end.getTimeZone()])
            .toEqual([seconds(expected.date_range.end), expected.date_range.end_nanos, 'UTC']);
    }
    if (expected.horizon) {
        expect(request.hasHorizon()).toBe(true);
        expect(request.getHorizon()).toBe(query_price_request_pb_1.PriceHorizonProto[expected.horizon]);
    }
    if (expected.as_of) {
        expect(request.getAsOf().getTimestamp().getSeconds()).toBe(seconds(expected.as_of));
    }
}
test('the fixture holds exactly the case ids this suite knows', () => {
    expect(new Set(ALL.map(c => c.id))).toEqual(new Set(KNOWN_IDS));
    expect(ALL).toHaveLength(KNOWN_IDS.length);
});
describe('lm-532-cases.json through PriceService and the gRPC stub', () => {
    let fake;
    let service;
    afterEach(() => __awaiter(void 0, void 0, void 0, function* () {
        service === null || service === void 0 ? void 0 : service.close();
        yield (fake === null || fake === void 0 ? void 0 : fake.stop());
        fake = undefined;
        service = undefined;
    }));
    test.each(ALL.map(c => [c.id, c]))('%s', (_id, c) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        fake = yield price_fake_server_1.FakePriceServer.start(rowsOf(c), c.page_size);
        service = clientFor(fake);
        for (const call of c.calls) {
            const before = fake.requests.length;
            let uuid;
            if (call.call === 'close') {
                const result = yield service.getClosePrice(SECURITY_UUID, call.date);
                uuid = uuidOf((_a = result.price) === null || _a === void 0 ? void 0 : _a.proto);
                expect((_b = result.warning) !== null && _b !== void 0 ? _b : null).toBe((_c = call.expect.warning) !== null && _c !== void 0 ? _c : null);
            }
            else if (call.call === 'price') {
                const sources = ((_d = call.sources) !== null && _d !== void 0 ? _d : []).map(s => price_source_pb_1.PriceSourceProto[s]);
                const price = yield service.getPrice(SECURITY_UUID, utc(call.as_of), sources);
                uuid = uuidOf(price === null || price === void 0 ? void 0 : price.proto);
            }
            else {
                throw new Error(`unknown call '${call.call}' in case ${c.id}`);
            }
            expect(uuid).toBe(call.expect.uuid);
            expect(fake.requests.length).toBeGreaterThan(before);
            expectRequest(fake.requests[before], call.expect.request);
            if (call.expect.pages !== undefined) {
                expect(fake.requests.length - before).toBe(call.expect.pages);
                // Later pages re-send the same request with the stub's page_token.
                const first = fake.requests[before];
                for (const page of fake.requests.slice(before + 1)) {
                    expect(page.getPageToken()).not.toBe('');
                    expect(page.cloneMessage().setPageToken('').serializeBinary()).toEqual(first.serializeBinary());
                }
            }
        }
    }));
});
describe('PriceService over the gRPC stub (LM-532)', () => {
    test('search keeps a TRADE_REPORT only when it is named', () => __awaiter(void 0, void 0, void 0, function* () {
        const c = ALL.find(x => x.id === 'getprice_default_vs_trade_report');
        const fake = yield price_fake_server_1.FakePriceServer.start(rowsOf(c));
        const service = clientFor(fake);
        try {
            const filter = new positionfilter_1.PositionFilter().addEqualsFilter(field_pb_1.FieldProto.SECURITY_ID, new uuid_1.UUID(uuid_1.UUID.fromString(SECURITY_UUID)));
            const asOf = utc('2026-12-01T17:00:00Z');
            const byDefault = yield service.search(asOf, filter);
            expect(byDefault.map(p => uuidOf(p.proto))).toEqual([c.rows[0].uuid, c.rows[2].uuid]);
            expect(fake.requests[0].getPriceSourcesList()).toEqual([]);
            const named = yield service.search(asOf, filter, [price_source_pb_1.PriceSourceProto.TRADE_REPORT]);
            expect(named.map(p => uuidOf(p.proto))).toEqual([c.rows[1].uuid]);
            expect(fake.requests[1].getPriceSourcesList()).toEqual([price_source_pb_1.PriceSourceProto.TRADE_REPORT]);
        }
        finally {
            service.close();
            yield fake.stop();
        }
    }));
    test('a gRPC error rejects getPrice and getClosePrice instead of returning no price', () => __awaiter(void 0, void 0, void 0, function* () {
        const fake = yield price_fake_server_1.FakePriceServer.start([]);
        const service = clientFor(fake);
        yield fake.stop();
        try {
            yield expect(service.getPrice(SECURITY_UUID, utc('2026-12-01T17:00:00Z'))).rejects.toMatchObject({ code: expect.any(Number) });
            yield expect(service.getClosePrice(SECURITY_UUID, '2026-12-01')).rejects.toMatchObject({ code: expect.any(Number) });
        }
        finally {
            service.close();
        }
    }));
    test('getClosePrice rejects a date that is not YYYY-MM-DD before any request', () => __awaiter(void 0, void 0, void 0, function* () {
        const fake = yield price_fake_server_1.FakePriceServer.start([]);
        const service = clientFor(fake);
        try {
            yield expect(service.getClosePrice(SECURITY_UUID, '2026-02-30')).rejects.toThrow('YYYY-MM-DD');
            yield expect(service.getClosePrice(SECURITY_UUID, '1 Dec 2026')).rejects.toThrow('YYYY-MM-DD');
            expect(fake.requests).toHaveLength(0);
        }
        finally {
            service.close();
            yield fake.stop();
        }
    }));
});
//# sourceMappingURL=price.close.test.js.map