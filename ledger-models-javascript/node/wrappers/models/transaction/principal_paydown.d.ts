import Decimal from 'decimal.js';
export declare const CURRENT_FACE = "current_face";
export declare const OLD_FACTOR = "old_factor";
export declare const NEW_FACTOR = "new_factor";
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
export declare function principalPaydownAmount(currentFace: Decimal | null | undefined, oldFactor: Decimal | null | undefined, newFactor: Decimal | null | undefined): Decimal;
