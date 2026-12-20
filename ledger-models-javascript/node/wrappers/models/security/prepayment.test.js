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
 * LM-590: cprToPsa and derivedPsa, driven by the shared golden fixture
 * test-fixtures/prepayment/cpr-to-psa.json. Parity with Java PrepaymentTest,
 * Python test_prepayment.py and Rust prepayment_test.rs: every language runs
 * every case. Expected values are the fixture's.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const prepayment_1 = require("./prepayment");
const errors_1 = require("../errors");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const product_inputs_pb_1 = require("../../../fintekkers/requests/valuation/product_inputs_pb");
const decimal_1 = require("../utils/decimal");
const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/prepayment/cpr-to-psa.json');
const cases = JSON.parse(fs.readFileSync(FIXTURE, 'utf-8')).cases;
const dec = (s) => (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(s));
function history(c) {
    return c.history.map((m) => {
        const [y, mo, d] = m.month.split('-').map(Number);
        const out = new product_inputs_pb_1.PoolMonthProto()
            .setMonth(new local_date_pb_1.LocalDateProto().setYear(y).setMonth(mo).setDay(d))
            .setFactor(dec(m.factor))
            .setWala(m.wala);
        if (m.cpr !== undefined)
            out.setCpr(dec(m.cpr));
        return out;
    });
}
/** Compared as decimals, not strings: 100 equals 100.000000. */
function sameValue(a, b) {
    const scale = Math.max(a.scale, b.scale);
    const ten = BigInt(10);
    return a.unscaled * ten ** BigInt(scale - a.scale) === b.unscaled * ten ** BigInt(scale - b.scale);
}
test('every golden case runs, in one loop: none can be skipped', () => {
    let ran = 0;
    for (const c of cases) {
        expect([c.name, (c.psa === undefined) !== (c.error === undefined)]).toEqual([c.name, true]);
        if (c.psa !== undefined) {
            const got = (0, decimal_1.decodeDecimal)((0, prepayment_1.cprToPsa)(history(c)));
            expect([c.name, sameValue(got, (0, decimal_1.parseDecimalString)(c.psa))]).toEqual([c.name, true]);
        }
        else {
            let thrown;
            try {
                (0, prepayment_1.cprToPsa)(history(c));
            }
            catch (e) {
                thrown = e;
            }
            expect(thrown).toBeInstanceOf(errors_1.ModelValidationError);
            expect([c.name, thrown.violations.map((v) => v.getField())]).toEqual([c.name, [c.error]]);
        }
        ran += 1;
    }
    expect(ran).toBe(cases.length);
    expect(ran).toBeGreaterThanOrEqual(10);
});
test('the result drops trailing zeros', () => {
    const out = (0, prepayment_1.cprToPsa)(history(cases[0]));
    expect(out.serializeBinary()).toEqual(dec('100').serializeBinary());
    expect(out.getScale()).toBe(0);
});
test('derivedPsa is {PSA, speed, DERIVED}', () => {
    const out = (0, prepayment_1.derivedPsa)(history(cases[0]));
    expect(out.getConvention()).toBe(product_inputs_pb_1.PrepaymentConventionProto.PSA);
    expect(out.getSource()).toBe(product_inputs_pb_1.PrepaymentSourceProto.DERIVED);
    expect(out.getSpeed().serializeBinary()).toEqual(dec('100').serializeBinary());
});
test('derivedPsa throws as cprToPsa does', () => {
    const c = cases.find((x) => x.error !== undefined);
    expect(() => (0, prepayment_1.derivedPsa)(history(c))).toThrow(errors_1.ModelValidationError);
    try {
        (0, prepayment_1.derivedPsa)(history(c));
    }
    catch (e) {
        expect(e.field).toBe(prepayment_1.FIELD);
    }
});
//# sourceMappingURL=prepayment.test.js.map