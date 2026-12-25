import Decimal from 'decimal.js';
import { ModelValidationError, violation } from '../errors';

/** Decimal places of each per-contract share: cents. Same in Java; see docs/adr/option_events_and_position_effect.md. */
const SCALE = 2;

// Local constructor: wide enough that sums and products stay exact. The
// global Decimal settings are never touched.
const LocalDecimal = Decimal.clone({ precision: 60 });

export const PREMIUM = 'premium';
export const CONTRACTS = 'contracts';
export const CLOSED_BEFORE = 'closed_before';
export const CLOSING = 'closing';

/**
 * The IRS Pub 550 premium rule for an option exercise or assignment (LM-690),
 * the JS twin of Java's PremiumBasisAdjustment. The one place this rule lives
 * in JS: buildExerciseChildren calls it to set premium_basis_adjustment
 * (tag 33) on the stock leg, and no other code recomputes it.
 *
 * - The sign comes from the option kind: a call gives +premium, a put gives
 *   -premium. A long call adds the premium to the stock's cost, a long put
 *   takes it from the proceeds, a written call adds it to the proceeds and a
 *   written put takes it from the cost.
 * - The lot's premium is shared per contract, each share truncated to cents,
 *   the remainder on the last contract: 425.00 over 3 is 141.66, 141.66,
 *   141.68.
 * - Contracts close in order, so an event closing `closing` contracts after
 *   `closedBefore` gets the sum of those shares. 426.00 over 3, closing 2
 *   first, gives 284.00.
 *
 * Throws ModelValidationError naming premium, contracts, closed_before or
 * closing when the premium is null, undefined or negative, contracts <= 0,
 * closing <= 0, closedBefore < 0 or closedBefore + closing > contracts.
 * Nothing is defaulted.
 */

/**
 * The premium shared per contract: each share is totalPremium / contracts
 * truncated to cents, and the last is the total less the others, so the
 * shares sum to the total exactly.
 */
export function allocatePremium(totalPremium: Decimal | null | undefined, contracts: number): Decimal[] {
    if (totalPremium == null) throw invalid(PREMIUM, 'premium is required but unset');
    if (totalPremium.isNegative() && !totalPremium.isZero()) {
        throw invalid(PREMIUM, `premium must not be negative, got ${totalPremium.toFixed()}`);
    }
    if (!Number.isInteger(contracts) || contracts <= 0) {
        throw invalid(CONTRACTS, `contracts must be a whole number greater than 0, got ${contracts}`);
    }

    const total = new LocalDecimal(totalPremium);
    const share = total.dividedBy(contracts).toDecimalPlaces(SCALE, Decimal.ROUND_DOWN);
    const shares: Decimal[] = Array.from({ length: contracts - 1 }, () => new Decimal(share));
    shares.push(new Decimal(total.minus(share.times(contracts - 1))));
    return shares;
}

/**
 * The signed premium_basis_adjustment for an event that closes `closing`
 * contracts of a lot, after `closedBefore` were closed by earlier events: the
 * sum of those contracts' shares from allocatePremium, positive for a call and
 * negative for a put.
 *
 * @param isCall       true for a call, false for a put
 * @param lotPremium   the opening lot's premium in dollars (price x multiplier x contracts), >= 0
 * @param lotContracts the contracts the lot opened with, > 0
 * @param closedBefore the lot's contracts closed before this event, >= 0
 * @param closing      the contracts this event closes, > 0
 */
export function premiumBasisAdjustment(
    isCall: boolean,
    lotPremium: Decimal | null | undefined,
    lotContracts: number,
    closedBefore: number,
    closing: number,
): Decimal {
    const shares = allocatePremium(lotPremium, lotContracts);
    if (!Number.isInteger(closedBefore) || closedBefore < 0) {
        throw invalid(CLOSED_BEFORE, `closed_before must be a whole number, not negative, got ${closedBefore}`);
    }
    if (!Number.isInteger(closing) || closing <= 0) {
        throw invalid(CLOSING, `closing must be a whole number greater than 0, got ${closing}`);
    }
    if (closedBefore + closing > lotContracts) {
        throw invalid(CLOSING, `closing ${closing} after ${closedBefore} closed is more than the lot's `
            + `${lotContracts} contracts`);
    }

    const premium = shares.slice(closedBefore, closedBefore + closing)
        .reduce((sum, s) => sum.plus(s), new LocalDecimal(0));
    // A zero premium stays 0, never -0.
    return new Decimal(isCall || premium.isZero() ? premium : premium.negated());
}

function invalid(field: string, message: string): ModelValidationError {
    return new ModelValidationError([violation(field, undefined, message)]);
}
