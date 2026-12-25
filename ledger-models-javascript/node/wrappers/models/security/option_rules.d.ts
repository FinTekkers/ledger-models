import { OptionDetailsProto, type SecurityProto } from '../../../fintekkers/models/security/security_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import type { UUID } from '../utils/uuid';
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
export declare const PRODUCT_TYPE = "product_type";
export declare const OPTION_DETAILS = "option_details";
export declare const OPTION_TYPE = "option_details.option_type";
export declare const STRIKE = "option_details.strike";
export declare const EXPIRY_DATE = "option_details.expiry_date";
export declare const MULTIPLIER = "option_details.multiplier";
export declare const ROOT_SYMBOL = "option_details.root_symbol";
export declare const UNDERLIER = "option_details.underlier";
export declare const UNDERLIER_PRODUCT_TYPE = "option_details.underlier_product_type";
export declare const OPTION_DETAILS_MISSING = "OPTION_DETAILS_MISSING";
export declare const OPTION_PRODUCT_TYPE_MISMATCH = "OPTION_PRODUCT_TYPE_MISMATCH";
export declare const OPTION_TYPE_MISSING = "OPTION_TYPE_MISSING";
export declare const OPTION_STRIKE_INVALID = "OPTION_STRIKE_INVALID";
export declare const OPTION_EXPIRY_MISSING = "OPTION_EXPIRY_MISSING";
export declare const OPTION_MULTIPLIER_MISSING = "OPTION_MULTIPLIER_MISSING";
export declare const OPTION_MULTIPLIER_NOT_100 = "OPTION_MULTIPLIER_NOT_100";
export declare const OPTION_ROOT_INVALID = "OPTION_ROOT_INVALID";
export declare const OPTION_ROOT_ADJUSTED = "OPTION_ROOT_ADJUSTED";
export declare const OPTION_UNDERLIER_MISSING = "OPTION_UNDERLIER_MISSING";
export declare const OPTION_UNDERLIER_TYPE_MISSING = "OPTION_UNDERLIER_TYPE_MISSING";
export declare const OPTION_UNDERLIER_INDEX = "OPTION_UNDERLIER_INDEX";
export declare const OPTION_UNDERLIER_FX = "OPTION_UNDERLIER_FX";
export declare const OPTION_UNDERLIER_UNSUPPORTED = "OPTION_UNDERLIER_UNSUPPORTED";
export declare const OPTION_OSI_MISMATCH = "OPTION_OSI_MISMATCH";
/** The path of one identifier's value, e.g. `identifiers[0].identifier_value`. */
export declare function identifierField(index: number): string;
/** True when option_details is set or product_type is under OPTION. */
export declare function isOption(proto: SecurityProto): boolean;
/** Every option rule violation, in rule order; empty for a non-option. */
export declare function optionViolations(proto: SecurityProto, id: UUID | undefined): FieldViolationProto[];
/**
 * The OSI symbol, e.g. `AMZN  261016C00265000`, or undefined when an input is
 * missing or invalid (option_type, strike, expiry_date, root_symbol). An
 * adjusted root (AMZN1) still builds. Never throws.
 */
export declare function buildOsiSymbol(option: OptionDetailsProto): string | undefined;
