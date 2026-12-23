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
 * LM-676 metric 2: dividend_rules returns the exact field-level violations of
 * every case in ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json,
 * with BigInt maths. Parity with Java DividendRulesTest, Python
 * test_dividend_rules.py and Rust dividend_rules_test.rs.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const dividend_pb_1 = require("../../../fintekkers/models/security/corporate_action/dividend_pb");
const decimal_value_pb_1 = require("../../../fintekkers/models/util/decimal_value_pb");
const uuid_pb_1 = require("../../../fintekkers/models/util/uuid_pb");
const errors_1 = require("../errors");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const dividend_rules_1 = require("./dividend_rules");
const CASES = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../../ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json'), 'utf-8')).cases;
const ID = '00000000-0000-4000-8000-000000000676';
function build(c) {
    const proto = new dividend_pb_1.DividendProto().setUuid(new uuid_1.UUID(uuid_1.UUID.fromString(ID)).toUUIDProto());
    if (c.amount !== null)
        proto.setAmount((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(c.amount)));
    proto.setTaxSplitsList(c.splits.map((s) => {
        const split = new dividend_pb_1.DividendTaxSplitProto().setTaxType(dividend_pb_1.DividendTaxTypeProto.ORDINARY);
        return s === null ? split : split.setAmountPerShare((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(s)));
    }));
    return proto;
}
const fields = (violations) => violations.map((v) => v.getField());
test('every golden case gives its exact violations', () => {
    let ran = 0;
    for (const c of CASES) {
        const violations = (0, dividend_rules_1.validate)(build(c));
        expect([c.name, fields(violations)]).toEqual([c.name, c.violations]);
        for (const v of violations) {
            expect([c.name, uuid_1.UUID.fromU8Array(v.getObjectId().getRawUuid_asU8()).toString()]).toEqual([c.name, ID]);
        }
        ran++;
    }
    expect(ran).toBe(CASES.length);
    expect(ran).toBeGreaterThanOrEqual(10);
});
test('null, undefined and empty are valid', () => {
    expect((0, dividend_rules_1.validate)(null)).toEqual([]);
    expect((0, dividend_rules_1.validate)(undefined)).toEqual([]);
    expect((0, dividend_rules_1.validate)(new dividend_pb_1.DividendProto())).toEqual([]);
    expect(() => (0, dividend_rules_1.requireValid)(null)).not.toThrow();
});
test('requireValid throws the typed input error with every violation', () => {
    const proto = new dividend_pb_1.DividendProto().setTaxSplitsList([
        new dividend_pb_1.DividendTaxSplitProto().setAmountPerShare((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('0.30'))),
        new dividend_pb_1.DividendTaxSplitProto(),
    ]);
    let error;
    try {
        (0, dividend_rules_1.requireValid)(proto);
    }
    catch (e) {
        error = e;
    }
    expect(error).toBeInstanceOf(errors_1.ModelValidationError);
    expect(fields(error.violations)).toEqual([dividend_rules_1.AMOUNT, (0, dividend_rules_1.amountPerShare)(1)]);
});
test('an unreadable decimal is a violation, never a throw', () => {
    const overScale = () => new decimal_value_pb_1.DecimalValueProto().setUnscaledValue(new Uint8Array([1])).setScale(5000);
    const proto = new dividend_pb_1.DividendProto().setAmount(overScale())
        .setTaxSplitsList([new dividend_pb_1.DividendTaxSplitProto().setAmountPerShare(overScale())])
        .setUuid(new uuid_pb_1.UUIDProto());
    const violations = (0, dividend_rules_1.validate)(proto);
    expect(fields(violations)).toEqual([dividend_rules_1.AMOUNT, (0, dividend_rules_1.amountPerShare)(0)]);
    expect(violations[0].hasObjectId()).toBe(false);
});
//# sourceMappingURL=dividend_rules.test.js.map