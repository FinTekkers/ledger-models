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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const link_resolver_1 = __importDefault(require("./link-resolver"));
const Price_1 = __importDefault(require("../models/price/Price"));
const uuid_1 = require("../models/utils/uuid");
const LinkCacheModuleTop = __importStar(require("./link-cache"));
const security_pb_1 = require("../../fintekkers/models/security/security_pb");
const price_pb_1 = require("../../fintekkers/models/price/price_pb");
const identifier_pb_1 = require("../../fintekkers/models/security/identifier/identifier_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const query_security_response_pb_1 = require("../../fintekkers/requests/security/query_security_response_pb");
const query_portfolio_response_pb_1 = require("../../fintekkers/requests/portfolio/query_portfolio_response_pb");
function newCallLog() {
    return { count: 0, uuids: [], asOfSeconds: [] };
}
// Minimal mock for the security gRPC client. The LinkResolver only calls
// `getByIds`; we node-style invoke the callback with a fake response built
// from a pre-canned UUID → SecurityProto map. The mock also records each
// call's as_of (in seconds since epoch, or null if unset) so tests can
// assert per-bucket RPC behavior.
function mockSecurityClient(store, callLog) {
    return {
        getByIds: (request, callback) => {
            var _a, _b;
            const uuidProtos = request.getUuidsList();
            const requestedUuids = uuidProtos.map((u) => uuid_1.UUID.fromU8Array(u.getRawUuid_asU8()).toString());
            callLog.count += 1;
            callLog.uuids.push(requestedUuids);
            const asOf = request.getAsOf();
            callLog.asOfSeconds.push((_b = (_a = asOf === null || asOf === void 0 ? void 0 : asOf.getTimestamp()) === null || _a === void 0 ? void 0 : _a.getSeconds()) !== null && _b !== void 0 ? _b : null);
            const response = new query_security_response_pb_1.QuerySecurityResponseProto();
            const found = [];
            for (const u of requestedUuids) {
                const proto = store.get(u);
                if (proto)
                    found.push(proto);
            }
            response.setSecurityResponseList(found);
            // Schedule async like a real gRPC client would.
            setImmediate(() => callback(null, response));
        },
    };
}
function mockPortfolioClient(store, callLog) {
    return {
        getByIds: (request, callback) => {
            var _a, _b;
            const uuidProtos = request.getUuidsList();
            const requestedUuids = uuidProtos.map((u) => uuid_1.UUID.fromU8Array(u.getRawUuid_asU8()).toString());
            callLog.count += 1;
            callLog.uuids.push(requestedUuids);
            const asOf = request.getAsOf();
            callLog.asOfSeconds.push((_b = (_a = asOf === null || asOf === void 0 ? void 0 : asOf.getTimestamp()) === null || _a === void 0 ? void 0 : _a.getSeconds()) !== null && _b !== void 0 ? _b : null);
            const response = new query_portfolio_response_pb_1.QueryPortfolioResponseProto();
            const found = [];
            for (const u of requestedUuids) {
                const proto = store.get(u);
                if (proto)
                    found.push(proto);
            }
            response.setPortfolioResponseList(found);
            setImmediate(() => callback(null, response));
        },
    };
}
function makeAsOf(epochSeconds) {
    const ts = new timestamp_pb_1.Timestamp();
    ts.setSeconds(epochSeconds);
    ts.setNanos(0);
    const lt = new local_timestamp_pb_1.LocalTimestampProto();
    lt.setTimestamp(ts);
    lt.setTimeZone('UTC');
    return lt;
}
function fullSecurity(uuid, issuerName) {
    const proto = new security_pb_1.SecurityProto();
    proto.setUuid(uuid.toUUIDProto());
    proto.setIsLink(false);
    proto.setIssuerName(issuerName);
    const ident = new identifier_pb_1.IdentifierProto();
    ident.setIdentifierValue(`TICKER-${issuerName}`);
    proto.setIdentifiersList([ident]);
    return proto;
}
function linkPrice(securityUuid, priceValue, asOf) {
    const linkSec = new security_pb_1.SecurityProto();
    linkSec.setUuid(securityUuid.toUUIDProto());
    linkSec.setIsLink(true);
    if (asOf)
        linkSec.setAsOf(asOf);
    const priceProto = new price_pb_1.PriceProto();
    priceProto.setUuid(uuid_1.UUID.random().toUUIDProto());
    priceProto.setSecurity(linkSec);
    const dv = (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(priceValue));
    priceProto.setPrice(dv);
    return new Price_1.default(priceProto);
}
describe('LinkResolver', () => {
    // Process-wide LinkCache singletons survive across tests, so clear them
    // between cases to keep tests independent (post-W4 the resolver no longer
    // owns its own cache).
    beforeEach(() => {
        LinkCacheModuleTop.SECURITY.clear();
        LinkCacheModuleTop.PORTFOLIO.clear();
    });
    test('bulk resolveSecurities dedupes UUIDs (5 prices, 3 unique → 1 RPC, 3 UUIDs)', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuidA = uuid_1.UUID.random();
        const uuidB = uuid_1.UUID.random();
        const uuidC = uuid_1.UUID.random();
        const store = new Map([
            [uuidA.toString(), fullSecurity(uuidA, 'AAPL')],
            [uuidB.toString(), fullSecurity(uuidB, 'MSFT')],
            [uuidC.toString(), fullSecurity(uuidC, 'GOOG')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const prices = [
            linkPrice(uuidA, '100'),
            linkPrice(uuidA, '101'),
            linkPrice(uuidB, '200'),
            linkPrice(uuidA, '102'),
            linkPrice(uuidC, '300'),
        ];
        yield resolver.resolveSecurities(prices);
        expect(callLog.count).toBe(1);
        expect(callLog.uuids[0].length).toBe(3);
        expect(new Set(callLog.uuids[0])).toEqual(new Set([uuidA.toString(), uuidB.toString(), uuidC.toString()]));
        // Each price's embedded security is now hydrated.
        for (const p of prices) {
            expect(p.proto.getSecurity().getIsLink()).toBe(false);
            expect(p.proto.getSecurity().getIssuerName().length).toBeGreaterThan(0);
        }
    }));
    test('cache hit: second getSecurity call for the same UUID does not re-RPC', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const sec1 = yield resolver.getSecurity(uuid);
        const sec2 = yield resolver.getSecurity(uuid);
        expect(callLog.count).toBe(1);
        expect(sec1.getIssuerName()).toBe('AAPL');
        expect(sec2.getIssuerName()).toBe('AAPL');
    }));
    test('concurrent same-UUID requests collapse to one RPC', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        // Fire N parallel calls for the same UUID before any resolves.
        const results = yield Promise.all([
            resolver.getSecurity(uuid),
            resolver.getSecurity(uuid),
            resolver.getSecurity(uuid),
            resolver.getSecurity(uuid),
        ]);
        expect(callLog.count).toBe(1);
        for (const r of results)
            expect(r.getIssuerName()).toBe('AAPL');
    }));
    test('LinkCache evict between calls forces refetch', () => __awaiter(void 0, void 0, void 0, function* () {
        // Post-W4 the resolver no longer owns its cache. Evict the entry from
        // LinkCache.SECURITY between calls to force a refetch — the equivalent
        // of the old `cacheSize=0` semantic.
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        yield resolver.getSecurity(uuid);
        LinkCacheModuleTop.SECURITY.evict(uuid.toString());
        yield resolver.getSecurity(uuid);
        expect(callLog.count).toBe(2);
    }));
    test('non-link items pass through unchanged (resolveSecurities is a no-op for them)', () => __awaiter(void 0, void 0, void 0, function* () {
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(new Map(), callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        // Build a Price whose embedded Security is NOT a link (full entity).
        const fullSec = fullSecurity(uuid_1.UUID.random(), 'AAPL');
        const priceProto = new price_pb_1.PriceProto();
        priceProto.setUuid(uuid_1.UUID.random().toUUIDProto());
        priceProto.setSecurity(fullSec);
        const dv = (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('100'));
        priceProto.setPrice(dv);
        const price = new Price_1.default(priceProto);
        yield resolver.resolveSecurities([price]);
        expect(callLog.count).toBe(0);
        expect(price.proto.getSecurity().getIssuerName()).toBe('AAPL');
    }));
    test('resolveSecurities skips items missing security', () => __awaiter(void 0, void 0, void 0, function* () {
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(new Map(), callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const priceProto = new price_pb_1.PriceProto();
        priceProto.setUuid(uuid_1.UUID.random().toUUIDProto());
        // No security set on this price.
        const dv = (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('100'));
        priceProto.setPrice(dv);
        const price = new Price_1.default(priceProto);
        yield resolver.resolveSecurities([price]);
        expect(callLog.count).toBe(0);
    }));
    test('cache cross-call: a second resolveSecurities call reuses the cache from the first', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuidA = uuid_1.UUID.random();
        const uuidB = uuid_1.UUID.random();
        const store = new Map([
            [uuidA.toString(), fullSecurity(uuidA, 'AAPL')],
            [uuidB.toString(), fullSecurity(uuidB, 'MSFT')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        // First call: 2 unique UUIDs → 1 RPC fetching both.
        yield resolver.resolveSecurities([linkPrice(uuidA, '1'), linkPrice(uuidB, '2')]);
        expect(callLog.count).toBe(1);
        expect(callLog.uuids[0].length).toBe(2);
        // Second call: both UUIDs already cached → 0 additional RPCs.
        yield resolver.resolveSecurities([linkPrice(uuidA, '3'), linkPrice(uuidB, '4')]);
        expect(callLog.count).toBe(1);
    }));
    // ---------- as_of-aware behavior (per is_link_pattern.md addendum) ----------
    test('link without as_of → request omits as_of (server returns latest)', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        yield resolver.resolveSecurities([linkPrice(uuid, '1')]);
        expect(callLog.count).toBe(1);
        expect(callLog.asOfSeconds[0]).toBeNull();
    }));
    test('link with as_of → request carries that as_of', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const t1 = makeAsOf(1700000000);
        yield resolver.resolveSecurities([linkPrice(uuid, '1', t1)]);
        expect(callLog.count).toBe(1);
        expect(callLog.asOfSeconds[0]).toBe(1700000000);
    }));
    test('two as_of buckets for the same UUID → 2 separate RPCs (one per bucket)', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const t1 = makeAsOf(1700000000);
        const t2 = makeAsOf(1800000000);
        yield resolver.resolveSecurities([
            linkPrice(uuid, '1', t1),
            linkPrice(uuid, '2', t2),
        ]);
        expect(callLog.count).toBe(2);
        expect(new Set(callLog.asOfSeconds)).toEqual(new Set([1700000000, 1800000000]));
    }));
    test('same as_of for the same UUID → still 1 RPC (proper bucket dedupe)', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const t1a = makeAsOf(1700000000);
        const t1b = makeAsOf(1700000000); // same moment, different proto instance
        yield resolver.resolveSecurities([
            linkPrice(uuid, '1', t1a),
            linkPrice(uuid, '2', t1b),
        ]);
        expect(callLog.count).toBe(1);
        expect(callLog.uuids[0]).toEqual([uuid.toString()]);
    }));
    test('cache key includes as_of: latest cached does NOT serve a t1 lookup, and vice versa', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [uuid.toString(), fullSecurity(uuid, 'AAPL')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, callLog),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const t1 = makeAsOf(1700000000);
        // First: latest. RPC fired.
        yield resolver.getSecurity(uuid);
        expect(callLog.count).toBe(1);
        expect(callLog.asOfSeconds[0]).toBeNull();
        // Second: as_of=t1. Should NOT be served by the "latest" cache → another RPC.
        yield resolver.getSecurity(uuid, t1);
        expect(callLog.count).toBe(2);
        expect(callLog.asOfSeconds[1]).toBe(1700000000);
        // Third: same (uuid, t1) → cache hit, no new RPC.
        yield resolver.getSecurity(uuid, makeAsOf(1700000000));
        expect(callLog.count).toBe(2);
    }));
});
const LinkCacheModule = __importStar(require("./link-cache"));
const datetime_1 = require("../models/utils/datetime");
const decimal_1 = require("../models/utils/decimal");
describe('LinkResolver write-through to LinkCache', () => {
    beforeEach(() => {
        LinkCacheModule.SECURITY.clear();
        LinkCacheModule.PORTFOLIO.clear();
    });
    function fullSecurityWithAsOf(uuid, issuer, asOf) {
        const proto = fullSecurity(uuid, issuer);
        proto.setAsOf(asOf);
        return proto;
    }
    test('getSecurity populates LinkCache.SECURITY', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const asOf = makeAsOf(1700000010);
        const store = new Map([
            [uuid.toString(), fullSecurityWithAsOf(uuid, 'ACME', asOf)],
        ]);
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, newCallLog()),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const out = yield resolver.getSecurity(uuid, asOf);
        expect(out.getIssuerName()).toBe('ACME');
        const cached = LinkCacheModule.SECURITY.get(uuid.toString(), new datetime_1.ZonedDateTime(asOf));
        expect(cached).toBeDefined();
        expect(cached.getIssuerName()).toBe('ACME');
    }));
    test('resolveSecurities populates LinkCache.SECURITY', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const asOf = makeAsOf(1700000011);
        const store = new Map([
            [uuid.toString(), fullSecurityWithAsOf(uuid, 'BULK', asOf)],
        ]);
        const resolver = new link_resolver_1.default({
            securityClient: mockSecurityClient(store, newCallLog()),
            portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
        });
        const linkSec = new security_pb_1.SecurityProto();
        linkSec.setUuid(uuid.toUUIDProto());
        linkSec.setIsLink(true);
        linkSec.setAsOf(asOf);
        const priceProto = new price_pb_1.PriceProto();
        priceProto.setUuid(uuid_1.UUID.random().toUUIDProto());
        priceProto.setSecurity(linkSec);
        const price = new Price_1.default(priceProto);
        yield resolver.resolveSecurities([price]);
        const cached = LinkCacheModule.SECURITY.get(uuid.toString(), new datetime_1.ZonedDateTime(asOf));
        expect(cached).toBeDefined();
        expect(cached.getIssuerName()).toBe('BULK');
    }));
});
const portfolio_pb_1 = require("../../fintekkers/models/portfolio/portfolio_pb");
const transaction_pb_1 = require("../../fintekkers/models/transaction/transaction_pb");
describe('LinkResolver: one id linked at two as_of dates (LM-680)', () => {
    const T1 = 1700000000;
    const T2 = 1800000000;
    beforeEach(() => {
        LinkCacheModule.SECURITY.clear();
        LinkCacheModule.PORTFOLIO.clear();
    });
    afterEach(() => {
        LinkCacheModule.SECURITY.clear();
        LinkCacheModule.PORTFOLIO.clear();
    });
    // Answers per (uuid, as_of seconds); a missing key is left out of the
    // reply. `slowAsOf` replies after the other buckets, to flip reply order.
    function vintageKey(uuid, secs) {
        return `${uuid}|${secs}`;
    }
    function vintageClient(store, callLog, makeResponse, slowAsOf) {
        return {
            getByIds: (request, callback) => {
                var _a, _b, _c;
                const requested = request.getUuidsList().map((u) => uuid_1.UUID.fromU8Array(u.getRawUuid_asU8()).toString());
                const secs = (_c = (_b = (_a = request.getAsOf()) === null || _a === void 0 ? void 0 : _a.getTimestamp()) === null || _b === void 0 ? void 0 : _b.getSeconds()) !== null && _c !== void 0 ? _c : null;
                callLog.count += 1;
                callLog.uuids.push(requested);
                callLog.asOfSeconds.push(secs);
                const found = [];
                for (const u of requested) {
                    const proto = store.get(vintageKey(u, secs));
                    if (proto)
                        found.push(proto);
                }
                const response = makeResponse(found);
                if (secs === slowAsOf) {
                    setTimeout(() => callback(null, response), 5);
                }
                else {
                    setImmediate(() => callback(null, response));
                }
            },
        };
    }
    function securityResponse(found) {
        const r = new query_security_response_pb_1.QuerySecurityResponseProto();
        r.setSecurityResponseList(found);
        return r;
    }
    function portfolioResponse(found) {
        const r = new query_portfolio_response_pb_1.QueryPortfolioResponseProto();
        r.setPortfolioResponseList(found);
        return r;
    }
    function secAt(uuid, issuer, secs) {
        const p = fullSecurity(uuid, issuer);
        p.setAsOf(makeAsOf(secs));
        return p;
    }
    function portAt(uuid, name, secs) {
        const p = new portfolio_pb_1.PortfolioProto();
        p.setUuid(uuid.toUUIDProto());
        p.setIsLink(false);
        p.setPortfolioName(name);
        p.setAsOf(makeAsOf(secs));
        return p;
    }
    function secLinkTxn(uuid, secs) {
        const link = new security_pb_1.SecurityProto();
        link.setUuid(uuid.toUUIDProto());
        link.setIsLink(true);
        if (secs !== null)
            link.setAsOf(makeAsOf(secs));
        const txn = new transaction_pb_1.TransactionProto();
        txn.setUuid(uuid_1.UUID.random().toUUIDProto());
        txn.setSecurity(link);
        return { proto: txn };
    }
    function portLinkTxn(uuid, secs) {
        const link = new portfolio_pb_1.PortfolioProto();
        link.setUuid(uuid.toUUIDProto());
        link.setIsLink(true);
        if (secs !== null)
            link.setAsOf(makeAsOf(secs));
        const txn = new transaction_pb_1.TransactionProto();
        txn.setUuid(uuid_1.UUID.random().toUUIDProto());
        txn.setPortfolio(link);
        return { proto: txn };
    }
    function failClient() {
        return { getByIds: () => { throw new Error('client should not be called in this test'); } };
    }
    const orders = [
        ['T1 first, T1 reply first', [T1, T2], T2],
        ['T1 first, T2 reply first', [T1, T2], T1],
        ['T2 first, T2 reply first', [T2, T1], T1],
        ['T2 first, T1 reply first', [T2, T1], T2],
    ];
    test.each(orders)('security at two dates resolves both (%s)', (_label, order, slowAsOf) => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [vintageKey(uuid.toString(), T1), secAt(uuid, 'OLD', T1)],
            [vintageKey(uuid.toString(), T2), secAt(uuid, 'NEW', T2)],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: vintageClient(store, callLog, securityResponse, slowAsOf),
            portfolioClient: failClient(),
        });
        const items = order.map((secs) => secLinkTxn(uuid, secs));
        yield resolver.resolveSecurities(items);
        const expected = { [T1]: 'OLD', [T2]: 'NEW' };
        items.forEach((item, i) => {
            const sec = item.proto.getSecurity();
            expect(sec.getIsLink()).toBe(false);
            expect(sec.getIssuerName()).toBe(expected[order[i]]);
            expect(sec.getAsOf().getTimestamp().getSeconds()).toBe(order[i]);
        });
        expect(callLog.count).toBe(2);
    }));
    test.each(orders)('portfolio at two dates resolves both (%s)', (_label, order, slowAsOf) => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [vintageKey(uuid.toString(), T1), portAt(uuid, 'OLD', T1)],
            [vintageKey(uuid.toString(), T2), portAt(uuid, 'NEW', T2)],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: failClient(),
            portfolioClient: vintageClient(store, callLog, portfolioResponse, slowAsOf),
        });
        const items = order.map((secs) => portLinkTxn(uuid, secs));
        yield resolver.resolvePortfolios(items);
        const expected = { [T1]: 'OLD', [T2]: 'NEW' };
        items.forEach((item, i) => {
            const port = item.proto.getPortfolio();
            expect(port.getIsLink()).toBe(false);
            expect(port.getPortfolioName()).toBe(expected[order[i]]);
            expect(port.getAsOf().getTimestamp().getSeconds()).toBe(order[i]);
        });
        expect(callLog.count).toBe(2);
    }));
    test('a security the server leaves out comes back as the original link', () => __awaiter(void 0, void 0, void 0, function* () {
        const a = uuid_1.UUID.random();
        const b = uuid_1.UUID.random();
        const store = new Map([
            [vintageKey(a.toString(), T1), secAt(a, 'A1', T1)],
            [vintageKey(a.toString(), T2), secAt(a, 'A2', T2)],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: vintageClient(store, callLog, securityResponse),
            portfolioClient: failClient(),
        });
        const items = [secLinkTxn(a, T1), secLinkTxn(b, T1), secLinkTxn(a, T2)];
        const originals = items.map((i) => i.proto.cloneMessage().toObject());
        const out = yield resolver.resolveSecurities(items);
        expect(out).toHaveLength(3);
        expect(out).toBe(items);
        expect(out[1].proto.toObject()).toEqual(originals[1]);
        expect(out[1].proto.getSecurity().getIsLink()).toBe(true);
        expect(out[0].proto.getSecurity().getIssuerName()).toBe('A1');
        expect(out[2].proto.getSecurity().getIssuerName()).toBe('A2');
        expect(out.map((i) => i.proto.getUuid().toObject())).toEqual(originals.map((o) => o.uuid));
        expect(callLog.count).toBe(2);
    }));
    test('a portfolio the server leaves out comes back as the original link', () => __awaiter(void 0, void 0, void 0, function* () {
        const a = uuid_1.UUID.random();
        const b = uuid_1.UUID.random();
        const store = new Map([
            [vintageKey(a.toString(), T1), portAt(a, 'A1', T1)],
            [vintageKey(a.toString(), T2), portAt(a, 'A2', T2)],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: failClient(),
            portfolioClient: vintageClient(store, callLog, portfolioResponse),
        });
        const items = [portLinkTxn(a, T1), portLinkTxn(b, T1), portLinkTxn(a, T2)];
        const originalB = items[1].proto.cloneMessage().toObject();
        const out = yield resolver.resolvePortfolios(items);
        expect(out).toHaveLength(3);
        expect(out[1].proto.toObject()).toEqual(originalB);
        expect(out[0].proto.getPortfolio().getPortfolioName()).toBe('A1');
        expect(out[2].proto.getPortfolio().getPortfolioName()).toBe('A2');
        expect(callLog.count).toBe(2);
    }));
    test('warm cache at another date never serves that date', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        const store = new Map([
            [vintageKey(uuid.toString(), T1), secAt(uuid, 'OLD', T1)],
            [vintageKey(uuid.toString(), T2), secAt(uuid, 'NEW', T2)],
        ]);
        LinkCacheModule.SECURITY.put(uuid.toString(), store.get(vintageKey(uuid.toString(), T2)), new datetime_1.ZonedDateTime(makeAsOf(T2)));
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: vintageClient(store, callLog, securityResponse),
            portfolioClient: failClient(),
        });
        const items = [secLinkTxn(uuid, T1), secLinkTxn(uuid, T2)];
        yield resolver.resolveSecurities(items);
        expect(items[0].proto.getSecurity().getIssuerName()).toBe('OLD');
        expect(items[1].proto.getSecurity().getIssuerName()).toBe('NEW');
        expect(callLog.count).toBe(1);
        expect(callLog.asOfSeconds).toEqual([T1]);
    }));
    test('a dateless link is not served from a dated cache entry', () => __awaiter(void 0, void 0, void 0, function* () {
        const uuid = uuid_1.UUID.random();
        LinkCacheModule.SECURITY.put(uuid.toString(), secAt(uuid, 'DATED', T2), new datetime_1.ZonedDateTime(makeAsOf(T2)));
        const store = new Map([
            [vintageKey(uuid.toString(), null), fullSecurity(uuid, 'LATEST')],
        ]);
        const callLog = newCallLog();
        const resolver = new link_resolver_1.default({
            securityClient: vintageClient(store, callLog, securityResponse),
            portfolioClient: failClient(),
        });
        const items = [secLinkTxn(uuid, null)];
        yield resolver.resolveSecurities(items);
        expect(items[0].proto.getSecurity().getIssuerName()).toBe('LATEST');
        expect(callLog.asOfSeconds).toEqual([null]);
    }));
});
//# sourceMappingURL=link-resolver.test.js.map