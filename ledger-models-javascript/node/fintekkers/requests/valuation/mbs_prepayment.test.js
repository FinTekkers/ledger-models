"use strict";
/**
 * LM-597 — the PSA speed override and the model yield are LM-590's MbsInput
 * prepayment = 11 (convention PSA, source USER) and model_yield = 15; LM-597
 * adds ValuationResponseProto psa_speed_used = 90 (DecimalValueProto). WAL is
 * LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
 * measure. Nothing defaults a speed, a yield or psa_speed_used.
 * Parity with Python test_lm597_mbs_prepayment.py, Java
 * MbsPrepaymentInputsRoundtripTest and Rust mbs_prepayment_roundtrip_test.rs.
 *
 * google-protobuf has no runtime descriptors, so field numbers and types are
 * read from the wire: a message with one field set encodes as that field's
 * tag, and its payload decodes as the field's message type.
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
const jspb = __importStar(require("google-protobuf"));
const product_inputs_pb_1 = require("./product_inputs_pb");
const valuation_response_pb_1 = require("./valuation_response_pb");
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const decimal_value_pb_1 = require("../../../fintekkers/models/util/decimal_value_pb");
const decimal_1 = require("../../../wrappers/models/utils/decimal");
const DELIMITED = 2;
function decimal(value) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value));
}
function text(d) {
    expect(d).toBeDefined();
    return (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(d));
}
function mbsSecurity() {
    return new security_pb_1.SecurityProto()
        .setProductType(product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)
        .setMbsExtension(new security_pb_1.MbsExtensionProto().setPoolNumber('FN AS1234').setCurrentFactor(decimal('0.8125')));
}
function psa150() {
    return new product_inputs_pb_1.PrepaymentAssumptionProto()
        .setConvention(product_inputs_pb_1.PrepaymentConventionProto.PSA)
        .setSpeed(decimal('150'))
        .setSource(product_inputs_pb_1.PrepaymentSourceProto.USER);
}
/** The number and payload of the one field in bytes; asserts it is length-delimited. */
function onlyField(bytes) {
    const reader = new jspb.BinaryReader(bytes);
    expect(reader.nextField()).toBe(true);
    const number = reader.getFieldNumber();
    expect(reader.getWireType()).toBe(DELIMITED);
    const payload = reader.readBytes();
    expect(reader.nextField()).toBe(false);
    return [number, payload];
}
/** The number of the one field in bytes; asserts its payload is a DecimalValueProto holding value. */
function onlyDecimalField(bytes, value) {
    const [number, payload] = onlyField(bytes);
    expect(text(decimal_value_pb_1.DecimalValueProto.deserializeBinary(payload))).toBe(value);
    return number;
}
/** The number of the one field in bytes; asserts its payload is a PrepaymentAssumptionProto equal to psa150(). */
function onlyPrepaymentField(bytes) {
    const [number, payload] = onlyField(bytes);
    expect(product_inputs_pb_1.PrepaymentAssumptionProto.deserializeBinary(payload).toObject()).toEqual(psa150().toObject());
    return number;
}
// ---------- metric 1: both inputs round-trip, numbered in 10-19 ----------
test('MbsInput prepayment (PSA override) and model_yield round-trip and are numbered 10-19', () => {
    const original = new product_inputs_pb_1.ProductInput().setMbs(new product_inputs_pb_1.MbsInput()
        .setSecurity(mbsSecurity())
        .setPrepayment(psa150())
        .setModelYield(decimal('5.1')));
    const parsed = product_inputs_pb_1.ProductInput.deserializeBinary(original.serializeBinary());
    const prepayment = parsed.getMbs().getPrepayment();
    expect(prepayment.getConvention()).toBe(product_inputs_pb_1.PrepaymentConventionProto.PSA);
    expect(prepayment.getSource()).toBe(product_inputs_pb_1.PrepaymentSourceProto.USER);
    expect(text(prepayment.getSpeed())).toBe('150');
    expect(text(parsed.getMbs().getModelYield())).toBe('5.1');
    expect(parsed.toObject()).toEqual(original.toObject());
    const speed = onlyPrepaymentField(new product_inputs_pb_1.MbsInput().setPrepayment(psa150()).serializeBinary());
    const yld = onlyDecimalField(new product_inputs_pb_1.MbsInput().setModelYield(decimal('5.1')).serializeBinary(), '5.1');
    expect(speed).toBeGreaterThanOrEqual(10);
    expect(speed).toBeLessThanOrEqual(19);
    expect(yld).toBeGreaterThanOrEqual(10);
    expect(yld).toBeLessThanOrEqual(19);
});
// ---------- R3: exact numbers and types; existing numbers unchanged ----------
test('prepayment is 11, model_yield is 15 and psa_speed_used is a DecimalValueProto at 90', () => {
    expect(onlyPrepaymentField(new product_inputs_pb_1.MbsInput().setPrepayment(psa150()).serializeBinary())).toBe(11);
    expect(onlyDecimalField(new product_inputs_pb_1.MbsInput().setModelYield(decimal('5.1')).serializeBinary(), '5.1')).toBe(15);
    expect(onlyDecimalField(new valuation_response_pb_1.ValuationResponseProto().setPsaSpeedUsed(decimal('150')).serializeBinary(), '150'))
        .toBe(90);
});
test('MbsInput security = 1, clean_price = 2 and cost_basis = 20 are unchanged', () => {
    expect(onlyDecimalField(new product_inputs_pb_1.MbsInput().setCleanPrice(decimal('101.5')).serializeBinary(), '101.5')).toBe(2);
    const fields = (m) => {
        const reader = new jspb.BinaryReader(m.serializeBinary());
        const out = [];
        while (reader.nextField()) {
            out.push(reader.getFieldNumber());
            reader.skipField();
        }
        return out;
    };
    expect(fields(new product_inputs_pb_1.MbsInput().setSecurity(new security_pb_1.SecurityProto()))).toEqual([1]);
    expect(fields(new product_inputs_pb_1.MbsInput().setCostBasis(new product_inputs_pb_1.CostBasisInput()))).toEqual([20]);
    expect(Object.keys(new product_inputs_pb_1.MbsInput().toObject()).sort())
        .toEqual(['cleanPrice', 'costBasis', 'historyList', 'modelYield', 'passThroughRate', 'paymentDelayDays',
        'prepayment', 'program', 'security']);
});
// ---------- metric 2: psa_speed_used round-trips unchanged ----------
test('ValuationResponseProto psa_speed_used round-trips unchanged', () => {
    const original = new valuation_response_pb_1.ValuationResponseProto().setPsaSpeedUsed(decimal('150'));
    const parsed = valuation_response_pb_1.ValuationResponseProto.deserializeBinary(original.serializeBinary());
    expect(parsed.hasPsaSpeedUsed()).toBe(true);
    expect(text(parsed.getPsaSpeedUsed())).toBe('150');
    expect(parsed.toObject()).toEqual(original.toObject());
});
// ---------- R4: unset stays unset (no default speed, yield or speed used) ----------
test('an unset prepayment and model_yield stay unset', () => {
    const original = new product_inputs_pb_1.ProductInput().setMbs(new product_inputs_pb_1.MbsInput()
        .setSecurity(mbsSecurity())
        .setCleanPrice(decimal('101.5')));
    const parsed = product_inputs_pb_1.ProductInput.deserializeBinary(original.serializeBinary());
    expect(text(parsed.getMbs().getCleanPrice())).toBe('101.5');
    expect(parsed.getMbs().hasPrepayment()).toBe(false);
    expect(parsed.getMbs().hasModelYield()).toBe(false);
});
test('a fresh ValuationResponseProto has no psa_speed_used', () => {
    const parsed = valuation_response_pb_1.ValuationResponseProto.deserializeBinary(new valuation_response_pb_1.ValuationResponseProto().serializeBinary());
    expect(parsed.hasPsaSpeedUsed()).toBe(false);
});
// ---------- metric 3 + R5: WAL is LM-595's WEIGHTED_AVERAGE_LIFE ----------
test('MeasureProto has exactly one average-life measure, WEIGHTED_AVERAGE_LIFE', () => {
    const names = Object.keys(measure_pb_1.MeasureProto).filter((n) => n.includes('AVERAGE_LIFE') || n.includes('WAL'));
    expect(names).toEqual(['WEIGHTED_AVERAGE_LIFE']);
});
//# sourceMappingURL=mbs_prepayment.test.js.map