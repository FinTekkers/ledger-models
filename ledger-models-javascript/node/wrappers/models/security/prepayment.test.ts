/**
 * LM-590: cprToPsa and derivedPsa, driven by the shared golden fixture
 * test-fixtures/prepayment/cpr-to-psa.json. Parity with Java PrepaymentTest,
 * Python test_prepayment.py and Rust prepayment_test.rs: every language runs
 * every case. Expected values are the fixture's.
 */
import * as fs from 'fs';
import * as path from 'path';

import { cprToPsa, derivedPsa, FIELD } from './prepayment';
import { ModelValidationError } from '../errors';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import {
  PoolMonthProto, PrepaymentConventionProto, PrepaymentSourceProto,
} from '../../../fintekkers/requests/valuation/product_inputs_pb';
import { type CompactDecimal, decodeDecimal, encodeDecimal, parseDecimalString } from '../utils/decimal';

interface Month { month: string; factor: string; cpr?: string; wala: number }
interface Case { name: string; history: Month[]; psa?: string; error?: string }

const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/prepayment/cpr-to-psa.json');
const cases: Case[] = JSON.parse(fs.readFileSync(FIXTURE, 'utf-8')).cases;

const dec = (s: string) => encodeDecimal(parseDecimalString(s));

function history(c: Case): PoolMonthProto[] {
  return c.history.map((m) => {
    const [y, mo, d] = m.month.split('-').map(Number);
    const out = new PoolMonthProto()
      .setMonth(new LocalDateProto().setYear(y).setMonth(mo).setDay(d))
      .setFactor(dec(m.factor))
      .setWala(m.wala);
    if (m.cpr !== undefined) out.setCpr(dec(m.cpr));
    return out;
  });
}

/** Compared as decimals, not strings: 100 equals 100.000000. */
function sameValue(a: CompactDecimal, b: CompactDecimal): boolean {
  const scale = Math.max(a.scale, b.scale);
  const ten = BigInt(10);
  return a.unscaled * ten ** BigInt(scale - a.scale) === b.unscaled * ten ** BigInt(scale - b.scale);
}

test('every golden case runs, in one loop: none can be skipped', () => {
  let ran = 0;
  for (const c of cases) {
    expect([c.name, (c.psa === undefined) !== (c.error === undefined)]).toEqual([c.name, true]);
    if (c.psa !== undefined) {
      const got = decodeDecimal(cprToPsa(history(c)));
      expect([c.name, sameValue(got, parseDecimalString(c.psa))]).toEqual([c.name, true]);
    } else {
      let thrown: unknown;
      try {
        cprToPsa(history(c));
      } catch (e) {
        thrown = e;
      }
      expect(thrown).toBeInstanceOf(ModelValidationError);
      expect([c.name, (thrown as ModelValidationError).violations.map((v) => v.getField())]).toEqual([c.name, [c.error]]);
    }
    ran += 1;
  }
  expect(ran).toBe(cases.length);
  expect(ran).toBeGreaterThanOrEqual(10);
});

test('the result drops trailing zeros', () => {
  const out = cprToPsa(history(cases[0]));
  expect(out.serializeBinary()).toEqual(dec('100').serializeBinary());
  expect(out.getScale()).toBe(0);
});

test('derivedPsa is {PSA, speed, DERIVED}', () => {
  const out = derivedPsa(history(cases[0]));
  expect(out.getConvention()).toBe(PrepaymentConventionProto.PSA);
  expect(out.getSource()).toBe(PrepaymentSourceProto.DERIVED);
  expect(out.getSpeed()!.serializeBinary()).toEqual(dec('100').serializeBinary());
});

test('derivedPsa throws as cprToPsa does', () => {
  const c = cases.find((x) => x.error !== undefined)!;
  expect(() => derivedPsa(history(c))).toThrow(ModelValidationError);
  try {
    derivedPsa(history(c));
  } catch (e) {
    expect((e as ModelValidationError).field).toBe(FIELD);
  }
});
