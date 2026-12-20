package common.models.transaction;

import common.models.errors.InvalidFieldException;

import java.math.BigDecimal;
import java.math.RoundingMode;

/***
 * The face returned by a principal paydown when a security's factor drops from oldFactor to newFactor.
 * The one place this formula lives; services call it, never copy it.
 *
 * Rule (identical in Java, Python, Rust and JS; see docs/adr/principal_paydown_pattern.md and
 * ledger-models-protos/fixtures/principal_paydown_golden_cases.json):
 *   - amount = currentFace × (oldFactor − newFactor) / oldFactor, i.e. currentFace × (1 − newFactor / oldFactor);
 *   - the product is exact; the one division is rounded to 12 decimal places, HALF_EVEN, then trailing zeros
 *     are stripped;
 *   - a null input, oldFactor <= 0, newFactor < 0 or newFactor > oldFactor throws InvalidFieldException naming
 *     current_face, old_factor or new_factor. Nothing is defaulted.
 *
 * The result comes from stripTrailingZeros(), so 1500000 can print as 1.5E+6 with toString(). Compare with
 * compareTo() or print with toPlainString().
 */
public final class PrincipalPaydown {
    static final int SCALE = 12;

    public static final String CURRENT_FACE = "current_face";
    public static final String OLD_FACTOR = "old_factor";
    public static final String NEW_FACTOR = "new_factor";

    private PrincipalPaydown() {}

    /**
     * @param currentFace face held before the paydown (original face × oldFactor)
     * @param oldFactor   factor before the paydown, > 0
     * @param newFactor   factor after the paydown, 0 <= newFactor <= oldFactor
     */
    public static BigDecimal amount(BigDecimal currentFace, BigDecimal oldFactor, BigDecimal newFactor) {
        if (currentFace == null) throw InvalidFieldException.unset(CURRENT_FACE);
        if (oldFactor == null) throw InvalidFieldException.unset(OLD_FACTOR);
        if (newFactor == null) throw InvalidFieldException.unset(NEW_FACTOR);
        if (oldFactor.signum() <= 0)
            throw new InvalidFieldException(OLD_FACTOR, "old_factor must be greater than 0, got " + oldFactor.toPlainString());
        if (newFactor.signum() < 0)
            throw new InvalidFieldException(NEW_FACTOR, "new_factor must not be negative, got " + newFactor.toPlainString());
        if (newFactor.compareTo(oldFactor) > 0)
            throw new InvalidFieldException(NEW_FACTOR, "new_factor " + newFactor.toPlainString()
                    + " is greater than old_factor " + oldFactor.toPlainString());

        BigDecimal returned = currentFace.multiply(oldFactor.subtract(newFactor));
        return returned.divide(oldFactor, SCALE, RoundingMode.HALF_EVEN).stripTrailingZeros();
    }
}
