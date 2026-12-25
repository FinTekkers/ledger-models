import { Decimal } from 'decimal.js';
import { OptionDetailsProto } from '../../../fintekkers/models/security/security_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { ModelValidationError, violation } from '../errors';
import { LocalDate } from '../utils/date';
import { compareDecimals, decodeDecimal, fromDecimalJs, isUnsetDecimal, withField, type CompactDecimal } from '../utils/decimal';
import { EXPIRY_DATE, OPTION_TYPE, STRIKE } from './option_rules';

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
export const RAW_CLOSE = 'raw_close';

/** The direction of the lot being expired. */
export enum LotDirection {
    LONG = 'LONG',
    SHORT = 'SHORT',
}

/** What happened to the lot at expiry. */
export enum OptionExpiryState {
    EVENT_RECORDED = 'EVENT_RECORDED',
    OUT_OF_THE_MONEY = 'OUT_OF_THE_MONEY',
    IN_THE_MONEY = 'IN_THE_MONEY',
    CLOSE_MISSING = 'CLOSE_MISSING',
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
export function classify(details: OptionDetailsProto, direction: LotDirection,
                         rawClose: Decimal | null | undefined, eventRecorded: boolean): OptionExpiryResult {
    void direction;
    const close = closeOf(rawClose);
    const optionType = details.getOptionType();
    if (optionType !== OptionDetailsProto.OptionType.CALL && optionType !== OptionDetailsProto.OptionType.PUT) {
        throw invalid(OPTION_TYPE, 'option_type must be CALL or PUT');
    }
    const strike = strikeOf(details);
    const expiryDate = expiryDateOf(details);

    if (eventRecorded) return { state: OptionExpiryState.EVENT_RECORDED, expiryDate };
    if (close === undefined) return { state: OptionExpiryState.CLOSE_MISSING, expiryDate };
    const cmp = compareDecimals(close, strike);
    const inTheMoney = optionType === OptionDetailsProto.OptionType.CALL ? cmp > 0 : cmp < 0;
    return { state: inTheMoney ? OptionExpiryState.IN_THE_MONEY : OptionExpiryState.OUT_OF_THE_MONEY, expiryDate };
}

function closeOf(rawClose: Decimal | null | undefined): CompactDecimal | undefined {
    if (rawClose === null || rawClose === undefined) return undefined;
    if (!Decimal.isDecimal(rawClose)) {
        throw invalid(RAW_CLOSE, `raw_close must be a decimal.js Decimal, never a ${typeof rawClose}`);
    }
    return withField(RAW_CLOSE, () => fromDecimalJs(rawClose));
}

function strikeOf(details: OptionDetailsProto): CompactDecimal {
    const raw = details.getStrike();
    if (!raw || isUnsetDecimal(raw)) throw invalid(STRIKE, 'strike is required');
    try {
        return decodeDecimal(raw);
    } catch (e) {
        if (e instanceof ModelValidationError) throw invalid(STRIKE, 'strike is not a valid decimal');
        throw e;
    }
}

/** The expiry date; a year outside 1-9999 or a day that does not exist is invalid, as in Java. */
function expiryDateOf(details: OptionDetailsProto): LocalDate {
    const p = details.getExpiryDate();
    if (!p) throw invalid(EXPIRY_DATE, 'expiry_date is required');
    const year = p.getYear();
    const month = p.getMonth();
    const day = p.getDay();
    // setUTCFullYear rolls an invalid month or day over; a roll means invalid.
    const d = new Date(0);
    d.setUTCFullYear(year, month - 1, day);
    if (year < 1 || year > 9999 || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
        throw invalid(EXPIRY_DATE, 'expiry_date is not a valid date');
    }
    return new LocalDate(new LocalDateProto().setYear(year).setMonth(month).setDay(day));
}

function invalid(field: string, message: string): ModelValidationError {
    return new ModelValidationError([violation(field, undefined, message)]);
}
