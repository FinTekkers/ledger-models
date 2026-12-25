package common.models.transaction;

import common.models.errors.ModelValidationException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** LM-690: the Pub 550 premium rule, shared per contract with the remainder on the last. Same cases in JS. */
class PremiumBasisAdjustmentTest {

    private static void assertDecimal(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), actual.toPlainString());
    }

    /** Metric 5: 425.00 over 3 contracts is 141.66, 141.66, 141.68. */
    @Test
    void allocatePremium_remainderOnTheLastContract() {
        List<BigDecimal> shares = PremiumBasisAdjustment.allocatePremium(new BigDecimal("425.00"), 3);
        assertEquals(3, shares.size());
        assertDecimal("141.66", shares.get(0));
        assertDecimal("141.66", shares.get(1));
        assertDecimal("141.68", shares.get(2));
    }

    /** Metric 5: closing 2 then 1 gives 283.32 then 141.68, summing to the 425.00 premium. */
    @Test
    void eventsInOrder_lastEventGetsTheRemainder_andTheTotalIsKept() {
        BigDecimal first = PremiumBasisAdjustment.premiumBasisAdjustment(true, new BigDecimal("425.00"), 3, 0, 2);
        BigDecimal last = PremiumBasisAdjustment.premiumBasisAdjustment(true, new BigDecimal("425.00"), 3, 2, 1);
        assertDecimal("283.32", first);
        assertDecimal("141.68", last);
        assertDecimal("425.00", first.add(last));
    }

    /** Metric 5: 2 of 3 calls written at 1.42 (426.00 for the lot) give +284; a put the same with its sign. */
    @Test
    void signFollowsTheOptionKind() {
        assertDecimal("284", PremiumBasisAdjustment.premiumBasisAdjustment(true, new BigDecimal("426.00"), 3, 0, 2));
        assertDecimal("-284", PremiumBasisAdjustment.premiumBasisAdjustment(false, new BigDecimal("426.00"), 3, 0, 2));
    }

    @Test
    void badInputs_raiseTheTypedInputErrorNamingTheField() {
        Object[][] cases = {
                {null, 3, 0, 1, PremiumBasisAdjustment.PREMIUM},
                {"-1", 3, 0, 1, PremiumBasisAdjustment.PREMIUM},
                {"426", 0, 0, 1, PremiumBasisAdjustment.CONTRACTS},
                {"426", 3, -1, 1, PremiumBasisAdjustment.CLOSED_BEFORE},
                {"426", 3, 0, 0, PremiumBasisAdjustment.CLOSING},
                {"426", 3, 2, 2, PremiumBasisAdjustment.CLOSING},
        };
        for (Object[] c : cases) {
            BigDecimal premium = c[0] == null ? null : new BigDecimal((String) c[0]);
            ModelValidationException e = assertThrows(ModelValidationException.class,
                    () -> PremiumBasisAdjustment.premiumBasisAdjustment(true, premium, (int) c[1], (int) c[2], (int) c[3]));
            assertEquals(c[4], e.getField());
        }
    }
}
