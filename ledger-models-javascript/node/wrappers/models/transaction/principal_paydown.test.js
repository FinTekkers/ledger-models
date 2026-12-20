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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-589 metrics 3 and 4: principalPaydownAmount against the shared golden
 * cases. Parity with Java PrincipalPaydownTest, Python test_principal_paydown.py
 * and Rust principal_paydown_test.rs.
 *
 * Cases live in ledger-models-protos/fixtures/principal_paydown_golden_cases.json;
 * expected values come from that file only, never from the code under test.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const errors_1 = require("../errors");
const principal_paydown_1 = require("./principal_paydown");
const FIXTURE = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../../ledger-models-protos/fixtures/principal_paydown_golden_cases.json'), 'utf-8'));
const decimal = (c, key) => (c[key] == null ? null : new decimal_js_1.default(c[key]));
const amount = (c) => (0, principal_paydown_1.principalPaydownAmount)(decimal(c, 'current_face'), decimal(c, 'old_factor'), decimal(c, 'new_factor'));
const CASES = FIXTURE.cases;
const ERROR_CASES = FIXTURE.error_cases;
describe('principalPaydownAmount golden cases', () => {
    test.each(CASES)('$id', (c) => {
        const result = amount(c);
        expect(result.equals(c.amount)).toBe(true);
        expect(result.toFixed()).toBe(c.amount);
    });
});
describe('principalPaydownAmount bad input', () => {
    test.each(ERROR_CASES)('$id', (c) => {
        let error;
        try {
            amount(c);
        }
        catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(errors_1.ModelValidationError);
        const typed = error;
        expect(typed.field).toBe(c.field);
        expect(typed.violations).toHaveLength(1);
    });
});
//# sourceMappingURL=principal_paydown.test.js.map