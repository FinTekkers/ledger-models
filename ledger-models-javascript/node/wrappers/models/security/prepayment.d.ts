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
import { type PoolMonthProto, PrepaymentAssumptionProto } from '../../../fintekkers/requests/valuation/product_inputs_pb';
/** The field every cprToPsa error names. */
export declare const FIELD = "history";
/**
 * The PSA speed (100 = 100% PSA) of the latest 3 months of `history`, in any
 * order. Throws ModelValidationError on `history` for fewer than 3 months, a
 * month with no month, a duplicate month, a missing, malformed or negative cpr
 * in the latest 3, or a latest wala of 0 or less.
 */
export declare function cprToPsa(history: ReadonlyArray<PoolMonthProto>): DecimalValueProto;
/**
 * {PSA, cprToPsa(history), DERIVED}: the prepayment assumption to pass to
 * forSecurity's mbs argument. Throws as cprToPsa does.
 */
export declare function derivedPsa(history: ReadonlyArray<PoolMonthProto>): PrepaymentAssumptionProto;
