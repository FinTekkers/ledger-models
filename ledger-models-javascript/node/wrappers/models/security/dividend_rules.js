"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireValid = exports.validate = exports.amountPerShare = exports.TAX_SPLITS = exports.AMOUNT = void 0;
const dividend_pb_1 = require("../../../fintekkers/models/security/corporate_action/dividend_pb");
const errors_1 = require("../errors");
const uuid_1 = require("../utils/uuid");
const decimal_1 = require("../utils/decimal");
/**
 * Dividend tax-split rules (LM-676): JS counterpart of Java's DividendRules
 * (docs/adr/dividend.md). Pure: proto in, violations out. The cases in
 * ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json pin the
 * same answers in Java, Python and Rust.
 *
 * Rules, checked in this order, only when `tax_splits` is not empty (empty
 * means unknown and is valid): `amount` is a set, readable decimal, else a
 * violation on `amount`; each split's `amount_per_share` is a set, readable
 * decimal, else a violation on `tax_splits[i].amount_per_share`; and, when
 * all of those hold, the splits sum exactly to `amount`, else one violation
 * on `tax_splits`. "Exactly" is numeric equality with BigInt maths, never a
 * JS `number`: scale is ignored, so 0.3 + 0.20 equals 0.50. Never throws on
 * bad or unset input; null or undefined is checked as an empty DividendProto.
 */
exports.AMOUNT = 'amount';
exports.TAX_SPLITS = 'tax_splits';
/** The field path of split `index`'s amount_per_share, e.g. `tax_splits[1].amount_per_share`. */
function amountPerShare(index) {
    return `${exports.TAX_SPLITS}[${index}].amount_per_share`;
}
exports.amountPerShare = amountPerShare;
/** Returns every field-level violation on this dividend, or an empty array when it is valid. */
function validate(proto) {
    const p = proto !== null && proto !== void 0 ? proto : new dividend_pb_1.DividendProto();
    const out = [];
    const splits = p.getTaxSplitsList();
    if (splits.length === 0)
        return out;
    const id = objectIdOf(p);
    const amount = read(p.getAmount());
    if (!amount) {
        out.push((0, errors_1.violation)(exports.AMOUNT, id, 'amount is required when tax_splits is set'));
    }
    const parts = [];
    splits.forEach((split, i) => {
        const part = read(split.getAmountPerShare());
        if (part)
            parts.push(part);
        else
            out.push((0, errors_1.violation)(amountPerShare(i), id, 'amount_per_share is required on every tax split'));
    });
    if (amount && parts.length === splits.length && (0, decimal_1.compareDecimals)((0, decimal_1.sumDecimals)(parts), amount) !== 0) {
        out.push((0, errors_1.violation)(exports.TAX_SPLITS, id, 'tax_splits must sum exactly to amount'));
    }
    return out;
}
exports.validate = validate;
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
function requireValid(proto) {
    const violations = validate(proto);
    if (violations.length > 0)
        throw new errors_1.ModelValidationError(violations);
}
exports.requireValid = requireValid;
/** The exact value, or undefined when the decimal is unset or unreadable, so validate never throws. */
function read(p) {
    if (!p || (0, decimal_1.isUnsetDecimal)(p))
        return undefined;
    try {
        return (0, decimal_1.decodeDecimal)(p);
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError)
            return undefined;
        throw e;
    }
}
/** The dividend's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(proto) {
    var _a;
    const raw = (_a = proto.getUuid()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw) : undefined;
}
//# sourceMappingURL=dividend_rules.js.map