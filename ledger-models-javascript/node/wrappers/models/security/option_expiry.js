"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.classify = exports.OptionExpiryState = exports.LotDirection = exports.RAW_CLOSE = void 0;
const decimal_js_1 = require("decimal.js");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const errors_1 = require("../errors");
const date_1 = require("../utils/date");
const decimal_1 = require("../utils/decimal");
const option_rules_1 = require("./option_rules");
/**
 * Option expiry rule (LM-687, docs/adr/option_contract.md "Expiry states"):
 * JS counterpart of Java's OptionExpiry, the same in all four languages
 * (test-fixtures/golden/lm-687.json). What happened to an option lot on its
 * expiry_date, checked in this order:
 *
 * 1. `eventRecorded`: an expiry, exercise or assignment is already booked, so
 *    EVENT_RECORDED whatever the close.
 * 2. No close: CLOSE_MISSING. Never a result computed from 0 or from an
 *    earlier close.
 * 3. A CALL with close > strike, or a PUT with close < strike: IN_THE_MONEY.
 * 4. Anything else, including close = strike (at the money): OUT_OF_THE_MONEY.
 *
 * Close and strike are compared as exact decimals (BigInt maths on the
 * unscaled values, so 100 equals 100.00); a JS `number` close is refused.
 * Every result carries the option's expiry_date as a calendar `LocalDate`,
 * never a `Date`, so no time zone can shift it.
 *
 * Pure: it reads no store, calls no service and reads no clock. LM-684 reuses
 * it for short lots.
 */
/** Field path named when the close is not a decimal.js `Decimal`. */
exports.RAW_CLOSE = 'raw_close';
/** The direction of the lot being expired. */
var LotDirection;
(function (LotDirection) {
    LotDirection["LONG"] = "LONG";
    LotDirection["SHORT"] = "SHORT";
})(LotDirection || (exports.LotDirection = LotDirection = {}));
/** What happened to the lot at expiry. */
var OptionExpiryState;
(function (OptionExpiryState) {
    OptionExpiryState["EVENT_RECORDED"] = "EVENT_RECORDED";
    OptionExpiryState["OUT_OF_THE_MONEY"] = "OUT_OF_THE_MONEY";
    OptionExpiryState["IN_THE_MONEY"] = "IN_THE_MONEY";
    OptionExpiryState["CLOSE_MISSING"] = "CLOSE_MISSING";
})(OptionExpiryState || (exports.OptionExpiryState = OptionExpiryState = {}));
/**
 * Classifies an option lot at expiry.
 *
 * `direction` does not change the state today; it is required so LM-684 calls
 * this same rule for short lots. `rawClose` is the underlier's raw traded
 * close on expiry_date (never an adjusted close), or null / undefined when
 * there is none. `eventRecorded` is true when an expiry, exercise or
 * assignment is recorded for the lot; the caller decides it from stored
 * transactions.
 *
 * Throws ModelValidationError naming the field when option_type, strike or
 * expiry_date is missing or invalid, or when rawClose is not a `Decimal`.
 */
function classify(details, direction, rawClose, eventRecorded) {
    void direction;
    const close = closeOf(rawClose);
    const optionType = details.getOptionType();
    if (optionType !== security_pb_1.OptionDetailsProto.OptionType.CALL && optionType !== security_pb_1.OptionDetailsProto.OptionType.PUT) {
        throw invalid(option_rules_1.OPTION_TYPE, 'option_type must be CALL or PUT');
    }
    const strike = strikeOf(details);
    const expiryDate = expiryDateOf(details);
    if (eventRecorded)
        return { state: OptionExpiryState.EVENT_RECORDED, expiryDate };
    if (close === undefined)
        return { state: OptionExpiryState.CLOSE_MISSING, expiryDate };
    const cmp = (0, decimal_1.compareDecimals)(close, strike);
    const inTheMoney = optionType === security_pb_1.OptionDetailsProto.OptionType.CALL ? cmp > 0 : cmp < 0;
    return { state: inTheMoney ? OptionExpiryState.IN_THE_MONEY : OptionExpiryState.OUT_OF_THE_MONEY, expiryDate };
}
exports.classify = classify;
function closeOf(rawClose) {
    if (rawClose === null || rawClose === undefined)
        return undefined;
    if (!decimal_js_1.Decimal.isDecimal(rawClose)) {
        throw invalid(exports.RAW_CLOSE, `raw_close must be a decimal.js Decimal, never a ${typeof rawClose}`);
    }
    return (0, decimal_1.withField)(exports.RAW_CLOSE, () => (0, decimal_1.fromDecimalJs)(rawClose));
}
function strikeOf(details) {
    const raw = details.getStrike();
    if (!raw || (0, decimal_1.isUnsetDecimal)(raw))
        throw invalid(option_rules_1.STRIKE, 'strike is required');
    try {
        return (0, decimal_1.decodeDecimal)(raw);
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError)
            throw invalid(option_rules_1.STRIKE, 'strike is not a valid decimal');
        throw e;
    }
}
/** The expiry date; a year outside 1-9999 or a day that does not exist is invalid, as in Java. */
function expiryDateOf(details) {
    const p = details.getExpiryDate();
    if (!p)
        throw invalid(option_rules_1.EXPIRY_DATE, 'expiry_date is required');
    const year = p.getYear();
    const month = p.getMonth();
    const day = p.getDay();
    // setUTCFullYear rolls an invalid month or day over; a roll means invalid.
    const d = new Date(0);
    d.setUTCFullYear(year, month - 1, day);
    if (year < 1 || year > 9999 || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
        throw invalid(option_rules_1.EXPIRY_DATE, 'expiry_date is not a valid date');
    }
    return new date_1.LocalDate(new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day));
}
function invalid(field, message) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, undefined, message)]);
}
//# sourceMappingURL=option_expiry.js.map