"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-588: MBS pool-month metrics and program conventions. MbsProgramProto,
 * MbsExtensionProto.program, hierarchy.json mbs_program_conventions and the
 * mbs_program loader. Parity with Python test_mbs_program.py, Java
 * MbsProgramsTest and Rust mbs_program_test.rs.
 *
 * Expected values are the LM-588 metric's literals and
 * ledger-models-protos/fixtures/mbs_program_cases.json, never the code under
 * test. The consumer API is imported from the package entry point
 * (index.ts), as npm consumers import it.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const index_1 = require("../../../../index");
const MortgageBackedSecurity_1 = __importDefault(require("./MortgageBackedSecurity"));
const errors_1 = require("../errors");
const agency_pb_1 = require("../../../fintekkers/models/security/bond/agency_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');
function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
}
const PROGRAMS = index_1.MbsProgramProto;
const CONVENTIONS = index_1.DayCountConventionProto;
function mbs(ext) {
    return new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED).setMbsExtension(ext);
}
function row(delay, dayCount = 'THIRTY_360_US') {
    return { payment_delay_days: delay, record_date_rule: 'LAST_BUSINESS_DAY_PRIOR_MONTH', day_count: dayCount };
}
function expectInputError(lookup, field) {
    let thrown;
    try {
        lookup();
    }
    catch (e) {
        thrown = e;
    }
    expect(thrown).toBeInstanceOf(errors_1.ModelValidationError);
    expect(thrown.field).toBe(field);
}
// ---------- metric 2: delays, record rule and 30/360 for all five ----------
test.each([
    ['UMBS', 55], ['FNMA', 55], ['FHLMC_GOLD', 45], ['GNMA_I', 45], ['GNMA_II', 50],
])('%s has delay %d, the record rule and 30/360', (program, delay) => {
    const c = (0, index_1.conventionFor)(PROGRAMS[program]);
    expect(c.paymentDelayDays).toBe(delay);
    expect(c.recordDateRule).toBe('LAST_BUSINESS_DAY_PRIOR_MONTH');
    expect(c.dayCount).toBe(index_1.DayCountConventionProto.THIRTY_360_US);
});
test('the shipped table matches the golden cases', () => {
    const cases = readJson(path.join(PROTOS, 'fixtures/mbs_program_cases.json')).cases;
    expect(cases).toHaveLength(5);
    for (const c of cases) {
        expect((0, index_1.conventionFor)(PROGRAMS[c.program])).toEqual({
            paymentDelayDays: c.payment_delay_days,
            recordDateRule: c.record_date_rule,
            dayCount: CONVENTIONS[c.day_count],
        });
    }
});
test('every program has a row and there are exactly five', () => {
    const table = (0, index_1.shippedMbsProgramConventions)();
    for (const name of Object.keys(PROGRAMS).filter((n) => n !== 'UNKNOWN_MBS_PROGRAM')) {
        expect(table.has(PROGRAMS[name])).toBe(true);
    }
    expect(table.size).toBe(5);
    expect(() => table.delete(index_1.MbsProgramProto.UMBS)).toThrow(TypeError);
});
// ---------- metric 3: MORTGAGE_BACKED default day count ----------
test('MORTGAGE_BACKED defaults to 30/360 and agrees with every row', () => {
    expect(readJson(path.join(PROTOS, 'hierarchy.json')).default_day_count.MORTGAGE_BACKED).toBe('THIRTY_360_US');
    const generic = (0, index_1.defaultDayCountFor)(new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED));
    expect(generic).toBe(index_1.DayCountConventionProto.THIRTY_360_US);
    for (const c of (0, index_1.shippedMbsProgramConventions)().values())
        expect(c.dayCount).toBe(generic);
});
// ---------- metric 4: no program is the typed input error ----------
test('unset, UNKNOWN_MBS_PROGRAM and an unknown number raise the input error', () => {
    // Unset and an explicit UNKNOWN_MBS_PROGRAM are the same wire value in JS.
    expectInputError(() => (0, index_1.conventionForSecurity)(mbs(new security_pb_1.MbsExtensionProto())), 'mbs_extension.program');
    expectInputError(() => (0, index_1.conventionForSecurity)(mbs(new security_pb_1.MbsExtensionProto().setProgram(index_1.MbsProgramProto.UNKNOWN_MBS_PROGRAM))), 'mbs_extension.program');
    expectInputError(() => (0, index_1.conventionForSecurity)(mbs(new security_pb_1.MbsExtensionProto().setProgram(99))), 'mbs_extension.program');
});
test.each([['GNMA', agency_pb_1.AgencyProto.GNMA], ['FNMA', agency_pb_1.AgencyProto.FNMA]])('agency %s is never a fallback', (_, agency) => {
    const security = mbs(new security_pb_1.MbsExtensionProto().setAgency(agency));
    expectInputError(() => (0, index_1.conventionForSecurity)(security), 'mbs_extension.program');
    expectInputError(() => new MortgageBackedSecurity_1.default(security).getProgramConvention(), 'mbs_extension.program');
});
test('not an MBS raises the input error on mbs_extension', () => {
    expectInputError(() => (0, index_1.conventionForSecurity)(undefined), 'mbs_extension');
    const corp = new security_pb_1.SecurityProto()
        .setProductType(product_type_pb_1.ProductTypeProto.CORP_BOND)
        .setMbsExtension(new security_pb_1.MbsExtensionProto().setProgram(index_1.MbsProgramProto.UMBS));
    expectInputError(() => (0, index_1.conventionForSecurity)(corp), 'mbs_extension');
    expectInputError(() => (0, index_1.conventionForSecurity)(new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)), 'mbs_extension');
});
// ---------- metric 5: names resolve, and the consumer round trip ----------
test('the POOL_* metrics and the programs resolve by name', () => {
    const metrics = index_1.SecurityMetricTypeProto;
    expect([metrics.POOL_FACTOR, metrics.POOL_WAC, metrics.POOL_WAM, metrics.POOL_WALA, metrics.POOL_CPR_1M])
        .toEqual([5, 6, 7, 8, 9]);
    expect(Object.assign({}, PROGRAMS)).toEqual({
        UNKNOWN_MBS_PROGRAM: 0, UMBS: 1, FNMA: 2, FHLMC_GOLD: 3, GNMA_I: 4, GNMA_II: 5,
    });
});
test('GNMA_II round-trips through the wire', () => {
    const sent = mbs(new security_pb_1.MbsExtensionProto().setAgency(agency_pb_1.AgencyProto.GNMA).setProgram(index_1.MbsProgramProto.GNMA_II));
    const received = security_pb_1.SecurityProto.deserializeBinary(sent.serializeBinary());
    const c = (0, index_1.conventionForSecurity)(received);
    expect(c.paymentDelayDays).toBe(50);
    expect(c.dayCount).toBe(index_1.DayCountConventionProto.THIRTY_360_US);
    const wrapper = new MortgageBackedSecurity_1.default(received);
    expect(wrapper.getProgram()).toBe(index_1.MbsProgramProto.GNMA_II);
    expect(wrapper.getProgramConvention()).toBe(c);
});
// ---------- guardrails: data, not constants; a missing row ----------
test('the loader reads the table, not constants', () => {
    const table = (0, index_1.parseMbsProgramConventions)({ UMBS: row(99, 'ACT_360') });
    const c = (0, index_1.conventionForSecurity)(mbs(new security_pb_1.MbsExtensionProto().setProgram(index_1.MbsProgramProto.UMBS)), table);
    expect(c.paymentDelayDays).toBe(99);
    expect(c.dayCount).toBe(index_1.DayCountConventionProto.ACT_360);
});
test('a missing row parses, then fails on lookup as an input error', () => {
    const table = (0, index_1.parseMbsProgramConventions)({
        UMBS: row(45), FNMA: row(45), FHLMC_GOLD: row(45), GNMA_I: row(45),
    });
    expect(table.size).toBe(4);
    expectInputError(() => (0, index_1.conventionForSecurity)(mbs(new security_pb_1.MbsExtensionProto().setProgram(index_1.MbsProgramProto.GNMA_II)), table), 'mbs_extension.program');
});
test.each([
    ['missing', undefined],
    ['an array', []],
    ['UNKNOWN_MBS_PROGRAM key', { UNKNOWN_MBS_PROGRAM: row(55) }],
    ['unknown key', { TBA: row(55) }],
    ['inherited key', { constructor: row(55) }],
    ['zero delay', { UMBS: row(0) }],
    ['fractional delay', { UMBS: row(55.5) }],
    ['string delay', { UMBS: row('55') }],
    ['UNKNOWN_DAY_COUNT', { UMBS: row(55, 'UNKNOWN_DAY_COUNT') }],
    ['unknown rule', { UMBS: Object.assign(Object.assign({}, row(55)), { record_date_rule: 'LAST_DAY' }) }],
    ['extra field', { UMBS: Object.assign(Object.assign({}, row(55)), { extra: 1 }) }],
])('a broken table (%s) is a state error, not an input error', (_, section) => {
    let thrown;
    try {
        (0, index_1.parseMbsProgramConventions)(section);
    }
    catch (e) {
        thrown = e;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(errors_1.ModelValidationError);
});
//# sourceMappingURL=mbs_program.test.js.map