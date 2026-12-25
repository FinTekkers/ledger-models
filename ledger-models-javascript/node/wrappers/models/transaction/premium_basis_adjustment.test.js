"use strict";
// LM-690: the Pub 550 premium rule, shared per contract with the remainder on
// the last. The same cases as Java PremiumBasisAdjustmentTest.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const decimal_js_1 = __importDefault(require("decimal.js"));
const errors_1 = require("../errors");
const premium_basis_adjustment_1 = require("./premium_basis_adjustment");
describe('LM-690 metric 5: the premium shared per contract', () => {
    test('425.00 over 3 contracts is 141.66, 141.66, 141.68', () => {
        const shares = (0, premium_basis_adjustment_1.allocatePremium)(new decimal_js_1.default('425.00'), 3);
        expect(shares.map(s => s.toFixed(2))).toEqual(['141.66', '141.66', '141.68']);
    });
    test('closing 2 then 1 gives 283.32 then 141.68, summing to 425.00', () => {
        const first = (0, premium_basis_adjustment_1.premiumBasisAdjustment)(true, new decimal_js_1.default('425.00'), 3, 0, 2);
        const last = (0, premium_basis_adjustment_1.premiumBasisAdjustment)(true, new decimal_js_1.default('425.00'), 3, 2, 1);
        expect(first.eq('283.32')).toBe(true);
        expect(last.eq('141.68')).toBe(true);
        expect(first.plus(last).eq('425.00')).toBe(true);
    });
    test('2 of 3 calls written at 1.42 give +284; a put the same with its sign', () => {
        expect((0, premium_basis_adjustment_1.premiumBasisAdjustment)(true, new decimal_js_1.default('426.00'), 3, 0, 2).eq(284)).toBe(true);
        expect((0, premium_basis_adjustment_1.premiumBasisAdjustment)(false, new decimal_js_1.default('426.00'), 3, 0, 2).eq(-284)).toBe(true);
    });
    test.each([
        [null, 3, 0, 1, premium_basis_adjustment_1.PREMIUM],
        ['-1', 3, 0, 1, premium_basis_adjustment_1.PREMIUM],
        ['426', 0, 0, 1, premium_basis_adjustment_1.CONTRACTS],
        ['426', 3, -1, 1, premium_basis_adjustment_1.CLOSED_BEFORE],
        ['426', 3, 0, 0, premium_basis_adjustment_1.CLOSING],
        ['426', 3, 2, 2, premium_basis_adjustment_1.CLOSING],
    ])('premium %s, lot %s, closed before %s, closing %s raises on %s', (premium, lot, before, closing, field) => {
        let raised;
        try {
            (0, premium_basis_adjustment_1.premiumBasisAdjustment)(true, premium == null ? null : new decimal_js_1.default(premium), lot, before, closing);
        }
        catch (e) {
            raised = e;
        }
        expect(raised).toBeInstanceOf(errors_1.ModelValidationError);
        expect(raised.field).toBe(field);
    });
});
//# sourceMappingURL=premium_basis_adjustment.test.js.map