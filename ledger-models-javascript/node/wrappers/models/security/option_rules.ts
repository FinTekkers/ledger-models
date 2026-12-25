import { IdentifierTypeProto } from '../../../fintekkers/models/security/identifier/identifier_type_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { OptionDetailsProto, type SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { ModelValidationError, violation } from '../errors';
import type { UUID } from '../utils/uuid';
import { compareDecimals, decodeDecimal, isUnsetDecimal, toCanonicalString, type CompactDecimal } from '../utils/decimal';
import { isDescendantOf } from './product_hierarchy';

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

export const PRODUCT_TYPE = 'product_type';
export const OPTION_DETAILS = 'option_details';
export const OPTION_TYPE = 'option_details.option_type';
export const STRIKE = 'option_details.strike';
export const EXPIRY_DATE = 'option_details.expiry_date';
export const MULTIPLIER = 'option_details.multiplier';
export const ROOT_SYMBOL = 'option_details.root_symbol';
export const UNDERLIER = 'option_details.underlier';
export const UNDERLIER_PRODUCT_TYPE = 'option_details.underlier_product_type';

export const OPTION_DETAILS_MISSING = 'OPTION_DETAILS_MISSING';
export const OPTION_PRODUCT_TYPE_MISMATCH = 'OPTION_PRODUCT_TYPE_MISMATCH';
export const OPTION_TYPE_MISSING = 'OPTION_TYPE_MISSING';
export const OPTION_STRIKE_INVALID = 'OPTION_STRIKE_INVALID';
export const OPTION_EXPIRY_MISSING = 'OPTION_EXPIRY_MISSING';
export const OPTION_MULTIPLIER_MISSING = 'OPTION_MULTIPLIER_MISSING';
export const OPTION_MULTIPLIER_NOT_100 = 'OPTION_MULTIPLIER_NOT_100';
export const OPTION_ROOT_INVALID = 'OPTION_ROOT_INVALID';
export const OPTION_ROOT_ADJUSTED = 'OPTION_ROOT_ADJUSTED';
export const OPTION_UNDERLIER_MISSING = 'OPTION_UNDERLIER_MISSING';
export const OPTION_UNDERLIER_TYPE_MISSING = 'OPTION_UNDERLIER_TYPE_MISSING';
export const OPTION_UNDERLIER_INDEX = 'OPTION_UNDERLIER_INDEX';
export const OPTION_UNDERLIER_FX = 'OPTION_UNDERLIER_FX';
export const OPTION_UNDERLIER_UNSUPPORTED = 'OPTION_UNDERLIER_UNSUPPORTED';
export const OPTION_OSI_MISMATCH = 'OPTION_OSI_MISMATCH';

const SUPPORTED_UNDERLIERS: readonly number[] = [ProductTypeProto.COMMON_STOCK, ProductTypeProto.ADR, ProductTypeProto.ETF];
const FX_UNDERLIERS: readonly number[] = [ProductTypeProto.CURRENCY, ProductTypeProto.FX_SPOT];
// OCC root: letters then optional digits; a digit marks an adjusted contract (AMZN1).
const ROOT = /^[A-Z]+[0-9]*$/;
const ROOT_MAX = 6;
// No bigint literals: tsconfig targets es2016. strike x 1000 fills 8 OSI digits.
const ZERO = BigInt(0);
const TEN = BigInt(10);
const STRIKE_MILLI_MAX = BigInt(99999999);
const ONE_HUNDRED: CompactDecimal = { unscaled: BigInt(100), scale: 0 };

/** The path of one identifier's value, e.g. `identifiers[0].identifier_value`. */
export function identifierField(index: number): string {
    return `identifiers[${index}].identifier_value`;
}

/** True when option_details is set or product_type is under OPTION. */
export function isOption(proto: SecurityProto): boolean {
    return proto.hasOptionDetails() || isDescendantOf(nameOf(proto.getProductType()), 'OPTION');
}

