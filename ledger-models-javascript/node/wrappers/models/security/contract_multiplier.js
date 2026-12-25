"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contractMultiplier = exports.OPTION_MULTIPLIER_INVALID = void 0;
const decimal_js_1 = require("decimal.js");
const errors_1 = require("../errors");
const uuid_1 = require("../utils/uuid");
const decimal_1 = require("../utils/decimal");
const option_rules_1 = require("./option_rules");
/**
 * The contract multiplier (LM-686, docs/adr/option_contract.md): JS
 * counterpart of Java's ContractMultiplier, the same in all four languages.
 *
 * `contractMultiplier` is the only code that reads
 * OptionDetailsProto.multiplier for maths; callers (the cash leg, realised P&L
 * and valuation) multiply by what it returns, and no other code multiplies by
 * the multiplier.
 *
 * - Not an option (`isOption` false): exactly `new Decimal(1)`.
 * - An option: option_details.multiplier, shares per contract, e.g. 100.
 * - An option whose multiplier is unset: ModelValidationError with one
 *   violation on option_details.multiplier, code OPTION_MULTIPLIER_MISSING.
 *   Zero, negative or undecodable: the same, with code
 *   OPTION_MULTIPLIER_INVALID. Never a guessed 100.
 */
exports.OPTION_MULTIPLIER_INVALID = 'OPTION_MULTIPLIER_INVALID';
/** The multiplier for `security`: 1 for a non-option, the option's multiplier for an option. */
function contractMultiplier(security) {
    var _a;
    if (!(0, option_rules_1.isOption)(security))
        return new decimal_js_1.Decimal(1);
    const id = objectIdOf(security);
    const raw = (_a = security.getOptionDetails()) === null || _a === void 0 ? void 0 : _a.getMultiplier();
    if (!raw || (0, decimal_1.isUnsetDecimal)(raw)) {
        throw invalid(id, 'multiplier is required for an option: shares per contract, e.g. 100', option_rules_1.OPTION_MULTIPLIER_MISSING);
    }
    let compact;
    try {
        compact = (0, decimal_1.decodeDecimal)(raw);
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError) {
            throw invalid(id, `multiplier is not a valid decimal: ${e.message}`, exports.OPTION_MULTIPLIER_INVALID);
        }
        throw e;
    }
    const multiplier = (0, decimal_1.toDecimalJs)(compact);
    if (multiplier.lte(0)) {
        throw invalid(id, `multiplier must be positive: multiplier=${multiplier.toFixed()}`, exports.OPTION_MULTIPLIER_INVALID);
    }
    return multiplier;
}
exports.contractMultiplier = contractMultiplier;
function invalid(id, message, code) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(option_rules_1.MULTIPLIER, id, message, code)]);
}
/** The security's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(security) {
    var _a;
    const raw = (_a = security.getUuid()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw) : undefined;
}
//# sourceMappingURL=contract_multiplier.js.map