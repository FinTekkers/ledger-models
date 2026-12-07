/**
 * LM-552: the call-term rules in security_rules.validate. Parity with Java
 * CallScheduleRulesTest, Python test_call_schedule_rules.py and Rust
 * call_schedule_rules_test.rs.
 *
 * The shared cases live in ledger-models-protos/fixtures/call_schedule_rules_cases.json;
 * expected paths come from that file only.
 */
import * as fs from 'fs';
import * as path from 'path';
import { requireValid, validate } from './security_rules';
import { ModelValidationError } from '../errors';
import { encodeDecimal, parseDecimalString } from '../utils/decimal';
import { CallScheduleEntryProto, CallTypeProto } from '../../../fintekkers/models/security/bond/call_schedule_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { BondDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';

const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');

type Json = Record<string, unknown>;

interface Case {
  name: string;
  rule: string | null;
  product_type?: string;
  is_link?: boolean;
  bond: Json;
  expected: string[];
}

const FIXTURE = JSON.parse(
  fs.readFileSync(path.join(PROTOS, 'fixtures/call_schedule_rules_cases.json'), 'utf-8'),
);
const BASE_BOND: Json = FIXTURE.base_bond;
const CASES: Case[] = FIXTURE.cases;

const CASE_KEYS = new Set(['name', 'rule', 'product_type', 'is_link', 'bond', 'expected']);
const BOND_KEYS = new Set(['face_value', 'issue_date', 'maturity_date', 'callable', 'call_date', 'call_schedule']);
const ENTRY_KEYS = new Set(['type', 'start_date', 'price', 'make_whole_spread_bps']);
const RULES = ['R1', 'R2', 'R3', 'R4', 'R5'];

function caseNamed(name: string): Case {
  const c = CASES.find((x) => x.name === name);
  if (!c) throw new Error(`no fixture case ${name}`);
  return c;
}

function requireKnownKeys(o: object, allowed: Set<string>, where: string): void {
  for (const key of Object.keys(o)) {
    if (!allowed.has(key)) throw new Error(`unknown key '${key}' in ${where}`);
  }
}

/** The enum value for `name`; own keys only, so `toString` is never a value. */
function enumNamed<E>(values: Record<string, E>, name: string, what: string): E {
  if (!Object.prototype.hasOwnProperty.call(values, name)) throw new Error(`unknown ${what} ${name}`);
  return values[name];
}

function localDate(text: unknown): LocalDateProto {
  const [y, m, d] = String(text).split('-').map(Number);
  return new LocalDateProto().setYear(y).setMonth(m).setDay(d);
}

function decimal(text: unknown) {
  return encodeDecimal(parseDecimalString(String(text)));
}

function entry(e: Json, where: string): CallScheduleEntryProto {
  requireKnownKeys(e, ENTRY_KEYS, where);
  const p = new CallScheduleEntryProto().setType(
    enumNamed(CallTypeProto as unknown as Record<string, CallTypeProto>, String(e.type), 'CallTypeProto'),
  );
  if ('start_date' in e) p.setStartDate(localDate(e.start_date));
  if ('price' in e) p.setPrice(decimal(e.price));
  if ('make_whole_spread_bps' in e) p.setMakeWholeSpreadBps(decimal(e.make_whole_spread_bps));
  return p;
}

/** The case's SecurityProto: base_bond plus the case's bond keys. */
function securityOf(base: Json, c: Case): SecurityProto {
  requireKnownKeys(c, CASE_KEYS, c.name);
  requireKnownKeys(base, BOND_KEYS, 'base_bond');
  requireKnownKeys(c.bond, BOND_KEYS, `${c.name}.bond`);
  const b: Json = { ...base, ...c.bond };

  const bond = new BondDetailsProto();
  if ('face_value' in b) bond.setFaceValue(decimal(b.face_value));
  if ('issue_date' in b) bond.setIssueDate(localDate(b.issue_date));
  if ('maturity_date' in b) bond.setMaturityDate(localDate(b.maturity_date));
  if ('callable' in b) bond.setCallable(b.callable as boolean);
  if ('call_date' in b) bond.setCallDate(localDate(b.call_date));
  const schedule = (b.call_schedule ?? []) as Json[];
  bond.setCallScheduleList(schedule.map((e, i) => entry(e, `${c.name}.call_schedule[${i}]`)));

  return new SecurityProto()
    .setProductType(enumNamed(
      ProductTypeProto as unknown as Record<string, ProductTypeProto>, c.product_type ?? 'CORP_BOND', 'ProductTypeProto',
    ))
    .setIsLink(c.is_link ?? false)
    .setBondDetails(bond);
}

function securityNamed(name: string): SecurityProto {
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
  const typo: Case = JSON.parse(JSON.stringify(caseNamed('r4_make_whole_with_spread_passes')));
  const e = (typo.bond.call_schedule as Json[])[0];
  e.spred = e.make_whole_spread_bps;
  delete e.make_whole_spread_bps;
  expect(() => securityOf(BASE_BOND, typo)).toThrow(/unknown key 'spred'/);

  const badType: Case = JSON.parse(JSON.stringify(caseNamed('r1_schedule_with_callable_passes')));
  (badType.bond.call_schedule as Json[])[0].type = 'PAR';
  expect(() => securityOf(BASE_BOND, badType)).toThrow(/unknown CallTypeProto PAR/);

  const inherited: Case = JSON.parse(JSON.stringify(caseNamed('r1_schedule_with_callable_passes')));
  (inherited.bond.call_schedule as Json[])[0].type = 'toString';
  expect(() => securityOf(BASE_BOND, inherited)).toThrow(/unknown CallTypeProto toString/);

  const badCaseKey = { ...caseNamed('callable_no_schedule'), is_lnk: true } as Case;
  expect(() => securityOf(BASE_BOND, badCaseKey)).toThrow(/unknown key 'is_lnk'/);
});

// ---------- metrics 1-4: every case returns exactly its expected paths ----------

test.each(CASES.map((c) => [c.name, c] as const))('%s returns its expected paths', (_name, c) => {
  const paths = validate(securityOf(BASE_BOND, c)).map((v) => v.getField()).sort();
  expect(paths).toEqual([...c.expected].sort());
});

// ---------- guardrails 1 and 2: the typed input error ----------

test('requireValid throws the typed input error on a MAKE_WHOLE with no spread', () => {
  let caught: unknown;
  try {
    requireValid(securityNamed('r4_make_whole_without_spread_fails'));
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(ModelValidationError);
  expect((caught as ModelValidationError).violations[0].getField())
    .toBe('bond_details.call_schedule[0].make_whole_spread_bps');
});

test('requireValid accepts a callable bond with only call_date', () => {
  expect(() => requireValid(securityNamed('callable_only_call_date'))).not.toThrow();
});