/** Every option rule violation, in rule order; empty for a non-option. */
export function optionViolations(proto: SecurityProto, id: UUID | undefined): FieldViolationProto[] {
    if (!isOption(proto)) return [];
    const productType = nameOf(proto.getProductType());
    const option = proto.getOptionDetails();
    if (!option) {
        return [violation(OPTION_DETAILS, id, `option_details is required for product_type ${productType}`,
            OPTION_DETAILS_MISSING)];
    }
    const out: FieldViolationProto[] = [];

    if (proto.getProductType() !== ProductTypeProto.PRODUCT_TYPE_UNKNOWN && !isDescendantOf(productType, 'OPTION')) {
        out.push(violation(PRODUCT_TYPE, id,
            `product_type must be an option type such as EQUITY_VANILLA when option_details is set: product_type=${productType}`,
            OPTION_PRODUCT_TYPE_MISMATCH));
    }

    let osiInputsValid = true;
    if (optionTypeLetter(option) === undefined) {
        osiInputsValid = false;
        out.push(violation(OPTION_TYPE, id, 'option_type must be CALL or PUT', OPTION_TYPE_MISSING));
    }
    if (strikeMilli(option) === undefined) {
        osiInputsValid = false;
        out.push(violation(STRIKE, id,
            `strike must be a price per share above 0 and below 100000 with at most 3 decimal places: strike=${decimalText(option.getStrike())}`,
            OPTION_STRIKE_INVALID));
    }
    if (expiry(option) === undefined) {
        osiInputsValid = false;
        out.push(violation(EXPIRY_DATE, id, 'expiry_date is required and must be a valid date', OPTION_EXPIRY_MISSING));
    }

    const rawMultiplier = option.getMultiplier();
    if (!rawMultiplier || isUnsetDecimal(rawMultiplier)) {
        out.push(violation(MULTIPLIER, id, 'multiplier is required: shares per contract, 100 for a listed US equity option',
            OPTION_MULTIPLIER_MISSING));
    } else {
        const multiplier = decimalOrUndefined(rawMultiplier);
        if (multiplier === undefined || compareDecimals(multiplier, ONE_HUNDRED) !== 0) {
            out.push(violation(MULTIPLIER, id, `multiplier must be 100 shares per contract: multiplier=${decimalText(rawMultiplier)}`,
                OPTION_MULTIPLIER_NOT_100));
        }
    }

    const root = option.getRootSymbol();
    if (!rootIsValid(root)) {
        osiInputsValid = false;
        out.push(violation(ROOT_SYMBOL, id, `root_symbol must be 1 to 6 characters, A-Z then optional digits: root_symbol='${root}'`,
            OPTION_ROOT_INVALID));
    } else if (/[0-9]$/.test(root)) {
        osiInputsValid = false;
        out.push(violation(ROOT_SYMBOL, id,
            `root_symbol ends in a digit, which marks an adjusted contract; adjusted options are not supported: root_symbol=${root}`,
            OPTION_ROOT_ADJUSTED));
    }

    const underlierUuid = option.getUnderlier()?.getUuid()?.getRawUuid_asU8();
    if (!underlierUuid || underlierUuid.length !== 16) {
        out.push(violation(UNDERLIER, id, 'underlier is required: a link with a 16-byte uuid', OPTION_UNDERLIER_MISSING));
    }
    const underlierType = underlierTypeViolation(option, id);
    if (underlierType) out.push(underlierType);

    // The OSI check runs only when every OSI input passed its own rule.
    const symbol = osiInputsValid ? buildOsiSymbol(option) : undefined;
    if (symbol !== undefined) {
        proto.getIdentifiersList().forEach((identifier, i) => {
            if (identifier.getIdentifierType() === IdentifierTypeProto.OSI && identifier.getIdentifierValue() !== symbol) {
                out.push(violation(identifierField(i), id,
                    `OSI identifier must equal the symbol built from option_details: identifier='${identifier.getIdentifierValue()}', built='${symbol}'`,
                    OPTION_OSI_MISMATCH));
            }
        });
    }
    return out;
}

/**
 * The OSI symbol, e.g. `AMZN  261016C00265000`, or undefined when an input is
 * missing or invalid (option_type, strike, expiry_date, root_symbol). An
 * adjusted root (AMZN1) still builds. Never throws.
 */
