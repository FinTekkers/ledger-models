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
 * LM-704: Security.GetValuation, SecurityValuationRequestProto and
 * SecurityValuationResponseProto. The messages round-trip unchanged, with
 * both stored prices set and with both unset; unset reads back absent
 * (has* is false), never a default PriceProto. The generated typings and
 * stubs carry getValuation as a unary call: the generated SecurityClient
 * calls an in-memory Security server on 127.0.0.1, never the live broker or
 * ledger. Parity with Java SecurityValuationRoundtripTest, Python
 * test_lm704_security_valuation.py and Rust security_valuation_roundtrip_test.rs.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
const grpc = __importStar(require("@grpc/grpc-js"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const measure_pb_1 = require("../../fintekkers/models/position/measure_pb");
const position_util_pb_1 = require("../../fintekkers/models/position/position_util_pb");
const price_pb_1 = require("../../fintekkers/models/price/price_pb");
const security_pb_1 = require("../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../fintekkers/models/util/local_date_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const object_type_pb_1 = require("../../fintekkers/models/util/object_type_pb");
const security_valuation_request_pb_1 = require("../../fintekkers/requests/security/security_valuation_request_pb");
const security_valuation_response_pb_1 = require("../../fintekkers/requests/security/security_valuation_response_pb");
const summary_pb_1 = require("../../fintekkers/requests/util/errors/summary_pb");
const valuation_response_pb_1 = require("../../fintekkers/requests/valuation/valuation_response_pb");
const security_service_grpc_pb_1 = require("../../fintekkers/services/security-service/security_service_grpc_pb");
const decimal_1 = require("../models/utils/decimal");
const uuid_1 = require("../models/utils/uuid");
const object_types_1 = require("../util/object-types");
const OPTION = new uuid_1.UUID(uuid_1.UUID.fromString('7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d')).toUUIDProto();
const UNDERLIER = new uuid_1.UUID(uuid_1.UUID.fromString('00000000-0000-0000-0000-000000000003')).toUUIDProto();
const MEASURES = [measure_pb_1.MeasureProto.MARKET_VALUE, measure_pb_1.MeasureProto.DELTA, measure_pb_1.MeasureProto.GAMMA];
function at(seconds) {
    return new local_timestamp_pb_1.LocalTimestampProto().setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(seconds)).setTimeZone('America/New_York');
}
const VALUATION_SECONDS = 1798934400;
const PRICE_SECONDS = 1798848000;
function request() {
    return (0, object_types_1.stampOwn)(new security_valuation_request_pb_1.SecurityValuationRequestProto()
        .setSecurityId(OPTION).setAsofDatetime(at(VALUATION_SECONDS)).setMeasuresList(MEASURES));
}
/** A stored price whose security is a link: is_link and uuid only. */
function storedPrice(security, value) {
    return new price_pb_1.PriceProto().setAsOf(at(PRICE_SECONDS)).setPrice((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value)))
        .setSecurity(new security_pb_1.SecurityProto().setIsLink(true).setUuid(security));
}
function responseWithPrices() {
    const valuation = (0, object_types_1.stampOwn)(new valuation_response_pb_1.ValuationResponseProto()
        .setMeasureResultsList([new position_util_pb_1.MeasureMapEntry().setMeasure(measure_pb_1.MeasureProto.DELTA)
            .setMeasureDecimalValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('0.54')))])
        .setSummary(new summary_pb_1.SummaryProto())
        .setOptionInputsUsed(new valuation_response_pb_1.OptionInputsUsedProto()
        .setPriceDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(12).setDay(24))));
    return (0, object_types_1.stampOwn)(new security_valuation_response_pb_1.SecurityValuationResponseProto()
        .setValuation(valuation)
        .setSecurityPrice(storedPrice(OPTION, '1.42'))
        .setUnderlierPrice(storedPrice(UNDERLIER, '265.10')));
}
function canonical(price) {
    return (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(price.getPrice()));
}
describe('LM-704 round-trips (metric 1)', () => {
    test('the request round-trips unchanged', () => {
        const original = request();
        const decoded = security_valuation_request_pb_1.SecurityValuationRequestProto.deserializeBinary(original.serializeBinary());
        expect(decoded.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(decoded)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_REQUEST);
        expect(decoded.getSecurityId().getRawUuid_asB64()).toBe(OPTION.getRawUuid_asB64());
        expect(decoded.getAsofDatetime().getTimestamp().getSeconds()).toBe(VALUATION_SECONDS);
        expect(decoded.getMeasuresList()).toEqual(MEASURES);
    });
    test('a response with both prices round-trips unchanged', () => {
        const original = responseWithPrices();
        const decoded = security_valuation_response_pb_1.SecurityValuationResponseProto.deserializeBinary(original.serializeBinary());
        expect(decoded.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(decoded)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
        expect(decoded.hasSecurityPrice()).toBe(true);
        expect(decoded.hasUnderlierPrice()).toBe(true);
        expect(canonical(decoded.getSecurityPrice())).toBe('1.42');
        expect(canonical(decoded.getUnderlierPrice())).toBe('265.10');
        expect(decoded.getSecurityPrice().getAsOf().getTimestamp().getSeconds()).toBe(PRICE_SECONDS);
        const link = decoded.getUnderlierPrice().getSecurity();
        expect(link.getIsLink()).toBe(true);
        expect(link.getUuid().getRawUuid_asB64()).toBe(UNDERLIER.getRawUuid_asB64());
        expect(decoded.getValuation().getMeasureResultsList().map(m => m.getMeasure())).toEqual([measure_pb_1.MeasureProto.DELTA]);
    });
    test('a response with both prices unset reads them back absent', () => {
        const original = (0, object_types_1.stampOwn)(new security_valuation_response_pb_1.SecurityValuationResponseProto());
        const decoded = security_valuation_response_pb_1.SecurityValuationResponseProto.deserializeBinary(original.serializeBinary());
        expect(decoded.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(decoded)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
        expect(decoded.hasSecurityPrice()).toBe(false);
        expect(decoded.hasUnderlierPrice()).toBe(false);
        expect(decoded.hasValuation()).toBe(false);
        expect(decoded.getSecurityPrice()).toBeUndefined();
        expect(decoded.getUnderlierPrice()).toBeUndefined();
    });
});
describe('LM-704 Security.GetValuation (metric 2)', () => {
    test('the service definition declares a unary GetValuation with the new types', () => {
        // Typed through the .d.ts: this fails to compile if the declaration is
        // missing or its path or stream flags change.
        const definition = security_service_grpc_pb_1.SecurityService.getValuation;
        expect(definition.path).toBe('/fintekkers.services.security_service.Security/GetValuation');
        expect(definition.requestStream).toBe(false);
        expect(definition.responseStream).toBe(false);
        const bytes = Buffer.from(request().serializeBinary());
        expect(definition.requestSerialize(request())).toEqual(bytes);
        const response = responseWithPrices();
        expect(definition.responseDeserialize(Buffer.from(response.serializeBinary())).toObject()).toEqual(response.toObject());
    });
    test('the generated client calls getValuation on a server typed by ISecurityServer', () => __awaiter(void 0, void 0, void 0, function* () {
        const received = [];
        const getValuation = (call, callback) => {
            received.push(call.request);
            callback(null, (0, object_types_1.stampOwn)(new security_valuation_response_pb_1.SecurityValuationResponseProto().setSecurityPrice(storedPrice(OPTION, '1.42'))));
        };
        const server = new grpc.Server();
        const port = yield new Promise((resolve, reject) => {
            server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
        });
        server.addService(security_service_grpc_pb_1.SecurityService, { getValuation });
        // grpc-js 1.8 (this package's lockfile) serves only after start().
        server.start();
        const client = new security_service_grpc_pb_1.SecurityClient(`127.0.0.1:${port}`, grpc.credentials.createInsecure());
        try {
            const response = yield new Promise((resolve, reject) => {
                client.getValuation(request(), (err, res) => (err ? reject(err) : resolve(res)));
            });
            expect(received.map(r => r.toObject())).toEqual([request().toObject()]);
            expect((0, object_types_1.readType)(response)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_SECURITY_VALUATION_RESPONSE);
            expect(response.hasSecurityPrice()).toBe(true);
            expect(response.hasUnderlierPrice()).toBe(false);
            expect(response.hasValuation()).toBe(false);
        }
        finally {
            client.close();
            yield new Promise(resolve => server.tryShutdown(() => resolve()));
        }
    }));
});
//# sourceMappingURL=security_valuation.test.js.map