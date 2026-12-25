"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireValid = exports.validate = exports.callScheduleField = exports.CALL_SCHEDULE = exports.CALL_DATE = exports.CALLABLE = exports.COUPON_RATE = void 0;
const call_schedule_pb_1 = require("../../../fintekkers/models/security/bond/call_schedule_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const errors_1 = require("../errors");
const uuid_1 = require("../utils/uuid");
const decimal_1 = require("../utils/decimal");
const option_rules_1 = require("./option_rules");
/**
 * Security input rules: JS counterpart of Java's SecurityRules
 * (docs/adr/typed-input-errors.md). Pure: proto in, violations out.
 *
 * Holds the TBILL coupon rule (LM-258, docs/adr/tbill_coupon_validation.md)
 * and the call-term rules (LM-552, docs/adr/call_schedule_validation.md);
 * LM-255c adds the bond rules Java already has. The Security wrapper does not
 * call these rules, so stored rows that break them still load; writers call
 * `validate` / `requireValid` before saving.
 */
exports.COUPON_RATE = 'bond_details.coupon_rate';
exports.CALLABLE = 'bond_details.callable';
exports.CALL_DATE = 'bond_details.call_date';
exports.CALL_SCHEDULE = 'bond_details.call_schedule';
/** The path of one call schedule entry's field, e.g. `bond_details.call_schedule[1].start_date`. */
function callScheduleField(index, leaf) {
    return `${exports.CALL_SCHEDULE}[${index}].${leaf}`;
}
exports.callScheduleField = callScheduleField;
/**
 * Returns every field-level violation on this security, or an empty array
 * when it is valid. A link security returns an empty array: hydrate it first.
 */
function validate(proto) {
    if (proto.getIsLink())
        return [];
    const out = [];
    const id = objectIdOf(proto);
    const coupon = tbillCouponViolation(proto, id);
    if (coupon)
        out.push(coupon);
    out.push(...callTermViolations(proto, id));
    // LM-685: options only (docs/adr/option_contract.md).
    out.push(...(0, option_rules_1.optionViolations)(proto, id));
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
/**
 * A TBILL pays no coupon, so coupon_rate must be unset or 0. Uses the
 * explicit product_type only. Units are not checked. A value that does not
 * parse is skipped.
 */
function tbillCouponViolation(proto, id) {
    var _a;
    if (proto.getProductType() !== product_type_pb_1.ProductTypeProto.TBILL)
        return undefined;
    const raw = (_a = proto.getBondDetails()) === null || _a === void 0 ? void 0 : _a.getCouponRate();
    if (!raw || (0, decimal_1.isUnsetDecimal)(raw))
        return undefined;
    let coupon;
    try {
        coupon = (0, decimal_1.decodeDecimal)(raw);
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError)
            return undefined;
        throw e;
    }
    if (coupon.unscaled === BigInt(0))
        return undefined;
    return (0, errors_1.violation)(exports.COUPON_RATE, id, `coupon_rate must be null or 0 for a TBILL: coupon_rate=${(0, decimal_1.toCanonicalString)(coupon)}`);
}
/**
 * LM-552 call-term rules, the same in all four languages. Unset or invalid
 * dates are skipped. A callable bond with no schedule, or with only
 * call_date, is valid.
 */
function callTermViolations(proto, id) {
    const out = [];
    const bond = proto.getBondDetails();
    if (!bond)
        return out;
    const schedule = bond.getCallScheduleList();
    // R1: a schedule needs callable.
    if (schedule.length > 0 && !bond.getCallable()) {
        out.push((0, errors_1.violation)(exports.CALLABLE, id, 'callable must be true when call_schedule is set'));
    }
    const maturity = dateOf(bond.getMaturityDate());
    let previous;
    let firstParCall;
    schedule.forEach((entry, i) => {
        const start = dateOf(entry.getStartDate());
        const startField = callScheduleField(i, 'start_date');
        // R2: entries sorted, strictly ascending start_date.
        if (start !== undefined && previous !== undefined && start <= previous) {
            out.push((0, errors_1.violation)(startField, id, `start_date must be after the previous entry's: start_date=${start}, previous=${previous}`));
        }
        // R3: every entry falls before maturity_date.
        if (start !== undefined && maturity !== undefined && start >= maturity) {
            out.push((0, errors_1.violation)(startField, id, `start_date must be before maturity_date: start_date=${start}, maturity=${maturity}`));
        }
        // R4: a MAKE_WHOLE entry has a spread (zero counts as set).
        const spread = entry.getMakeWholeSpreadBps();
        if (entry.getType() === call_schedule_pb_1.CallTypeProto.MAKE_WHOLE && (!spread || (0, decimal_1.isUnsetDecimal)(spread))) {
            out.push((0, errors_1.violation)(callScheduleField(i, 'make_whole_spread_bps'), id, 'make_whole_spread_bps is required for a MAKE_WHOLE entry'));
        }
        if (entry.getType() === call_schedule_pb_1.CallTypeProto.PAR_CALL && start !== undefined
            && (firstParCall === undefined || start < firstParCall)) {
            firstParCall = start;
        }
        previous = start;
    });
    // R5: call_date equals the earliest PAR_CALL start_date, when both are set.
    const callDate = dateOf(bond.getCallDate());
    if (callDate !== undefined && firstParCall !== undefined && callDate !== firstParCall) {
        out.push((0, errors_1.violation)(exports.CALL_DATE, id, `call_date must equal the first PAR_CALL start_date: call_date=${callDate}, first PAR_CALL=${firstParCall}`));
    }
    return out;
}
/**
 * The date as `YYYY-MM-DD` (so string order is date order), or undefined
 * when it is unset or invalid: month 13, or a year outside 1-9999 (Python's
 * date range, so all four languages agree).
 */
function dateOf(p) {
    if (!p)
        return undefined;
    const year = p.getYear();
    const month = p.getMonth();
    const day = p.getDay();
    if (year < 1 || year > 9999)
        return undefined;
    // setUTCFullYear rolls an invalid month or day over; a roll means invalid.
    const d = new Date(0);
    d.setUTCFullYear(year, month - 1, day);
    if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day)
        return undefined;
    const pad = (n, width) => String(n).padStart(width, '0');
    return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}
/** The security's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(proto) {
    var _a;
    const raw = (_a = proto.getUuid()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
    return raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw) : undefined;
}
//# sourceMappingURL=security_rules.js.map