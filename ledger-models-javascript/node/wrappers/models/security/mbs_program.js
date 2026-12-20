"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.conventionForSecurity = exports.conventionFor = exports.shippedMbsProgramConventions = exports.parseMbsProgramConventions = exports.RECORD_DATE_RULES = void 0;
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
const hierarchy_json_1 = __importDefault(require("../../../../hierarchy.json"));
const day_count_convention_pb_1 = require("../../../fintekkers/models/security/day_count_convention_pb");
const mbs_program_pb_1 = require("../../../fintekkers/models/security/mbs_program_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const errors_1 = require("../errors");
const SECTION = 'mbs_program_conventions';
const FIELDS = ['day_count', 'payment_delay_days', 'record_date_rule'];
/** The record-date rule codes a row may use. */
exports.RECORD_DATE_RULES = Object.freeze(['LAST_BUSINESS_DAY_PRIOR_MONTH']);
const PROGRAMS = mbs_program_pb_1.MbsProgramProto;
const CONVENTIONS = day_count_convention_pb_1.DayCountConventionProto;
function hasOwn(o, key) {
    return Object.prototype.hasOwnProperty.call(o, key);
}
function bad(detail) {
    return new Error(`hierarchy.json ${SECTION}: ${detail}`);
}
function invalid(field, message) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, undefined, message)]);
}
function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function parseRow(name, row) {
    if (!isObject(row))
        throw bad(`row ${name} must be an object`);
    const keys = Object.keys(row).sort();
    if (keys.length !== FIELDS.length || keys.some((k, i) => k !== FIELDS[i])) {
        throw bad(`row ${name} must have exactly the fields ${FIELDS.join(', ')}, got ${keys.join(', ')}`);
    }
    const delay = row.payment_delay_days;
    if (typeof delay !== 'number' || !Number.isInteger(delay) || delay <= 0) {
        throw bad(`row ${name} payment_delay_days ${JSON.stringify(delay)} is not a positive whole number`);
    }
    const rule = row.record_date_rule;
    if (typeof rule !== 'string' || !exports.RECORD_DATE_RULES.includes(rule)) {
        throw bad(`row ${name} record_date_rule ${JSON.stringify(rule)} is not one of ${exports.RECORD_DATE_RULES.join(', ')}`);
    }
    const dayCount = row.day_count;
    if (typeof dayCount !== 'string' || !hasOwn(day_count_convention_pb_1.DayCountConventionProto, dayCount) || dayCount === 'UNKNOWN_DAY_COUNT') {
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
function parseMbsProgramConventions(section) {
    if (section === undefined)
        throw bad('section missing from hierarchy.json');
    if (!isObject(section))
        throw bad('section must be an object');
    const table = new Map();
    for (const [name, row] of Object.entries(section)) {
        if (!hasOwn(mbs_program_pb_1.MbsProgramProto, name) || name === 'UNKNOWN_MBS_PROGRAM') {
            throw bad(`key '${name}' is not an MbsProgramProto program`);
        }
        table.set(PROGRAMS[name], parseRow(name, row));
    }
    const readOnly = () => { throw new TypeError('MBS program conventions are read-only'); };
    table.set = readOnly;
    table.delete = readOnly;
    table.clear = readOnly;
    return table;
}
exports.parseMbsProgramConventions = parseMbsProgramConventions;
let shipped;
/** The shipped mbs_program_conventions section, parsed and checked on first use. */
function shippedMbsProgramConventions() {
    if (!shipped) {
        const root = hierarchy_json_1.default;
        shipped = parseMbsProgramConventions(hasOwn(root, SECTION) ? root[SECTION] : undefined);
    }
    return shipped;
}
exports.shippedMbsProgramConventions = shippedMbsProgramConventions;
/**
 * The conventions for a program, from `table` or the shipped section. Throws
 * ModelValidationError on mbs_extension.program when the program is
 * UNKNOWN_MBS_PROGRAM (unset), a number this build does not know, or has no row.
 */
function conventionFor(program, table = shippedMbsProgramConventions()) {
    if (program === null || program === undefined || program === mbs_program_pb_1.MbsProgramProto.UNKNOWN_MBS_PROGRAM) {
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
exports.conventionFor = conventionFor;
/**
 * The conventions for the security's mbs_extension.program. Throws
 * ModelValidationError on mbs_extension when the security is missing, is not
 * MORTGAGE_BACKED or has no mbs_extension, else as conventionFor.
 */
function conventionForSecurity(security, table = shippedMbsProgramConventions()) {
    if (!security)
        throw invalid('mbs_extension', 'security is required');
    if (security.getProductType() !== product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED) {
        throw invalid('mbs_extension', `product_type ${security.getProductType()} is not MORTGAGE_BACKED`);
    }
    const ext = security.getMbsExtension();
    if (!ext)
        throw invalid('mbs_extension', 'mbs_extension is required');
    return conventionFor(ext.getProgram(), table);
}
exports.conventionForSecurity = conventionForSecurity;
//# sourceMappingURL=mbs_program.js.map