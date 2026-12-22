"use strict";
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
const security_metric_type_pb_1 = require("../../fintekkers/models/security/security_metric_type_pb");
const create_security_metric_request_pb_1 = require("../../fintekkers/requests/security_metric/create_security_metric_request_pb");
const security_metric_1 = require("../models/security/security_metric");
const serviceaddress_1 = require("../util/serviceaddress");
const SecurityMetricService_1 = require("./security-metric-service/SecurityMetricService");
const security_metric_fake_server_1 = require("./security_metric_fake_server");
const KEY = 'test-key';
const SHARES = security_metric_type_pb_1.SecurityMetricTypeProto.SHARES_OUTSTANDING;
let fake;
let fetchers;
let services;
function env(port) {
    return { PRICE_SERVICE_HOST: '127.0.0.1', PRICE_SERVICE_PORT: String(port) };
}
function fetcher(options = {}) {
    const f = new SecurityMetricService_1.GrpcSecurityMetricFetcher((0, serviceaddress_1.resolve)(serviceaddress_1.Service.SECURITY_METRIC, env(fake.port)), options);
    fetchers.push(f);
    return f;
}
function service(s) {
    services.push(s);
    return s;
}
/** One GetLatest, one Search and one CreateOrUpdate through `s`. */
function callAllThree(s) {
    return __awaiter(this, void 0, void 0, function* () {
        yield s.get(SHARES, [security_metric_fake_server_1.SPY_UUID], '2026-11-23');
        yield s.getHistory(SHARES, security_metric_fake_server_1.SPY_UUID, '2026-11-01', '2026-11-30');
        yield s.record(SHARES, security_metric_fake_server_1.SPY_UUID, { '2026-11-21': '15210000000' });
    });
}
function keysOf(metadata) {
    return Object.keys(metadata.getMap()).sort();
}
beforeEach(() => __awaiter(void 0, void 0, void 0, function* () {
    fake = yield security_metric_fake_server_1.FakeSecurityMetricServer.start();
    fetchers = [];
    services = [];
}));
afterEach(() => __awaiter(void 0, void 0, void 0, function* () {
    services.forEach(s => s.close());
    fetchers.forEach(f => f.close());
    yield fake.stop();
    jest.restoreAllMocks();
}));
describe('GrpcSecurityMetricFetcher apiKey', () => {
    test('with a key, GetLatest, Search and CreateOrUpdate each send x-api-key once', () => __awaiter(void 0, void 0, void 0, function* () {
        yield callAllThree(service(new SecurityMetricService_1.SecurityMetricService({ fetcher: fetcher({ apiKey: KEY }) })));
        expect(fake.received.map(r => r.rpc)).toEqual(['GetLatest', 'Search', 'CreateOrUpdate']);
        for (const { metadata } of fake.received)
            expect(metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('two calls on one fetcher each carry exactly one x-api-key', () => __awaiter(void 0, void 0, void 0, function* () {
        const s = service(new SecurityMetricService_1.SecurityMetricService({ fetcher: fetcher({ apiKey: KEY }) }));
        yield callAllThree(s);
        yield callAllThree(s);
        expect(fake.received).toHaveLength(6);
        for (const { metadata } of fake.received)
            expect(metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('without a key, no x-api-key and no other custom key on any call', () => __awaiter(void 0, void 0, void 0, function* () {
        yield callAllThree(service(new SecurityMetricService_1.SecurityMetricService({ fetcher: fetcher({ apiKey: KEY }) })));
        const keyed = fake.received.splice(0).map(r => keysOf(r.metadata));
        yield callAllThree(service(new SecurityMetricService_1.SecurityMetricService({ fetcher: fetcher() })));
        expect(fake.received.map(r => r.rpc)).toEqual(['GetLatest', 'Search', 'CreateOrUpdate']);
        fake.received.forEach(({ metadata }, i) => {
            expect(metadata.get('x-api-key')).toEqual([]);
            expect(keysOf(metadata)).toEqual(keyed[i].filter(k => k !== 'x-api-key'));
        });
    }));
    test('new SecurityMetricService({ apiKey }) passes the key to its default fetcher', () => __awaiter(void 0, void 0, void 0, function* () {
        yield service(new SecurityMetricService_1.SecurityMetricService({ env: env(fake.port), apiKey: KEY })).get(SHARES, [security_metric_fake_server_1.SPY_UUID], '2026-11-23');
        expect(fake.received).toHaveLength(1);
        expect(fake.received[0].metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('SecurityMetricService.fromEnv(env, { apiKey }) passes the key to its default fetcher', () => __awaiter(void 0, void 0, void 0, function* () {
        yield service(SecurityMetricService_1.SecurityMetricService.fromEnv(env(fake.port), { apiKey: KEY }))
            .getHistory(SHARES, security_metric_fake_server_1.SPY_UUID, '2026-11-01', '2026-11-30');
        expect(fake.received).toHaveLength(1);
        expect(fake.received[0].metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('a failed call never puts the key in the error or the console', () => __awaiter(void 0, void 0, void 0, function* () {
        const spies = ['log', 'info', 'warn', 'error', 'debug']
            .map(level => jest.spyOn(console, level).mockImplementation(() => undefined));
        // The fake rejects a CreateOrUpdate with no series as INVALID_ARGUMENT.
        const err = yield fetcher({ apiKey: KEY }).createOrUpdate(new create_security_metric_request_pb_1.CreateSecurityMetricRequestProto())
            .then(() => { throw new Error('expected a failure'); }, (e) => e);
        expect(err).toBeInstanceOf(security_metric_1.SecurityMetricServiceError);
        expect(err.codeName).toBe('INVALID_ARGUMENT');
        expect(fake.received[0].metadata.get('x-api-key')).toEqual([KEY]);
        expect(err.message).not.toContain(KEY);
        expect(JSON.stringify(err)).not.toContain(KEY);
        for (const spy of spies)
            expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
    }));
});
//# sourceMappingURL=security_metric_apikey.test.js.map