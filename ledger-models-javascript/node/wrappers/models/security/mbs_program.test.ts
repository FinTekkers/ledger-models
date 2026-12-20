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
import * as fs from 'fs';
import * as path from 'path';
import {
  MbsProgramProto,
  SecurityMetricTypeProto,
  DayCountConventionProto,
  conventionFor,
  conventionForSecurity,
  parseMbsProgramConventions,
  shippedMbsProgramConventions,
  defaultDayCountFor,
} from '../../../../index';
import MortgageBackedSecurity from './MortgageBackedSecurity';
import { ModelValidationError } from '../errors';
import { AgencyProto } from '../../../fintekkers/models/security/bond/agency_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { MbsExtensionProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';

const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');

function readJson(file: string): any {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

const PROGRAMS = MbsProgramProto as unknown as Record<string, MbsProgramProto>;
const CONVENTIONS = DayCountConventionProto as unknown as Record<string, DayCountConventionProto>;

function mbs(ext: MbsExtensionProto): SecurityProto {
  return new SecurityProto().setProductType(ProductTypeProto.MORTGAGE_BACKED).setMbsExtension(ext);
}

function row(delay: unknown, dayCount = 'THIRTY_360_US'): Record<string, unknown> {
  return { payment_delay_days: delay, record_date_rule: 'LAST_BUSINESS_DAY_PRIOR_MONTH', day_count: dayCount };
}

function expectInputError(lookup: () => unknown, field: string): void {
  let thrown: unknown;
  try {
    lookup();
  } catch (e) {
    thrown = e;
  }
  expect(thrown).toBeInstanceOf(ModelValidationError);
  expect((thrown as ModelValidationError).field).toBe(field);
}

// ---------- metric 2: delays, record rule and 30/360 for all five ----------

test.each([
  ['UMBS', 55], ['FNMA', 55], ['FHLMC_GOLD', 45], ['GNMA_I', 45], ['GNMA_II', 50],
])('%s has delay %d, the record rule and 30/360', (program, delay) => {
  const c = conventionFor(PROGRAMS[program as string]);
  expect(c.paymentDelayDays).toBe(delay);
  expect(c.recordDateRule).toBe('LAST_BUSINESS_DAY_PRIOR_MONTH');
  expect(c.dayCount).toBe(DayCountConventionProto.THIRTY_360_US);
});

test('the shipped table matches the golden cases', () => {
  const cases: Array<Record<string, any>> = readJson(path.join(PROTOS, 'fixtures/mbs_program_cases.json')).cases;
  expect(cases).toHaveLength(5);
  for (const c of cases) {
    expect(conventionFor(PROGRAMS[c.program])).toEqual({
      paymentDelayDays: c.payment_delay_days,
      recordDateRule: c.record_date_rule,
      dayCount: CONVENTIONS[c.day_count],
    });
  }
});

test('every program has a row and there are exactly five', () => {
  const table = shippedMbsProgramConventions();
  for (const name of Object.keys(PROGRAMS).filter((n) => n !== 'UNKNOWN_MBS_PROGRAM')) {
    expect(table.has(PROGRAMS[name])).toBe(true);
  }
  expect(table.size).toBe(5);
  expect(() => (table as Map<MbsProgramProto, unknown>).delete(MbsProgramProto.UMBS)).toThrow(TypeError);
});

// ---------- metric 3: MORTGAGE_BACKED default day count ----------

test('MORTGAGE_BACKED defaults to 30/360 and agrees with every row', () => {
  expect(readJson(path.join(PROTOS, 'hierarchy.json')).default_day_count.MORTGAGE_BACKED).toBe('THIRTY_360_US');
  const generic = defaultDayCountFor(new SecurityProto().setProductType(ProductTypeProto.MORTGAGE_BACKED));
  expect(generic).toBe(DayCountConventionProto.THIRTY_360_US);
  for (const c of shippedMbsProgramConventions().values()) expect(c.dayCount).toBe(generic);
});

// ---------- metric 4: no program is the typed input error ----------

test('unset, UNKNOWN_MBS_PROGRAM and an unknown number raise the input error', () => {
  // Unset and an explicit UNKNOWN_MBS_PROGRAM are the same wire value in JS.
  expectInputError(() => conventionForSecurity(mbs(new MbsExtensionProto())), 'mbs_extension.program');
  expectInputError(
    () => conventionForSecurity(mbs(new MbsExtensionProto().setProgram(MbsProgramProto.UNKNOWN_MBS_PROGRAM))),
    'mbs_extension.program',
  );
  expectInputError(
    () => conventionForSecurity(mbs(new MbsExtensionProto().setProgram(99 as MbsProgramProto))),
    'mbs_extension.program',
  );
});

test.each([['GNMA', AgencyProto.GNMA], ['FNMA', AgencyProto.FNMA]])('agency %s is never a fallback', (_, agency) => {
  const security = mbs(new MbsExtensionProto().setAgency(agency));
  expectInputError(() => conventionForSecurity(security), 'mbs_extension.program');
  expectInputError(() => new MortgageBackedSecurity(security).getProgramConvention(), 'mbs_extension.program');
});

test('not an MBS raises the input error on mbs_extension', () => {
  expectInputError(() => conventionForSecurity(undefined), 'mbs_extension');
  const corp = new SecurityProto()
    .setProductType(ProductTypeProto.CORP_BOND)
    .setMbsExtension(new MbsExtensionProto().setProgram(MbsProgramProto.UMBS));
  expectInputError(() => conventionForSecurity(corp), 'mbs_extension');
  expectInputError(
    () => conventionForSecurity(new SecurityProto().setProductType(ProductTypeProto.MORTGAGE_BACKED)),
    'mbs_extension',
  );
});

// ---------- metric 5: names resolve, and the consumer round trip ----------

test('the POOL_* metrics and the programs resolve by name', () => {
  const metrics = SecurityMetricTypeProto as unknown as Record<string, number>;
  expect([metrics.POOL_FACTOR, metrics.POOL_WAC, metrics.POOL_WAM, metrics.POOL_WALA, metrics.POOL_CPR_1M])
    .toEqual([5, 6, 7, 8, 9]);
  expect({ ...PROGRAMS }).toEqual({
    UNKNOWN_MBS_PROGRAM: 0, UMBS: 1, FNMA: 2, FHLMC_GOLD: 3, GNMA_I: 4, GNMA_II: 5,
  });
});

test('GNMA_II round-trips through the wire', () => {
  const sent = mbs(new MbsExtensionProto().setAgency(AgencyProto.GNMA).setProgram(MbsProgramProto.GNMA_II));
  const received = SecurityProto.deserializeBinary(sent.serializeBinary());
  const c = conventionForSecurity(received);
  expect(c.paymentDelayDays).toBe(50);
  expect(c.dayCount).toBe(DayCountConventionProto.THIRTY_360_US);
  const wrapper = new MortgageBackedSecurity(received);
  expect(wrapper.getProgram()).toBe(MbsProgramProto.GNMA_II);
  expect(wrapper.getProgramConvention()).toBe(c);
});

// ---------- guardrails: data, not constants; a missing row ----------

test('the loader reads the table, not constants', () => {
  const table = parseMbsProgramConventions({ UMBS: row(99, 'ACT_360') });
  const c = conventionForSecurity(mbs(new MbsExtensionProto().setProgram(MbsProgramProto.UMBS)), table);
  expect(c.paymentDelayDays).toBe(99);
  expect(c.dayCount).toBe(DayCountConventionProto.ACT_360);
});

test('a missing row parses, then fails on lookup as an input error', () => {
  const table = parseMbsProgramConventions({
    UMBS: row(45), FNMA: row(45), FHLMC_GOLD: row(45), GNMA_I: row(45),
  });
  expect(table.size).toBe(4);
  expectInputError(
    () => conventionForSecurity(mbs(new MbsExtensionProto().setProgram(MbsProgramProto.GNMA_II)), table),
    'mbs_extension.program',
  );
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
  ['unknown rule', { UMBS: { ...row(55), record_date_rule: 'LAST_DAY' } }],
  ['extra field', { UMBS: { ...row(55), extra: 1 } }],
])('a broken table (%s) is a state error, not an input error', (_, section) => {
  let thrown: unknown;
  try {
    parseMbsProgramConventions(section);
  } catch (e) {
    thrown = e;
  }
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown).not.toBeInstanceOf(ModelValidationError);
});
