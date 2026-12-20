"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.principalPaydownAmount = exports.NEW_FACTOR = exports.OLD_FACTOR = exports.CURRENT_FACE = void 0;
const decimal_js_1 = __importDefault(require("decimal.js"));
const errors_1 = require("../errors");
/** Decimal places of the result. Same in Java, Python and Rust; see docs/adr/principal_paydown_pattern.md. */
const SCALE = 12;
// Local constructor: wide enough that the product stays exact before the one
// 12-place rounding. The global Decimal settings are never touched.
const LocalDecimal = decimal_js_1.default.clone({ precision: 60, rounding: decimal_js_1.default.ROUND_HALF_EVEN });
exports.CURRENT_FACE = 'current_face';
exports.OLD_FACTOR = 'old_factor';
exports.NEW_FACTOR = 'new_factor';
/**
 * Face returned when a security's factor drops from oldFactor to newFactor.
 *
 * amount = currentFace × (oldFactor − newFactor) / oldFactor, i.e.
 * currentFace × (1 − newFactor / oldFactor). The product is exact; the one
 * division is rounded to 12 decimal places half-even. The one place this
 * formula lives; services call it.
 *
 * Throws ModelValidationError naming current_face, old_factor or new_factor
 * when an input is null or undefined, oldFactor <= 0, newFactor < 0 or
 * newFactor > oldFactor. Nothing is defaulted.
 */
function principalPaydownAmount(currentFace, oldFactor, newFactor) {
    if (currentFace == null)
        throw unset(exports.CURRENT_FACE);
    if (oldFactor == null)
        throw unset(exports.OLD_FACTOR);
    if (newFactor == null)
        throw unset(exports.NEW_FACTOR);
    if (!oldFactor.greaterThan(0)) {
        throw invalid(exports.OLD_FACTOR, `old_factor must be greater than 0, got ${oldFactor.toFixed()}`);
    }
    if (newFactor.lessThan(0)) {
        throw invalid(exports.NEW_FACTOR, `new_factor must not be negative, got ${newFactor.toFixed()}`);
    }
    if (newFactor.greaterThan(oldFactor)) {
        throw invalid(exports.NEW_FACTOR, `new_factor ${newFactor.toFixed()} is greater than old_factor ${oldFactor.toFixed()}`);
    }
    const returned = new LocalDecimal(currentFace).times(new LocalDecimal(oldFactor).minus(newFactor));
    return returned.dividedBy(oldFactor).toDecimalPlaces(SCALE, decimal_js_1.default.ROUND_HALF_EVEN);
}
exports.principalPaydownAmount = principalPaydownAmount;
function unset(field) {
    return invalid(field, `${field} is required but unset`);
}
function invalid(field, message) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, undefined, message)]);
}
//# sourceMappingURL=principal_paydown.js.map