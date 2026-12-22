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
 * LM-636: SecurityService.getPriceSeries through the real gRPC client, with
 * an API key, against an in-memory Security server on 127.0.0.1
 * (security_price_series_fake_server.ts). Never the live broker or ledger.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
const grpc = __importStar(require("@grpc/grpc-js"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const price_series_pb_1 = require("../../fintekkers/models/price/price_series_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const object_type_pb_1 = require("../../fintekkers/models/util/object_type_pb");
const errors_1 = require("../models/errors");
const datetime_1 = require("../models/utils/datetime");
const uuid_1 = require("../models/utils/uuid");
const SecurityService_1 = require("./security-service/SecurityService");
const security_price_series_fake_server_1 = require("./security_price_series_fake_server");
const KEY = 'test-key';
const SECURITY_UUID = '5f0c2a1e-7b3d-4c8e-9a10-2b3c4d5e6f70';
const AS_OF_SECONDS = Date.UTC(2026, 11, 1, 21, 0, 0) / 1000;
// Every variable the SECURITY address lookup reads; each test sets only the fake's.
const LOOKUP_VARS = ['BROKER_HOST', 'API_URL', 'LEDGER_SERVICE_HOST', 'LEDGER_SERVICE_PORT'];
let saved;
let fake;
function setEnv(name, value) {
    if (value === undefined)
        delete process.env[name];
    else
        process.env[name] = value;
}
function iso(d) {
    return `${d.getYear()}-${String(d.getMonth()).padStart(2, '0')}-${String(d.getDay()).padStart(2, '0')}`;
}
function asOf() {
    return new datetime_1.ZonedDateTime(new local_timestamp_pb_1.LocalTimestampProto()
        .setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(AS_OF_SECONDS).setNanos(0)).setTimeZone('UTC'));
}
beforeEach(() => __awaiter(void 0, void 0, void 0, function* () {
    saved = LOOKUP_VARS.map(k => process.env[k]);
    LOOKUP_VARS.forEach(k => setEnv(k, undefined));
    fake = yield security_price_series_fake_server_1.FakeSecurityPriceSeriesServer.start();
    setEnv('LEDGER_SERVICE_HOST', '127.0.0.1');
    setEnv('LEDGER_SERVICE_PORT', String(fake.port));
}));
afterEach(() => __awaiter(void 0, void 0, void 0, function* () {
    yield fake.stop();
    LOOKUP_VARS.forEach((k, i) => setEnv(k, saved[i]));
    jest.restoreAllMocks();
}));
describe('SecurityService.getPriceSeries', () => {
    test('sends the security, both bases in order, the dates, as_of and x-api-key', () => __awaiter(void 0, void 0, void 0, function* () {
        const response = yield new SecurityService_1.SecurityService(KEY).getPriceSeries(SECURITY_UUID, [price_series_pb_1.PriceSeriesBasisProto.TOTAL_RETURN, price_series_pb_1.PriceSeriesBasisProto.RAW], '2026-01-02', '2026-11-30', asOf());
        expect(response.getObjectType()).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);
        expect(fake.requests).toHaveLength(1);
        const request = fake.requests[0];
        expect(request.getObjectType()).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST);
        expect(uuid_1.UUID.fromUUIDProto(request.getSecurityId()).toString()).toBe(SECURITY_UUID);
        expect(request.getBasesList()).toEqual([price_series_pb_1.PriceSeriesBasisProto.TOTAL_RETURN, price_series_pb_1.PriceSeriesBasisProto.RAW]);
        expect(iso(request.getStartDate())).toBe('2026-01-02');
        expect(iso(request.getEndDate())).toBe('2026-11-30');
        expect(request.hasAsOf()).toBe(true);
        expect(request.getAsOf().getTimestamp().getSeconds()).toBe(AS_OF_SECONDS);
        expect(request.getAsOf().getTimeZone()).toBe('UTC');
        expect(fake.metadata[0].get('x-api-key')).toEqual([KEY]);
    }));
    test('leaves as_of unset when asOf is omitted', () => __awaiter(void 0, void 0, void 0, function* () {
        yield new SecurityService_1.SecurityService(KEY).getPriceSeries(new uuid_1.UUID(uuid_1.UUID.fromString(SECURITY_UUID)), [price_series_pb_1.PriceSeriesBasisProto.PRICE_RETURN], '2026-01-02', '2026-01-31');
        expect(fake.requests).toHaveLength(1);
        expect(fake.requests[0].hasAsOf()).toBe(false);
        expect(fake.requests[0].getBasesList()).toEqual([price_series_pb_1.PriceSeriesBasisProto.PRICE_RETURN]);
        expect(fake.metadata[0].get('x-api-key')).toEqual([KEY]);
    }));
    test('empty bases: ModelValidationError on bases and no call', () => __awaiter(void 0, void 0, void 0, function* () {
        const call = new SecurityService_1.SecurityService(KEY).getPriceSeries(SECURITY_UUID, [], '2026-01-02', '2026-01-31');
        yield expect(call).rejects.toBeInstanceOf(errors_1.ModelValidationError);
        yield call.catch((e) => expect(e.violations.map(v => v.getField())).toEqual(['bases']));
        expect(fake.requests).toHaveLength(0);
    }));
    test('a failed call never puts the key in the error or the console', () => __awaiter(void 0, void 0, void 0, function* () {
        fake.failWith = grpc.status.UNAVAILABLE;
        const spies = ['log', 'info', 'warn', 'error', 'debug']
            .map(level => jest.spyOn(console, level).mockImplementation(() => undefined));
        const err = yield new SecurityService_1.SecurityService(KEY)
            .getPriceSeries(SECURITY_UUID, [price_series_pb_1.PriceSeriesBasisProto.RAW], '2026-01-02', '2026-01-31')
            .then(() => { throw new Error('expected a failure'); }, (e) => e);
        expect(err.code).toBe(grpc.status.UNAVAILABLE);
        expect(fake.metadata[0].get('x-api-key')).toEqual([KEY]);
        expect(err.message).not.toContain(KEY);
        expect(JSON.stringify(err)).not.toContain(KEY);
        for (const spy of spies)
            expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
    }));
});
//# sourceMappingURL=security_price_series.test.js.map