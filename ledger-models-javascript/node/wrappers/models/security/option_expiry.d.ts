import { Decimal } from 'decimal.js';
import { OptionDetailsProto } from '../../../fintekkers/models/security/security_pb';
import { LocalDate } from '../utils/date';
/**
 * Option expiry rule (LM-687, docs/adr/option_contract.md "Expiry states"):
 * JS counterpart of Java's OptionExpiry, the same in all four languages
 * (test-fixtures/golden/lm-687.json). What happened to an option lot on its
 * expiry_date, checked in this order:
 *
 * 1. `eventRecorded`: an expiry, exercise or assignment is already booked, so
 *    EVENT_RECORDED whatever the close.
 * 2. No close: CLOSE_MISSING. Never a result computed from 0 or from an
 *    earlier close.
 * 3. A CALL with close > strike, or a PUT with close < strike: IN_THE_MONEY.
 * 4. Anything else, including close = strike (at the money): OUT_OF_THE_MONEY.
 *
 * Close and strike are compared as exact decimals (BigInt maths on the
 * unscaled values, so 100 equals 100.00); a JS `number` close is refused.
 * Every result carries the option's expiry_date as a calendar `LocalDate`,
 * never a `Date`, so no time zone can shift it.
 *
 * Pure: it reads no store, calls no service and reads no clock. LM-684 reuses
 * it for short lots.
 */
/** Field path named when the close is not a decimal.js `Decimal`. */
export declare const RAW_CLOSE = "raw_close";
/** The direction of the lot being expired. */
export declare enum LotDirection {
    LONG = "LONG",
    SHORT = "SHORT"
}
/** What happened to the lot at expiry. */
export declare enum OptionExpiryState {
    EVENT_RECORDED = "EVENT_RECORDED",
    OUT_OF_THE_MONEY = "OUT_OF_THE_MONEY",
    IN_THE_MONEY = "IN_THE_MONEY",
    CLOSE_MISSING = "CLOSE_MISSING"
}
/** The state and the option's expiry_date. */
export interface OptionExpiryResult {
    state: OptionExpiryState;
    expiryDate: LocalDate;
}
/**
 * Classifies an option lot at expiry.
 *
 * `direction` does not change the state today; it is required so LM-684 calls
 * this same rule for short lots. `rawClose` is the underlier's raw traded
 * close on expiry_date (never an adjusted close), or null / undefined when
 * there is none. `eventRecorded` is true when an expiry, exercise or
 * assignment is recorded for the lot; the caller decides it from stored
 * transactions.
 *
 * Throws ModelValidationError naming the field when option_type, strike or
 * expiry_date is missing or invalid, or when rawClose is not a `Decimal`.
 */
export declare function classify(details: OptionDetailsProto, direction: LotDirection, rawClose: Decimal | null | undefined, eventRecorded: boolean): OptionExpiryResult;
