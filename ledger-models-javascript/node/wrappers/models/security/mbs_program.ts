/**
 * Agency MBS program conventions (LM-588): payment delay, record-date rule
 * and day count per MbsProgramProto, read from the mbs_program_conventions
 * section of ledger-models-protos/hierarchy.json. Same rules in Java / Rust /
 * Python / JS-TS. See docs/adr/mbs_program_conventions.md.
 *
 * A broken section throws on first use, like day_count. A lookup for an
 * unset, unknown or unlisted program throws ModelValidationError on
 * mbs_extension.program; nothing falls back to agency, bond conventions or
 * default_day_count.
 */
import hierarchy from '../../../../hierarchy.json';
import { DayCountConventionProto } from '../../../fintekkers/models/security/day_count_convention_pb';
import { MbsProgramProto } from '../../../fintekkers/models/security/mbs_program_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import type { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { ModelValidationError, violation } from '../errors';

const SECTION = 'mbs_program_conventions';
const FIELDS = ['day_count', 'payment_delay_days', 'record_date_rule'];
/** The record-date rule codes a row may use. */
export const RECORD_DATE_RULES: ReadonlyArray<string> = Object.freeze(['LAST_BUSINESS_DAY_PRIOR_MONTH']);
const PROGRAMS = MbsProgramProto as unknown as Record<string, MbsProgramProto>;
const CONVENTIONS = DayCountConventionProto as unknown as Record<string, DayCountConventionProto>;

/** One program's conventions. */
export interface MbsProgramConvention {
  /** Days from the first day of the pool month to the payment date. */
  readonly paymentDelayDays: number;
  /** A record-date rule code, e.g. LAST_BUSINESS_DAY_PRIOR_MONTH. */
  readonly recordDateRule: string;
  /** The accrual day count. */
  readonly dayCount: DayCountConventionProto;
}

function hasOwn(o: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, key);
}

function bad(detail: string): Error {
  return new Error(`hierarchy.json ${SECTION}: ${detail}`);
}

function invalid(field: string, message: string): ModelValidationError {
  return new ModelValidationError([violation(field, undefined, message)]);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRow(name: string, row: unknown): MbsProgramConvention {
  if (!isObject(row)) throw bad(`row ${name} must be an object`);
  const keys = Object.keys(row).sort();
  if (keys.length !== FIELDS.length || keys.some((k, i) => k !== FIELDS[i])) {
    throw bad(`row ${name} must have exactly the fields ${FIELDS.join(', ')}, got ${keys.join(', ')}`);
  }
  const delay = row.payment_delay_days;
  if (typeof delay !== 'number' || !Number.isInteger(delay) || delay <= 0) {
    throw bad(`row ${name} payment_delay_days ${JSON.stringify(delay)} is not a positive whole number`);
  }
  const rule = row.record_date_rule;
  if (typeof rule !== 'string' || !RECORD_DATE_RULES.includes(rule)) {
    throw bad(`row ${name} record_date_rule ${JSON.stringify(rule)} is not one of ${RECORD_DATE_RULES.join(', ')}`);
  }
  const dayCount = row.day_count;
  if (typeof dayCount !== 'string' || !hasOwn(DayCountConventionProto, dayCount) || dayCount === 'UNKNOWN_DAY_COUNT') {
    throw bad(`row ${name} day_count ${JSON.stringify(dayCount)} is not a DayCountConventionProto name other than UNKNOWN_DAY_COUNT`);
  }
  return Object.freeze({ paymentDelayDays: delay, recordDateRule: rule, dayCount: CONVENTIONS[dayCount] });
}

/**
 * Parses and checks an mbs_program_conventions section: program -> convention.
 * Throws when the section is missing (undefined) or not an object, a key is
 * not an MbsProgramProto name or is UNKNOWN_MBS_PROGRAM, or a row is not
 * exactly payment_delay_days (a positive integer), record_date_rule (a known
 * rule) and day_count (a DayCountConventionProto name other than
 * UNKNOWN_DAY_COUNT). A missing row is not an error here: its lookup is.
 */
export function parseMbsProgramConventions(section: unknown): ReadonlyMap<MbsProgramProto, MbsProgramConvention> {
  if (section === undefined) throw bad('section missing from hierarchy.json');
  if (!isObject(section)) throw bad('section must be an object');
  const table = new Map<MbsProgramProto, MbsProgramConvention>();
  for (const [name, row] of Object.entries(section)) {
    if (!hasOwn(MbsProgramProto, name) || name === 'UNKNOWN_MBS_PROGRAM') {
      throw bad(`key '${name}' is not an MbsProgramProto program`);
    }
    table.set(PROGRAMS[name], parseRow(name, row));
  }
  const readOnly = (): never => { throw new TypeError('MBS program conventions are read-only'); };
  table.set = readOnly;
  table.delete = readOnly;
  table.clear = readOnly;
  return table;
}

let shipped: ReadonlyMap<MbsProgramProto, MbsProgramConvention> | undefined;

/** The shipped mbs_program_conventions section, parsed and checked on first use. */
export function shippedMbsProgramConventions(): ReadonlyMap<MbsProgramProto, MbsProgramConvention> {
  if (!shipped) {
    const root = hierarchy as Record<string, unknown>;
    shipped = parseMbsProgramConventions(hasOwn(root, SECTION) ? root[SECTION] : undefined);
  }
  return shipped;
}

/**
 * The conventions for a program, from `table` or the shipped section. Throws
 * ModelValidationError on mbs_extension.program when the program is
 * UNKNOWN_MBS_PROGRAM (unset), a number this build does not know, or has no row.
 */
export function conventionFor(
  program: MbsProgramProto | null | undefined,
  table: ReadonlyMap<MbsProgramProto, MbsProgramConvention> = shippedMbsProgramConventions(),
): MbsProgramConvention {
  if (program === null || program === undefined || program === MbsProgramProto.UNKNOWN_MBS_PROGRAM) {
    throw invalid('mbs_extension.program', `program is required (got ${program})`);
  }
  // The generated enum is a plain object with no reverse mapping.
  const name = Object.keys(PROGRAMS).find((key) => PROGRAMS[key] === program);
  if (name === undefined) {
    throw invalid('mbs_extension.program', `program ${program} is a value this build does not know`);
  }
  const convention = table.get(program);
  if (convention === undefined) {
    throw invalid('mbs_extension.program', `program ${name} has no row in hierarchy.json ${SECTION}`);
  }
  return convention;
}

/**
 * The conventions for the security's mbs_extension.program. Throws
 * ModelValidationError on mbs_extension when the security is missing, is not
 * MORTGAGE_BACKED or has no mbs_extension, else as conventionFor.
 */
export function conventionForSecurity(
  security: SecurityProto | null | undefined,
  table: ReadonlyMap<MbsProgramProto, MbsProgramConvention> = shippedMbsProgramConventions(),
): MbsProgramConvention {
  if (!security) throw invalid('mbs_extension', 'security is required');
  if (security.getProductType() !== ProductTypeProto.MORTGAGE_BACKED) {
    throw invalid('mbs_extension', `product_type ${security.getProductType()} is not MORTGAGE_BACKED`);
  }
  const ext = security.getMbsExtension();
  if (!ext) throw invalid('mbs_extension', 'mbs_extension is required');
  return conventionFor(ext.getProgram(), table);
}
