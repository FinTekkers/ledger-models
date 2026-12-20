/**
 * CPR to PSA for an agency MBS pool's history (LM-590). Same rule in Java /
 * Rust / Python / JS-TS, driven by one golden fixture
 * (test-fixtures/prepayment/cpr-to-psa.json). See
 * docs/adr/mbs_pool_history_and_prepayment.md and the
 * PrepaymentAssumptionProto comment in product_inputs.proto (the spec).
 *
 *     PSA = 100 × avgCPR / (6 × min(WALA, 30) / 30)
 *
 * avgCPR is the mean cpr (a percentage, 6 = 6% CPR) of the latest 3 months by
 * month; WALA is the latest month's wala. Only the latest WALA is used. The
 * result is rounded to 6 decimal places, half-even, from exact integer
 * arithmetic (500 × ΣCPR / (3 × min(WALA, 30))), so every language gives the
 * same digits; trailing zeros are dropped (100, not 100.000000).
 *
 * A pure helper: the builder (forSecurity) never calls it. Callers derive the
 * speed first and pass it in.
 */

import type { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import type { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import {
  type PoolMonthProto, PrepaymentAssumptionProto, PrepaymentConventionProto, PrepaymentSourceProto,
} from '../../../fintekkers/requests/valuation/product_inputs_pb';
import { ModelValidationError, violation } from '../errors';
import { type CompactDecimal, decodeDecimal, encodeDecimal, isUnsetDecimal, toCanonicalString } from '../utils/decimal';

/** The field every cprToPsa error names. */
export const FIELD = 'history';

const MONTHS = 3;
const RAMP_MONTHS = 30;
const PLACES = 6;

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);

/**
 * The PSA speed (100 = 100% PSA) of the latest 3 months of `history`, in any
 * order. Throws ModelValidationError on `history` for fewer than 3 months, a
 * month with no month, a duplicate month, a missing, malformed or negative cpr
 * in the latest 3, or a latest wala of 0 or less.
 */
export function cprToPsa(history: ReadonlyArray<PoolMonthProto>): DecimalValueProto {
  if (history.length < MONTHS) {
    throw bad(`cprToPsa needs at least ${MONTHS} months of history, got ${history.length}`);
  }
  const keyed: Array<[number, PoolMonthProto]> = [];
  const seen = new Set<number>();
  for (const month of history) {
    const d = month.getMonth();
    if (!d) throw bad('every history month needs its month');
    const k = key(d);
    if (seen.has(k)) throw bad(`duplicate history month ${iso(d)}`);
    seen.add(k);
    keyed.push([k, month]);
  }
  keyed.sort((a, b) => b[0] - a[0]);
  const latest = keyed.slice(0, MONTHS).map(([, m]) => m);
  const cprs: CompactDecimal[] = [];
  for (const month of latest) {
    const when = iso(month.getMonth()!);
    const raw = month.getCpr();
    if (!raw || isUnsetDecimal(raw)) throw bad(`history month ${when} has no cpr`);
    let cpr: CompactDecimal;
    try {
      cpr = decodeDecimal(raw);
    } catch (e) {
      throw bad(`history month ${when} has a malformed cpr: ${(e as Error).message}`);
    }
    if (cpr.unscaled < ZERO) throw bad(`history month ${when} has a negative cpr ${toCanonicalString(cpr)}`);
    cprs.push(cpr);
  }
  const wala = latest[0].getWala();
  if (wala <= 0) throw bad(`the latest history month needs a wala above 0, got ${wala}`);
  return encodeDecimal(psa(cprs, Math.min(wala, RAMP_MONTHS)));
}

/**
 * {PSA, cprToPsa(history), DERIVED}: the prepayment assumption to pass to
 * forSecurity's mbs argument. Throws as cprToPsa does.
 */
export function derivedPsa(history: ReadonlyArray<PoolMonthProto>): PrepaymentAssumptionProto {
  return new PrepaymentAssumptionProto()
    .setConvention(PrepaymentConventionProto.PSA)
    .setSpeed(cprToPsa(history))
    .setSource(PrepaymentSourceProto.DERIVED);
}

/** 500 × Σcprs / (3 × ramp), rounded half-even to PLACES, exact. */
function psa(cprs: ReadonlyArray<CompactDecimal>, ramp: number): CompactDecimal {
  const scale = Math.max(...cprs.map((c) => c.scale));
  let total = ZERO;
  for (const c of cprs) total += c.unscaled * TEN ** BigInt(scale - c.scale);
  const numerator = BigInt(500) * total * TEN ** BigInt(PLACES);
  const denominator = BigInt(MONTHS * ramp) * TEN ** BigInt(scale);
  let quotient = numerator / denominator;
  const twice = (numerator % denominator) * TWO;
  if (twice > denominator || (twice === denominator && quotient % TWO === ONE)) quotient += ONE;
  let places = PLACES;
  while (places > 0 && quotient % TEN === ZERO) {
    quotient /= TEN;
    places -= 1;
  }
  return { unscaled: quotient, scale: places };
}

function key(d: LocalDateProto): number {
  return d.getYear() * 10000 + d.getMonth() * 100 + d.getDay();
}

function iso(d: LocalDateProto): string {
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  return `${pad(d.getYear(), 4)}-${pad(d.getMonth(), 2)}-${pad(d.getDay(), 2)}`;
}

function bad(message: string): ModelValidationError {
  return new ModelValidationError([violation(FIELD, undefined, message)]);
}
