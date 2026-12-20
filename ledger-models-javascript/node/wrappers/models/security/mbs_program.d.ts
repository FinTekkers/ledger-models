import { DayCountConventionProto } from '../../../fintekkers/models/security/day_count_convention_pb';
import { MbsProgramProto } from '../../../fintekkers/models/security/mbs_program_pb';
import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
/** The record-date rule codes a row may use. */
export declare const RECORD_DATE_RULES: ReadonlyArray<string>;
/** One program's conventions. */
export interface MbsProgramConvention {
    /** Days from the first day of the pool month to the payment date. */
    readonly paymentDelayDays: number;
    /** A record-date rule code, e.g. LAST_BUSINESS_DAY_PRIOR_MONTH. */
    readonly recordDateRule: string;
    /** The accrual day count. */
    readonly dayCount: DayCountConventionProto;
}
/**
 * Parses and checks an mbs_program_conventions section: program -> convention.
 * Throws when the section is missing (undefined) or not an object, a key is
 * not an MbsProgramProto name or is UNKNOWN_MBS_PROGRAM, or a row is not
 * exactly payment_delay_days (a positive integer), record_date_rule (a known
 * rule) and day_count (a DayCountConventionProto name other than
 * UNKNOWN_DAY_COUNT). A missing row is not an error here: its lookup is.
 */
export declare function parseMbsProgramConventions(section: unknown): ReadonlyMap<MbsProgramProto, MbsProgramConvention>;
/** The shipped mbs_program_conventions section, parsed and checked on first use. */
export declare function shippedMbsProgramConventions(): ReadonlyMap<MbsProgramProto, MbsProgramConvention>;
/**
 * The conventions for a program, from `table` or the shipped section. Throws
 * ModelValidationError on mbs_extension.program when the program is
 * UNKNOWN_MBS_PROGRAM (unset), a number this build does not know, or has no row.
 */
export declare function conventionFor(program: MbsProgramProto | null | undefined, table?: ReadonlyMap<MbsProgramProto, MbsProgramConvention>): MbsProgramConvention;
/**
 * The conventions for the security's mbs_extension.program. Throws
 * ModelValidationError on mbs_extension when the security is missing, is not
 * MORTGAGE_BACKED or has no mbs_extension, else as conventionFor.
 */
export declare function conventionForSecurity(security: SecurityProto | null | undefined, table?: ReadonlyMap<MbsProgramProto, MbsProgramConvention>): MbsProgramConvention;
