"use strict";
/**
 * LM-522 — the yield convention contract.
 *
 * ValuationRequestProto.yield_convention (90) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, and request
 * bytes written by v1.1.62 (before LM-522) parse as COMPOUNDED.
 */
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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const valuation_request_pb_1 = require("./valuation_request_pb");
const OLD_REQUEST_HEX = path.resolve(__dirname, '../../../../../test-fixtures/wire/lm-509-request-v1.1.62.hex');
describe('LM-522 yield convention', () => {
    test('enum numbers', () => {
        expect(valuation_request_pb_1.YieldConventionProto.COMPOUNDED).toBe(0);
        expect(valuation_request_pb_1.YieldConventionProto.STREET).toBe(1);
    });
    test('STREET round-trips', () => {
        const request = new valuation_request_pb_1.ValuationRequestProto().setYieldConvention(valuation_request_pb_1.YieldConventionProto.STREET);
        const parsed = valuation_request_pb_1.ValuationRequestProto.deserializeBinary(request.serializeBinary());
        expect(parsed.getYieldConvention()).toBe(valuation_request_pb_1.YieldConventionProto.STREET);
        expect(parsed.getYieldConvention()).toBe(1);
    });
    test('v1.1.62 request bytes read COMPOUNDED', () => {
        const bytes = Uint8Array.from(Buffer.from(fs.readFileSync(OLD_REQUEST_HEX, 'utf8').trim(), 'hex'));
        const parsed = valuation_request_pb_1.ValuationRequestProto.deserializeBinary(bytes);
        expect(parsed.hasProductInput()).toBe(true);
        expect(parsed.getYieldConvention()).toBe(valuation_request_pb_1.YieldConventionProto.COMPOUNDED);
        expect(parsed.getYieldConvention()).toBe(0);
    });
});
//# sourceMappingURL=yield_convention.test.js.map