export function buildOsiSymbol(option: OptionDetailsProto): string | undefined {
    const letter = optionTypeLetter(option);
    const milli = strikeMilli(option);
    const date = expiry(option);
    const root = option.getRootSymbol();
    if (letter === undefined || milli === undefined || date === undefined || !rootIsValid(root)) return undefined;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${root.padEnd(ROOT_MAX, ' ')}${pad(date.year % 100)}${pad(date.month)}${pad(date.day)}${letter}${milli.toString().padStart(8, '0')}`;
}

function underlierTypeViolation(option: OptionDetailsProto, id: UUID | undefined): FieldViolationProto | undefined {
    const value = option.getUnderlierProductType();
    if (value === ProductTypeProto.PRODUCT_TYPE_UNKNOWN) {
        return violation(UNDERLIER_PRODUCT_TYPE, id, 'underlier_product_type is required: COMMON_STOCK, ADR or ETF',
            OPTION_UNDERLIER_TYPE_MISSING);
    }
    if (SUPPORTED_UNDERLIERS.includes(value)) return undefined;
    const name = nameOf(value);
    if (isDescendantOf(name, 'INDEX')) {
        return violation(UNDERLIER_PRODUCT_TYPE, id, `index options are not supported: underlier_product_type=${name}`,
            OPTION_UNDERLIER_INDEX);
    }
    if (FX_UNDERLIERS.includes(value)) {
        return violation(UNDERLIER_PRODUCT_TYPE, id, `FX options are not supported: underlier_product_type=${name}`,
            OPTION_UNDERLIER_FX);
    }
    return violation(UNDERLIER_PRODUCT_TYPE, id,
        `underlier_product_type must be COMMON_STOCK, ADR or ETF: underlier_product_type=${name}`,
        OPTION_UNDERLIER_UNSUPPORTED);
}

function optionTypeLetter(option: OptionDetailsProto): string | undefined {
    switch (option.getOptionType()) {
        case OptionDetailsProto.OptionType.CALL: return 'C';
        case OptionDetailsProto.OptionType.PUT: return 'P';
        default: return undefined;
    }
}

/**
 * strike x 1000 as an exact BigInt, or undefined when the strike is unset, not
 * a valid decimal, not above 0, has more than 3 decimal places of value, or is
 * 100000 or more.
 */
function strikeMilli(option: OptionDetailsProto): bigint | undefined {
    const raw = option.getStrike();
    const strike = raw ? decimalOrUndefined(raw) : undefined;
    if (strike === undefined || strike.unscaled <= ZERO) return undefined;
    let milli: bigint;
    if (strike.scale <= 3) {
        milli = strike.unscaled * TEN ** BigInt(3 - strike.scale);
    } else {
        const divisor = TEN ** BigInt(strike.scale - 3);
        if (strike.unscaled % divisor !== ZERO) return undefined;
        milli = strike.unscaled / divisor;
    }
    return milli <= STRIKE_MILLI_MAX ? milli : undefined;
}

/**
 * The expiry date, or undefined when unset or invalid: a year outside 1-9999
 * (Python's date range, so all four languages agree), or no such day.
 */
function expiry(option: OptionDetailsProto): { year: number; month: number; day: number } | undefined {
    const p = option.getExpiryDate();
    if (!p) return undefined;
    const year = p.getYear();
    const month = p.getMonth();
    const day = p.getDay();
    if (year < 1 || year > 9999) return undefined;
    // setUTCFullYear rolls an invalid month or day over; a roll means invalid.
    const d = new Date(0);
    d.setUTCFullYear(year, month - 1, day);
    if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined;
    return { year, month, day };
}

function rootIsValid(root: string): boolean {
    return root.length >= 1 && root.length <= ROOT_MAX && ROOT.test(root);
}

function decimalOrUndefined(p: DecimalValueProto): CompactDecimal | undefined {
    if (isUnsetDecimal(p)) return undefined;
    try {
        return decodeDecimal(p);
    } catch (e) {
        if (e instanceof ModelValidationError) return undefined;
        throw e;
    }
}

function decimalText(p: DecimalValueProto | undefined): string {
    if (!p || isUnsetDecimal(p)) return 'unset';
    const value = decimalOrUndefined(p);
    return value === undefined ? 'invalid' : toCanonicalString(value);
}

/** The ProductTypeProto name, or the number as text when it has none. */
function nameOf(value: number): string {
    for (const [name, number] of Object.entries(ProductTypeProto)) {
        if (number === value) return name;
    }
    return String(value);
}
