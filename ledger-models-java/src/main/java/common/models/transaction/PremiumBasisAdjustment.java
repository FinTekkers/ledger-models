package common.models.transaction;

import common.models.errors.ModelValidationException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/***
 * The IRS Pub 550 premium rule for an option exercise or assignment (LM-690). The one place this rule lives in
 * Java; {@link ExerciseChildren} calls it to set {@code premium_basis_adjustment} (tag 33) on the stock leg, and
 * no other code recomputes it. JS has the same rule in {@code premium_basis_adjustment.ts}.
 *
 * Rule (see docs/adr/option_events_and_position_effect.md):
 *   - the sign comes from the option kind: a call gives +premium, a put gives -premium. So a long call adds the
 *     premium to the stock's cost, a long put takes it from the proceeds, a written call adds it to the proceeds
 *     and a written put takes it from the cost;
 *   - the lot's premium is shared per contract, each share truncated to cents, the remainder on the last
 *     contract: 425.00 over 3 is 141.66, 141.66, 141.68;
 *   - contracts close in order, so an event closing {@code closing} contracts after {@code closedBefore} gets the
 *     sum of those shares. 426.00 over 3, closing 2 of them first, gives 284.00.
 *   - a null premium, a negative premium, contracts <= 0, closing <= 0, closedBefore < 0 or
 *     closedBefore + closing > contracts throws {@link ModelValidationException} naming premium, contracts,
 *     closed_before or closing. Nothing is defaulted.
 *
 * Compare results with compareTo(): 284.00 and 284 are not equals().
 */
public final class PremiumBasisAdjustment {
    static final int SCALE = 2;

    public static final String PREMIUM = "premium";
    public static final String CONTRACTS = "contracts";
    public static final String CLOSED_BEFORE = "closed_before";
    public static final String CLOSING = "closing";

    private PremiumBasisAdjustment() {}

    /**
     * The premium shared per contract: each share is {@code totalPremium / contracts} truncated to cents, and
     * the last is the total less the others, so the shares sum to the total exactly.
     *
     * @param totalPremium the lot's premium in dollars (price x multiplier x contracts), >= 0
     * @param contracts    the contracts in the lot, > 0
     */
    public static List<BigDecimal> allocatePremium(BigDecimal totalPremium, int contracts) {
        if (totalPremium == null) throw invalid(PREMIUM, "premium is required but unset");
        if (totalPremium.signum() < 0) {
            throw invalid(PREMIUM, "premium must not be negative, got " + totalPremium.toPlainString());
        }
        if (contracts <= 0) throw invalid(CONTRACTS, "contracts must be greater than 0, got " + contracts);

        BigDecimal share = totalPremium.divide(BigDecimal.valueOf(contracts), SCALE, RoundingMode.DOWN);
        List<BigDecimal> shares = new ArrayList<>(Collections.nCopies(contracts - 1, share));
        shares.add(totalPremium.subtract(share.multiply(BigDecimal.valueOf(contracts - 1))));
        return shares;
    }

    /**
     * The signed {@code premium_basis_adjustment} for an event that closes {@code closing} contracts of a lot,
     * after {@code closedBefore} of them were closed by earlier events: the sum of those contracts' shares from
     * {@link #allocatePremium}, positive for a call and negative for a put.
     *
     * @param isCall       true for a call, false for a put
     * @param lotPremium   the opening lot's premium in dollars (price x multiplier x contracts), >= 0
     * @param lotContracts the contracts the lot opened with, > 0
     * @param closedBefore the lot's contracts closed before this event, >= 0
     * @param closing      the contracts this event closes, > 0
     */
    public static BigDecimal premiumBasisAdjustment(boolean isCall, BigDecimal lotPremium, int lotContracts,
                                                    int closedBefore, int closing) {
        List<BigDecimal> shares = allocatePremium(lotPremium, lotContracts);
        if (closedBefore < 0) throw invalid(CLOSED_BEFORE, "closed_before must not be negative, got " + closedBefore);
        if (closing <= 0) throw invalid(CLOSING, "closing must be greater than 0, got " + closing);
        if ((long) closedBefore + closing > lotContracts) {
            throw invalid(CLOSING, "closing " + closing + " after " + closedBefore + " closed is more than the lot's "
                    + lotContracts + " contracts");
        }

        BigDecimal premium = BigDecimal.ZERO;
        for (BigDecimal share : shares.subList(closedBefore, closedBefore + closing)) {
            premium = premium.add(share);
        }
        return isCall ? premium : premium.negate();
    }

    private static ModelValidationException invalid(String field, String message) {
        return new ModelValidationException(List.of(ModelValidationException.violation(field, null, message)));
    }
}
