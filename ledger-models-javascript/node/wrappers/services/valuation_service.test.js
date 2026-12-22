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
 * LM-636: ValuationService through the real gRPC client, with an API key,
 * against an in-memory Valuation server on 127.0.0.1 (valuation_fake_server.ts).
 * Never the live broker or valuation-service.
 *
 * Golden case (Quant sub-step): the wrapper does no maths, so the check is
 * that one fixed ValuationRequestProto arrives byte for byte as the committed
 * GOLDEN_HEX. Its inputs are test-fixtures/product-inputs/bond.json's.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
const grpc = __importStar(require("@grpc/grpc-js"));
const measure_pb_1 = require("../../fintekkers/models/position/measure_pb");
const position_pb_1 = require("../../fintekkers/models/position/position_pb");
const price_series_pb_1 = require("../../fintekkers/models/price/price_series_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const object_type_pb_1 = require("../../fintekkers/models/util/object_type_pb");
const curve_request_pb_1 = require("../../fintekkers/requests/valuation/curve_request_pb");
const price_series_input_pb_1 = require("../../fintekkers/requests/valuation/price_series_input_pb");
const product_inputs_pb_1 = require("../../fintekkers/requests/valuation/product_inputs_pb");
const valuation_request_pb_1 = require("../../fintekkers/requests/valuation/valuation_request_pb");
const ValuationRequests_1 = require("../requests/valuation/ValuationRequests");
const uuid_1 = require("../models/utils/uuid");
const object_types_1 = require("../util/object-types");
const ValuationService_1 = require("./valuation-service/ValuationService");
const valuation_fake_server_1 = require("./valuation_fake_server");
const KEY = 'test-key';
// bond.json's typed asof and position, and its bond ProductInput for
// security 00000000-0000-0000-0000-000000000001.
const ASOF_HEX = '0a06088080bfd6061210416d65726963612f4e65775f596f726b';
const POSITION_HEX = '5801a20107080112035a0164';
const PRODUCT_INPUT_HEX = '0a500a462a120a10000000000000000000000000000000015002620746697874757265c20c240a065a0201a96002100118022a045a0203e8320708e80f1001180f3a0708f20f1001180f12065a0226f76002';
const SECURITY_UUID = '00000000-0000-0000-0000-000000000001';
const MEASURES = [measure_pb_1.MeasureProto.MARKET_VALUE, measure_pb_1.MeasureProto.YIELD_TO_MATURITY];
/** ValuationRequests.typed(ASOF, PRODUCT_INPUT, POSITION, MEASURES), serialized. Committed, never rebuilt here. */
const GOLDEN_HEX = '08840112021801f201020207aa010c5801a20107080112035a0164ba011a0a06088080bfd6061210416d65726963612f4e65775f596f726b'
    + 'b204520a500a462a120a10000000000000000000000000000000015002620746697874757265c20c240a065a0201a96002100118022a045a'
    + '0203e8320708e80f1001180f3a0708f20f1001180f12065a0226f76002';
// Every variable the VALUATION address lookup reads; each test sets only the fake's.
const LOOKUP_VARS = ['BROKER_HOST', 'API_URL', 'VALUATION_SERVICE_HOST', 'VALUATION_SERVICE_PORT'];
let saved;
let fake;
const bytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const hexOf = (b) => Buffer.from(b).toString('hex');
function setEnv(name, value) {
    if (value === undefined)
        delete process.env[name];
    else
        process.env[name] = value;
}
function goldenRequest() {
    return ValuationRequests_1.ValuationRequests.typed(local_timestamp_pb_1.LocalTimestampProto.deserializeBinary(bytes(ASOF_HEX)), product_inputs_pb_1.ProductInput.deserializeBinary(bytes(PRODUCT_INPUT_HEX)), position_pb_1.PositionProto.deserializeBinary(bytes(POSITION_HEX)), MEASURES);
}
beforeEach(() => __awaiter(void 0, void 0, void 0, function* () {
    saved = LOOKUP_VARS.map(k => process.env[k]);
    LOOKUP_VARS.forEach(k => setEnv(k, undefined));
    fake = yield valuation_fake_server_1.FakeValuationServer.start();
    setEnv('VALUATION_SERVICE_HOST', '127.0.0.1');
    setEnv('VALUATION_SERVICE_PORT', String(fake.port));
}));
afterEach(() => __awaiter(void 0, void 0, void 0, function* () {
    yield fake.stop();
    LOOKUP_VARS.forEach((k, i) => setEnv(k, saved[i]));
    jest.restoreAllMocks();
}));
describe('ValuationService', () => {
    test('runValuation sends the measures, the security and x-api-key', () => __awaiter(void 0, void 0, void 0, function* () {
        const response = yield new ValuationService_1.ValuationService(KEY).runValuation(goldenRequest());
        expect(response.getObjectType()).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_VALUATION_RESPONSE);
        expect(fake.calls.map(c => c.rpc)).toEqual(['RunValuation']);
        const received = valuation_request_pb_1.ValuationRequestProto.deserializeBinary(fake.calls[0].bytes);
        expect(received.getMeasuresList()).toEqual(MEASURES);
        const security = received.getProductInput().getBond().getSecurity();
        expect(uuid_1.UUID.fromUUIDProto(security.getUuid()).toString()).toBe(SECURITY_UUID);
        expect(received.hasPositionInput()).toBe(true);
        expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('golden case: the request arrives byte for byte as the committed literal', () => __awaiter(void 0, void 0, void 0, function* () {
        yield new ValuationService_1.ValuationService(KEY).runValuation(goldenRequest());
        expect(fake.calls).toHaveLength(1);
        expect(hexOf(fake.calls[0].bytes)).toBe(GOLDEN_HEX);
    }));
    test('runPriceSeries reaches RunPriceSeries with x-api-key', () => __awaiter(void 0, void 0, void 0, function* () {
        const input = (0, object_types_1.stampOwn)(new price_series_input_pb_1.PriceSeriesInputProto())
            .setSecurityId(new uuid_1.UUID(uuid_1.UUID.fromString(SECURITY_UUID)).toUUIDProto())
            .setBasesList([price_series_pb_1.PriceSeriesBasisProto.RAW]);
        const response = yield new ValuationService_1.ValuationService(KEY).runPriceSeries(input);
        expect(response.getObjectType()).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);
        expect(fake.calls.map(c => c.rpc)).toEqual(['RunPriceSeries']);
        expect(hexOf(fake.calls[0].bytes)).toBe(hexOf(input.serializeBinary()));
        expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('runCurve reaches RunCurve with x-api-key', () => __awaiter(void 0, void 0, void 0, function* () {
        const request = (0, object_types_1.stampOwn)(new curve_request_pb_1.CurveRequestProto())
            .setAsofDatetime(local_timestamp_pb_1.LocalTimestampProto.deserializeBinary(bytes(ASOF_HEX)));
        const response = yield new ValuationService_1.ValuationService(KEY).runCurve(request);
        expect(response.getObjectType()).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_CURVE_RESPONSE);
        expect(fake.calls.map(c => c.rpc)).toEqual(['RunCurve']);
        expect(hexOf(fake.calls[0].bytes)).toBe(hexOf(request.serializeBinary()));
        expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
    }));
    test('a failed runValuation never puts the key in the error or the console', () => __awaiter(void 0, void 0, void 0, function* () {
        fake.failWith = grpc.status.UNAVAILABLE;
        const spies = ['log', 'info', 'warn', 'error', 'debug']
            .map(level => jest.spyOn(console, level).mockImplementation(() => undefined));
        const err = yield new ValuationService_1.ValuationService(KEY).runValuation(goldenRequest())
            .then(() => { throw new Error('expected a failure'); }, (e) => e);
        expect(err.code).toBe(grpc.status.UNAVAILABLE);
        expect(fake.calls[0].metadata.get('x-api-key')).toEqual([KEY]);
        expect(err.message).not.toContain(KEY);
        expect(JSON.stringify(err)).not.toContain(KEY);
        for (const spy of spies)
            expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
    }));
});
//# sourceMappingURL=valuation_service.test.js.map