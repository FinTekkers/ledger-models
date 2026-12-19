import Decimal from 'decimal.js';
import { ModelValidationError, violation } from '../errors';

/** Decimal places of the result. Same in Java, Python and Rust; see docs/adr/principal_paydown_pattern.md. */
const SCALE = 12;

// Local constructor: wide enough that the product stays exact before the one
// 12-place rounding. The global Decimal settings are never touched.
const LocalDecimal = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_EVEN });

export const CURRENT_FACE = 'current_face';
export const OLD_FACTOR = 'old_factor';
export const NEW_FACTOR = 'new_factor';

/**
 * Face returned when a security's factor drops from oldFactor to newFactor.
 *
 * amount = currentFace × (oldFactor − newFactor) / oldFactor, i.e.
 * currentFace × (1 − newFactor / oldFactor). The product is exact; the one
 * division is rounded to 12 decimal places half-even. The one place this
 * formula lives; services call it.
 *
 * Throws ModelValidationError naming current_face, old_factor or new_factor
 * when an input is null or undefined, oldFactor <= 0, newFactor < 0 or
 * newFactor > oldFactor. Nothing is defaulted.
 */
export function principalPaydownAmount(
    currentFace: Decimal | null | undefined,
    oldFactor: Decimal | null | undefined,
    newFactor: Decimal | null | undefined,
): Decimal {
    if (currentFace == null) throw unset(CURRENT_FACE);
    if (oldFactor == null) throw unset(OLD_FACTOR);
    if (newFactor == null) throw unset(NEW_FACTOR);
    if (!oldFactor.greaterThan(0)) {
        throw invalid(OLD_FACTOR, `old_factor must be greater than 0, got ${oldFactor.toFixed()}`);
    }
    if (newFactor.lessThan(0)) {
        throw invalid(NEW_FACTOR, `new_factor must not be negative, got ${newFactor.toFixed()}`);
    }
    if (newFactor.greaterThan(oldFactor)) {
        throw invalid(NEW_FACTOR, `new_factor ${newFactor.toFixed()} is greater than old_factor ${oldFactor.toFixed()}`);
    }

    const returned = new LocalDecimal(currentFace).times(new LocalDecimal(oldFactor).minus(newFactor));
    return returned.dividedBy(oldFactor).toDecimalPlaces(SCALE, Decimal.ROUND_HALF_EVEN);
}

function unset(field: string): ModelValidationError {
    return invalid(field, `${field} is required but unset`);
}

function invalid(field: string, message: string): ModelValidationError {
    return new ModelValidationError([violation(field, undefined, message)]);
}
