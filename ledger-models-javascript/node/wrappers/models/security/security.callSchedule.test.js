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
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-552: the call-term rules in security_rules.validate. Parity with Java
 * CallScheduleRulesTest, Python test_call_schedule_rules.py and Rust
 * call_schedule_rules_test.rs.
 *
 * The shared cases live in ledger-models-protos/fixtures/call_schedule_rules_cases.json;
 * expected paths come from that file only.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const security_rules_1 = require("./security_rules");
const errors_1 = require("../errors");
const decimal_1 = require("../utils/decimal");
const call_schedule_pb_1 = require("../../../fintekkers/models/security/bond/call_schedule_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(PROTOS, 'fixtures/call_schedule_rules_cases.json'), 'utf-8'));
const BASE_BOND = FIXTURE.base_bond;
const CASES = FIXTURE.cases;
const CASE_KEYS = new Set(['name', 'rule', 'product_type', 'is_link', 'bond', 'expected']);
const BOND_KEYS = new Set(['face_value', 'issue_date', 'maturity_date', 'callable', 'call_date', 'call_schedule']);
const ENTRY_KEYS = new Set(['type', 'start_date', 'price', 'make_whole_spread_bps']);
const RULES = ['R1', 'R2', 'R3', 'R4', 'R5'];
function caseNamed(name) {
    const c = CASES.find((x) => x.name === name);
    if (!c)
        throw new Error(`no fixture case ${name}`);
    return c;
}
function requireKnownKeys(o, allowed, where) {
    for (const key of Object.keys(o)) {
        if (!allowed.has(key))
            throw new Error(`unknown key '${key}' in ${where}`);
    }
}
/** The enum value for `name`; own keys only, so `toString` is never a value. */
function enumNamed(values, name, what) {
    if (!Object.prototype.hasOwnProperty.call(values, name))
        throw new Error(`unknown ${what} ${name}`);
    return values[name];
}
function localDate(text) {
    const [y, m, d] = String(text).split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(y).setMonth(m).setDay(d);
}
function decimal(text) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(String(text)));
}
function entry(e, where) {
    requireKnownKeys(e, ENTRY_KEYS, where);
    const p = new call_schedule_pb_1.CallScheduleEntryProto().setType(enumNamed(call_schedule_pb_1.CallTypeProto, String(e.type), 'CallTypeProto'));
    if ('start_date' in e)
        p.setStartDate(localDate(e.start_date));
    if ('price' in e)
        p.setPrice(decimal(e.price));
    if ('make_whole_spread_bps' in e)
        p.setMakeWholeSpreadBps(decimal(e.make_whole_spread_bps));
    return p;
}
/** The case's SecurityProto: base_bond plus the case's bond keys. */
function securityOf(base, c) {
    var _a, _b, _c;
    requireKnownKeys(c, CASE_KEYS, c.name);
    requireKnownKeys(base, BOND_KEYS, 'base_bond');
    requireKnownKeys(c.bond, BOND_KEYS, `${c.name}.bond`);
    const b = Object.assign(Object.assign({}, base), c.bond);
    const bond = new security_pb_1.BondDetailsProto();
    if ('face_value' in b)
        bond.setFaceValue(decimal(b.face_value));
    if ('issue_date' in b)
        bond.setIssueDate(localDate(b.issue_date));
    if ('maturity_date' in b)
        bond.setMaturityDate(localDate(b.maturity_date));
    if ('callable' in b)
        bond.setCallable(b.callable);
    if ('call_date' in b)
        bond.setCallDate(localDate(b.call_date));
    const schedule = ((_a = b.call_schedule) !== null && _a !== void 0 ? _a : []);
    bond.setCallScheduleList(schedule.map((e, i) => entry(e, `${c.name}.call_schedule[${i}]`)));
    return new security_pb_1.SecurityProto()
        .setProductType(enumNamed(product_type_pb_1.ProductTypeProto, (_b = c.product_type) !== null && _b !== void 0 ? _b : 'CORP_BOND', 'ProductTypeProto'))
        .setIsLink((_c = c.is_link) !== null && _c !== void 0 ? _c : false)
        .setBondDetails(bond);
}
function securityNamed(name) {
    return securityOf(BASE_BOND, caseNamed(name));
}
// ---------- metric 1: the fixture is complete ----------
test('the fixture has a failing and a passing case for every rule', () => {
    expect(CASES.length).toBeGreaterThan(0);
    expect(new Set(CASES.map((c) => c.name)).size).toBe(CASES.length);
    for (const rule of RULES) {
        const ofRule = CASES.filter((c) => c.rule === rule);
        expect(ofRule.some((c) => c.expected.length > 0)).toBe(true);
        expect(ofRule.some((c) => c.expected.length === 0)).toBe(true);
    }
});
test('the loader rejects an unknown key or enum name', () => {
    const typo = JSON.parse(JSON.stringify(caseNamed('r4_make_whole_with_spread_passes')));
    const e = typo.bond.call_schedule[0];
    e.spred = e.make_whole_spread_bps;
    delete e.make_whole_spread_bps;
    expect(() => securityOf(BASE_BOND, typo)).toThrow(/unknown key 'spred'/);
    const badType = JSON.parse(JSON.stringify(caseNamed('r1_schedule_with_callable_passes')));
    badType.bond.call_schedule[0].type = 'PAR';
    expect(() => securityOf(BASE_BOND, badType)).toThrow(/unknown CallTypeProto PAR/);
    const inherited = JSON.parse(JSON.stringify(caseNamed('r1_schedule_with_callable_passes')));
    inherited.bond.call_schedule[0].type = 'toString';
    expect(() => securityOf(BASE_BOND, inherited)).toThrow(/unknown CallTypeProto toString/);
    const badCaseKey = Object.assign(Object.assign({}, caseNamed('callable_no_schedule')), { is_lnk: true });
    expect(() => securityOf(BASE_BOND, badCaseKey)).toThrow(/unknown key 'is_lnk'/);
});
// ---------- metrics 1-4: every case returns exactly its expected paths ----------
test.each(CASES.map((c) => [c.name, c]))('%s returns its expected paths', (_name, c) => {
    const paths = (0, security_rules_1.validate)(securityOf(BASE_BOND, c)).map((v) => v.getField()).sort();
    expect(paths).toEqual([...c.expected].sort());
});
// ---------- guardrails 1 and 2: the typed input error ----------
test('requireValid throws the typed input error on a MAKE_WHOLE with no spread', () => {
    let caught;
    try {
        (0, security_rules_1.requireValid)(securityNamed('r4_make_whole_without_spread_fails'));
    }
    catch (e) {
        caught = e;
    }
    expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
    expect(caught.violations[0].getField())
        .toBe('bond_details.call_schedule[0].make_whole_spread_bps');
});
test('requireValid accepts a callable bond with only call_date', () => {
    expect(() => (0, security_rules_1.requireValid)(securityNamed('callable_only_call_date'))).not.toThrow();
});
//# sourceMappingURL=security.callSchedule.test.js.map