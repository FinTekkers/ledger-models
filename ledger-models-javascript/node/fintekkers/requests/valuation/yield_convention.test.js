"use strict";
/**
 * LM-522 — the yield convention contract.
 *
 * BondInput.yield_convention (3) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips inside a
 * ValuationRequestProto, and request bytes written by v1.1.62 (before LM-522)
 * parse as COMPOUNDED.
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
const product_inputs_pb_1 = require("./product_inputs_pb");
const valuation_request_pb_1 = require("./valuation_request_pb");
const OLD_REQUEST_HEX = path.resolve(__dirname, '../../../../../test-fixtures/wire/lm-509-request-v1.1.62.hex');
describe('LM-522 yield convention', () => {
    test('enum numbers', () => {
        expect(product_inputs_pb_1.YieldConventionProto.COMPOUNDED).toBe(0);
        expect(product_inputs_pb_1.YieldConventionProto.STREET).toBe(1);
    });
    test('STREET round-trips', () => {
        var _a, _b, _c, _d;
        const request = new valuation_request_pb_1.ValuationRequestProto().setProductInput(new product_inputs_pb_1.ProductInput().setBond(new product_inputs_pb_1.BondInput().setYieldConvention(product_inputs_pb_1.YieldConventionProto.STREET)));
        const parsed = valuation_request_pb_1.ValuationRequestProto.deserializeBinary(request.serializeBinary());
        expect((_b = (_a = parsed.getProductInput()) === null || _a === void 0 ? void 0 : _a.getBond()) === null || _b === void 0 ? void 0 : _b.getYieldConvention()).toBe(product_inputs_pb_1.YieldConventionProto.STREET);
        expect((_d = (_c = parsed.getProductInput()) === null || _c === void 0 ? void 0 : _c.getBond()) === null || _d === void 0 ? void 0 : _d.getYieldConvention()).toBe(1);
    });
    test('v1.1.62 request bytes read COMPOUNDED', () => {
        var _a, _b, _c, _d, _e;
        const bytes = Uint8Array.from(Buffer.from(fs.readFileSync(OLD_REQUEST_HEX, 'utf8').trim(), 'hex'));
        const parsed = valuation_request_pb_1.ValuationRequestProto.deserializeBinary(bytes);
        expect((_a = parsed.getProductInput()) === null || _a === void 0 ? void 0 : _a.hasBond()).toBe(true);
        expect((_c = (_b = parsed.getProductInput()) === null || _b === void 0 ? void 0 : _b.getBond()) === null || _c === void 0 ? void 0 : _c.getYieldConvention()).toBe(product_inputs_pb_1.YieldConventionProto.COMPOUNDED);
        expect((_e = (_d = parsed.getProductInput()) === null || _d === void 0 ? void 0 : _d.getBond()) === null || _e === void 0 ? void 0 : _e.getYieldConvention()).toBe(0);
    });
});
//# sourceMappingURL=yield_convention.test.js.map