"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOsiSymbol = exports.optionViolations = exports.isOption = exports.identifierField = exports.OPTION_OSI_MISMATCH = exports.OPTION_UNDERLIER_UNSUPPORTED = exports.OPTION_UNDERLIER_FX = exports.OPTION_UNDERLIER_INDEX = exports.OPTION_UNDERLIER_TYPE_MISSING = exports.OPTION_UNDERLIER_MISSING = exports.OPTION_ROOT_ADJUSTED = exports.OPTION_ROOT_INVALID = exports.OPTION_MULTIPLIER_NOT_100 = exports.OPTION_MULTIPLIER_MISSING = exports.OPTION_EXPIRY_MISSING = exports.OPTION_STRIKE_INVALID = exports.OPTION_TYPE_MISSING = exports.OPTION_PRODUCT_TYPE_MISMATCH = exports.OPTION_DETAILS_MISSING = exports.UNDERLIER_PRODUCT_TYPE = exports.UNDERLIER = exports.ROOT_SYMBOL = exports.MULTIPLIER = exports.EXPIRY_DATE = exports.STRIKE = exports.OPTION_TYPE = exports.OPTION_DETAILS = exports.PRODUCT_TYPE = void 0;
const identifier_type_pb_1 = require("../../../fintekkers/models/security/identifier/identifier_type_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const errors_1 = require("../errors");
const decimal_1 = require("../utils/decimal");
const product_hierarchy_1 = require("./product_hierarchy");
/**
 * Option contract rules (LM-685, docs/adr/option_contract.md): JS
 * counterpart of Java's OptionRules. Pure: proto in, violations out, no calls.
 *
 * `optionViolations` runs only for an option: option_details set, or
 * product_type a descendant of OPTION in hierarchy.json. Every other security
 * gets an empty array. Each violation carries a stable `code`, the same in all
 * four languages (test-fixtures/golden/lm-685.json). security_rules `validate`
 * calls it.
 *
 * `buildOsiSymbol` builds the OCC OSI symbol from the contract fields:
 * root_symbol padded to 6, expiry YYMMDD, C or P, strike x 1000 in 8 digits,
 * e.g. `AMZN  261016C00265000`. BigInt maths only, never a float.
 */
exports.PRODUCT_TYPE = 'product_type';
exports.OPTION_DETAILS = 'option_details';
exports.OPTION_TYPE = 'option_details.option_type';
exports.STRIKE = 'option_details.strike';
exports.EXPIRY_DATE = 'option_details.expiry_date';
exports.MULTIPLIER = 'option_details.multiplier';
exports.ROOT_SYMBOL = 'option_details.root_symbol';
exports.UNDERLIER = 'option_details.underlier';
exports.UNDERLIER_PRODUCT_TYPE = 'option_details.underlier_product_type';
exports.OPTION_DETAILS_MISSING = 'OPTION_DETAILS_MISSING';
exports.OPTION_PRODUCT_TYPE_MISMATCH = 'OPTION_PRODUCT_TYPE_MISMATCH';
exports.OPTION_TYPE_MISSING = 'OPTION_TYPE_MISSING';
exports.OPTION_STRIKE_INVALID = 'OPTION_STRIKE_INVALID';
exports.OPTION_EXPIRY_MISSING = 'OPTION_EXPIRY_MISSING';
exports.OPTION_MULTIPLIER_MISSING = 'OPTION_MULTIPLIER_MISSING';
exports.OPTION_MULTIPLIER_NOT_100 = 'OPTION_MULTIPLIER_NOT_100';
exports.OPTION_ROOT_INVALID = 'OPTION_ROOT_INVALID';
exports.OPTION_ROOT_ADJUSTED = 'OPTION_ROOT_ADJUSTED';
exports.OPTION_UNDERLIER_MISSING = 'OPTION_UNDERLIER_MISSING';
exports.OPTION_UNDERLIER_TYPE_MISSING = 'OPTION_UNDERLIER_TYPE_MISSING';
exports.OPTION_UNDERLIER_INDEX = 'OPTION_UNDERLIER_INDEX';
exports.OPTION_UNDERLIER_FX = 'OPTION_UNDERLIER_FX';
exports.OPTION_UNDERLIER_UNSUPPORTED = 'OPTION_UNDERLIER_UNSUPPORTED';
exports.OPTION_OSI_MISMATCH = 'OPTION_OSI_MISMATCH';
const SUPPORTED_UNDERLIERS = [product_type_pb_1.ProductTypeProto.COMMON_STOCK, product_type_pb_1.ProductTypeProto.ADR, product_type_pb_1.ProductTypeProto.ETF];
const FX_UNDERLIERS = [product_type_pb_1.ProductTypeProto.CURRENCY, product_type_pb_1.ProductTypeProto.FX_SPOT];
// OCC root: letters then optional digits; a digit marks an adjusted contract (AMZN1).
const ROOT = /^[A-Z]+[0-9]*$/;
const ROOT_MAX = 6;
// No bigint literals: tsconfig targets es2016. strike x 1000 fills 8 OSI digits.
const ZERO = BigInt(0);
const TEN = BigInt(10);
const STRIKE_MILLI_MAX = BigInt(99999999);
const ONE_HUNDRED = { unscaled: BigInt(100), scale: 0 };
/** The path of one identifier's value, e.g. `identifiers[0].identifier_value`. */
function identifierField(index) {
    return `identifiers[${index}].identifier_value`;
}
exports.identifierField = identifierField;
/** True when option_details is set or product_type is under OPTION. */
function isOption(proto) {
    return proto.hasOptionDetails() || (0, product_hierarchy_1.isDescendantOf)(nameOf(proto.getProductType()), 'OPTION');
}
exports.isOption = isOption;
/** Every option rule violation, in rule order; empty for a non-option. */
function optionViolations(proto, id) {
    var _a, _b;
    if (!isOption(proto))
        return [];
    const productType = nameOf(proto.getProductType());
    const option = proto.getOptionDetails();
    if (!option) {
        return [(0, errors_1.violation)(exports.OPTION_DETAILS, id, `option_details is required for product_type ${productType}`, exports.OPTION_DETAILS_MISSING)];
    }
    const out = [];
    if (proto.getProductType() !== product_type_pb_1.ProductTypeProto.PRODUCT_TYPE_UNKNOWN && !(0, product_hierarchy_1.isDescendantOf)(productType, 'OPTION')) {
        out.push((0, errors_1.violation)(exports.PRODUCT_TYPE, id, `product_type must be an option type such as EQUITY_VANILLA when option_details is set: product_type=${productType}`, exports.OPTION_PRODUCT_TYPE_MISMATCH));
    }
    let osiInputsValid = true;
    if (optionTypeLetter(option) === undefined) {
        osiInputsValid = false;
        out.push((0, errors_1.violation)(exports.OPTION_TYPE, id, 'option_type must be CALL or PUT', exports.OPTION_TYPE_MISSING));
    }
    if (strikeMilli(option) === undefined) {
        osiInputsValid = false;
        out.push((0, errors_1.violation)(exports.STRIKE, id, `strike must be a price per share above 0 and below 100000 with at most 3 decimal places: strike=${decimalText(option.getStrike())}`, exports.OPTION_STRIKE_INVALID));
    }
    if (expiry(option) === undefined) {
        osiInputsValid = false;
        out.push((0, errors_1.violation)(exports.EXPIRY_DATE, id, 'expiry_date is required and must be a valid date', exports.OPTION_EXPIRY_MISSING));
    }
    const rawMultiplier = option.getMultiplier();
    if (!rawMultiplier || (0, decimal_1.isUnsetDecimal)(rawMultiplier)) {
        out.push((0, errors_1.violation)(exports.MULTIPLIER, id, 'multiplier is required: shares per contract, 100 for a listed US equity option', exports.OPTION_MULTIPLIER_MISSING));
    }
    else {
        const multiplier = decimalOrUndefined(rawMultiplier);
        if (multiplier === undefined || (0, decimal_1.compareDecimals)(multiplier, ONE_HUNDRED) !== 0) {
            out.push((0, errors_1.violation)(exports.MULTIPLIER, id, `multiplier must be 100 shares per contract: multiplier=${decimalText(rawMultiplier)}`, exports.OPTION_MULTIPLIER_NOT_100));
        }
    }
    const root = option.getRootSymbol();
    if (!rootIsValid(root)) {
        osiInputsValid = false;
        out.push((0, errors_1.violation)(exports.ROOT_SYMBOL, id, `root_symbol must be 1 to 6 characters, A-Z then optional digits: root_symbol='${root}'`, exports.OPTION_ROOT_INVALID));
    }
    else if (/[0-9]$/.test(root)) {
        osiInputsValid = false;
        out.push((0, errors_1.violation)(exports.ROOT_SYMBOL, id, `root_symbol ends in a digit, which marks an adjusted contract; adjusted options are not supported: root_symbol=${root}`, exports.OPTION_ROOT_ADJUSTED));
    }
    const underlierUuid = (_b = (_a = option.getUnderlier()) === null || _a === void 0 ? void 0 : _a.getUuid()) === null || _b === void 0 ? void 0 : _b.getRawUuid_asU8();
    if (!underlierUuid || underlierUuid.length !== 16) {
        out.push((0, errors_1.violation)(exports.UNDERLIER, id, 'underlier is required: a link with a 16-byte uuid', exports.OPTION_UNDERLIER_MISSING));
    }
    const underlierType = underlierTypeViolation(option, id);
    if (underlierType)
        out.push(underlierType);
    // The OSI check runs only when every OSI input passed its own rule.
    const symbol = osiInputsValid ? buildOsiSymbol(option) : undefined;
    if (symbol !== undefined) {
        proto.getIdentifiersList().forEach((identifier, i) => {
            if (identifier.getIdentifierType() === identifier_type_pb_1.IdentifierTypeProto.OSI && identifier.getIdentifierValue() !== symbol) {
                out.push((0, errors_1.violation)(identifierField(i), id, `OSI identifier must equal the symbol built from option_details: identifier='${identifier.getIdentifierValue()}', built='${symbol}'`, exports.OPTION_OSI_MISMATCH));
            }
        });
    }
    return out;
}
exports.optionViolations = optionViolations;
/**
 * The OSI symbol, e.g. `AMZN  261016C00265000`, or undefined when an input is
 * missing or invalid (option_type, strike, expiry_date, root_symbol). An
 * adjusted root (AMZN1) still builds. Never throws.
 */
function buildOsiSymbol(option) {
    const letter = optionTypeLetter(option);
    const milli = strikeMilli(option);
    const date = expiry(option);
    const root = option.getRootSymbol();
    if (letter === undefined || milli === undefined || date === undefined || !rootIsValid(root))
        return undefined;
    const pad = (n) => String(n).padStart(2, '0');
    return `${root.padEnd(ROOT_MAX, ' ')}${pad(date.year % 100)}${pad(date.month)}${pad(date.day)}${letter}${milli.toString().padStart(8, '0')}`;
}
exports.buildOsiSymbol = buildOsiSymbol;
function underlierTypeViolation(option, id) {
    const value = option.getUnderlierProductType();
    if (value === product_type_pb_1.ProductTypeProto.PRODUCT_TYPE_UNKNOWN) {
        return (0, errors_1.violation)(exports.UNDERLIER_PRODUCT_TYPE, id, 'underlier_product_type is required: COMMON_STOCK, ADR or ETF', exports.OPTION_UNDERLIER_TYPE_MISSING);
    }
    if (SUPPORTED_UNDERLIERS.includes(value))
        return undefined;
    const name = nameOf(value);
    if ((0, product_hierarchy_1.isDescendantOf)(name, 'INDEX')) {
        return (0, errors_1.violation)(exports.UNDERLIER_PRODUCT_TYPE, id, `index options are not supported: underlier_product_type=${name}`, exports.OPTION_UNDERLIER_INDEX);
    }
    if (FX_UNDERLIERS.includes(value)) {
        return (0, errors_1.violation)(exports.UNDERLIER_PRODUCT_TYPE, id, `FX options are not supported: underlier_product_type=${name}`, exports.OPTION_UNDERLIER_FX);
    }
    return (0, errors_1.violation)(exports.UNDERLIER_PRODUCT_TYPE, id, `underlier_product_type must be COMMON_STOCK, ADR or ETF: underlier_product_type=${name}`, exports.OPTION_UNDERLIER_UNSUPPORTED);
}
function optionTypeLetter(option) {
    switch (option.getOptionType()) {
        case security_pb_1.OptionDetailsProto.OptionType.CALL: return 'C';
        case security_pb_1.OptionDetailsProto.OptionType.PUT: return 'P';
        default: return undefined;
    }
}
/**
 * strike x 1000 as an exact BigInt, or undefined when the strike is unset, not
 * a valid decimal, not above 0, has more than 3 decimal places of value, or is
 * 100000 or more.
 */
function strikeMilli(option) {
    const raw = option.getStrike();
    const strike = raw ? decimalOrUndefined(raw) : undefined;
    if (strike === undefined || strike.unscaled <= ZERO)
        return undefined;
    let milli;
    if (strike.scale <= 3) {
        milli = strike.unscaled * TEN ** BigInt(3 - strike.scale);
    }
    else {
        const divisor = TEN ** BigInt(strike.scale - 3);
        if (strike.unscaled % divisor !== ZERO)
            return undefined;
        milli = strike.unscaled / divisor;
    }
    return milli <= STRIKE_MILLI_MAX ? milli : undefined;
}
/**
 * The expiry date, or undefined when unset or invalid: a year outside 1-9999
 * (Python's date range, so all four languages agree), or no such day.
 */
function expiry(option) {
    const p = option.getExpiryDate();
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
    return { year, month, day };
}
function rootIsValid(root) {
    return root.length >= 1 && root.length <= ROOT_MAX && ROOT.test(root);
}
function decimalOrUndefined(p) {
    if ((0, decimal_1.isUnsetDecimal)(p))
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
function decimalText(p) {
    if (!p || (0, decimal_1.isUnsetDecimal)(p))
        return 'unset';
    const value = decimalOrUndefined(p);
    return value === undefined ? 'invalid' : (0, decimal_1.toCanonicalString)(value);
}
/** The ProductTypeProto name, or the number as text when it has none. */
function nameOf(value) {
    for (const [name, number] of Object.entries(product_type_pb_1.ProductTypeProto)) {
        if (number === value)
            return name;
    }
    return String(value);
}
//# sourceMappingURL=option_rules.js.map