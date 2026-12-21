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
/**
 * LM-586: Z_SPREAD, G_SPREAD and CS01 are SUPPORTED on CORP_BOND, MUNI_BOND
 * and AGENCY and NOT_APPLICABLE on TREASURY_FRN. Owner ruling (21 Dec):
 * CONVEXITY, MODIFIED_DURATION, DV01 and WEIGHTED_AVERAGE_LIFE are SUPPORTED
 * on MORTGAGE_BACKED, and an MbsInput whose request asks only for
 * WEIGHTED_AVERAGE_LIFE passes validation without a price. Names are written
 * out, never read from the catalog. The planned CONVERTIBLE_BOND and COCO have
 * no ProductTypeProto value; measure_support.test.ts checks no entry covers
 * them.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const measure_support_1 = require("./measure_support");
const product_inputs_1 = require("./product_inputs");
const ValuationRequests_1 = require("../../requests/valuation/ValuationRequests");
const errors_1 = require("../errors");
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const position_pb_1 = require("../../../fintekkers/models/position/position_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const product_inputs_pb_1 = require("../../../fintekkers/requests/valuation/product_inputs_pb");
const ROOT = path.resolve(__dirname, '../../../../..');
const CREDIT_SPREADS = [measure_pb_1.MeasureProto.Z_SPREAD, measure_pb_1.MeasureProto.G_SPREAD, measure_pb_1.MeasureProto.CS01];
const MBS_SWITCHED_ON = [
    measure_pb_1.MeasureProto.CONVEXITY, measure_pb_1.MeasureProto.MODIFIED_DURATION, measure_pb_1.MeasureProto.DV01, measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE,
];
test.each([
    ['CORP_BOND', product_type_pb_1.ProductTypeProto.CORP_BOND],
    ['MUNI_BOND', product_type_pb_1.ProductTypeProto.MUNI_BOND],
    ['AGENCY', product_type_pb_1.ProductTypeProto.AGENCY],
])('Z_SPREAD, G_SPREAD and CS01 are SUPPORTED on %s', (_name, leaf) => {
    for (const measure of CREDIT_SPREADS) {
        expect([measure, (0, measure_support_1.measureSupport)(measure, leaf)]).toEqual([measure, measure_support_1.MeasureSupport.SUPPORTED]);
    }
});
test('Z_SPREAD, G_SPREAD and CS01 are NOT_APPLICABLE on TREASURY_FRN', () => {
    for (const measure of CREDIT_SPREADS) {
        expect([measure, (0, measure_support_1.measureSupport)(measure, product_type_pb_1.ProductTypeProto.TREASURY_FRN)])
            .toEqual([measure, measure_support_1.MeasureSupport.NOT_APPLICABLE]);
    }
});
test('the planned CONVERTIBLE_BOND and COCO have no ProductTypeProto value', () => {
    expect(Object.prototype.hasOwnProperty.call(product_type_pb_1.ProductTypeProto, 'CONVERTIBLE_BOND')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(product_type_pb_1.ProductTypeProto, 'COCO')).toBe(false);
});
test('CONVEXITY, MODIFIED_DURATION, DV01 and WEIGHTED_AVERAGE_LIFE are SUPPORTED on MORTGAGE_BACKED', () => {
    for (const measure of MBS_SWITCHED_ON) {
        expect([measure, (0, measure_support_1.measureSupport)(measure, product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)])
            .toEqual([measure, measure_support_1.MeasureSupport.SUPPORTED]);
    }
});
test('the bundled catalog is byte-identical to the source', () => {
    expect(fs.readFileSync(path.join(ROOT, 'ledger-models-javascript', 'catalog', 'measures.json')))
        .toEqual(fs.readFileSync(path.join(ROOT, 'ledger-models-protos', 'catalog', 'measures.json')));
});
// ---------- a WAL-only MbsInput needs no price ----------
/** A WAL request's MbsInput with no clean_price and no model_yield, shared with Java, Python and Rust. */
function mbsWithoutPrice() {
    const file = path.join(ROOT, 'test-fixtures', 'product-inputs', 'mbs-missing-price.json');
    const hex = JSON.parse(fs.readFileSync(file, 'utf-8')).typed.product_input_hex;
    const input = product_inputs_pb_1.ProductInput.deserializeBinary(Uint8Array.from(Buffer.from(hex, 'hex')));
    expect(input.getMbs().hasCleanPrice() || input.getMbs().hasModelYield()).toBe(false);
    return input;
}
function fieldsOf(run) {
    try {
        run();
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError)
            return e.violations.map(v => v.getField());
        throw e;
    }
    throw new Error('expected a ModelValidationError');
}
test('a WEIGHTED_AVERAGE_LIFE-only check passes without a price', () => {
    expect(() => (0, product_inputs_1.checkProductInput)(mbsWithoutPrice(), [measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE])).not.toThrow();
});
test('no measures still needs a price', () => {
    expect(fieldsOf(() => (0, product_inputs_1.checkProductInput)(mbsWithoutPrice()))).toEqual(['mbs.model_yield']);
});
test.each([
    [[measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE, measure_pb_1.MeasureProto.MARKET_VALUE]],
    [[measure_pb_1.MeasureProto.DV01]],
    [[]],
])('measures %j still need a price', (measures) => {
    expect(fieldsOf(() => (0, product_inputs_1.checkProductInput)(mbsWithoutPrice(), measures))).toEqual(['mbs.model_yield']);
});
test('a typed request for WEIGHTED_AVERAGE_LIFE only needs no price', () => {
    const request = ValuationRequests_1.ValuationRequests.typed(new local_timestamp_pb_1.LocalTimestampProto(), mbsWithoutPrice(), new position_pb_1.PositionProto(), [measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE]);
    expect(request.getMeasuresList()).toEqual([measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE]);
});
test('a typed request for a price measure still needs a price', () => {
    expect(fieldsOf(() => ValuationRequests_1.ValuationRequests.typed(new local_timestamp_pb_1.LocalTimestampProto(), mbsWithoutPrice(), new position_pb_1.PositionProto(), [measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE, measure_pb_1.MeasureProto.MARKET_VALUE]))).toEqual(['mbs.model_yield']);
});
//# sourceMappingURL=lm586_switch_on.test.js.map