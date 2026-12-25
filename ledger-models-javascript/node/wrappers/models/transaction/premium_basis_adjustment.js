"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.premiumBasisAdjustment = exports.allocatePremium = exports.CLOSING = exports.CLOSED_BEFORE = exports.CONTRACTS = exports.PREMIUM = void 0;
const decimal_js_1 = __importDefault(require("decimal.js"));
const errors_1 = require("../errors");
/** Decimal places of each per-contract share: cents. Same in Java; see docs/adr/option_events_and_position_effect.md. */
const SCALE = 2;
// Local constructor: wide enough that sums and products stay exact. The
// global Decimal settings are never touched.
const LocalDecimal = decimal_js_1.default.clone({ precision: 60 });
exports.PREMIUM = 'premium';
exports.CONTRACTS = 'contracts';
exports.CLOSED_BEFORE = 'closed_before';
exports.CLOSING = 'closing';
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
function allocatePremium(totalPremium, contracts) {
    if (totalPremium == null)
        throw invalid(exports.PREMIUM, 'premium is required but unset');
    if (totalPremium.isNegative() && !totalPremium.isZero()) {
        throw invalid(exports.PREMIUM, `premium must not be negative, got ${totalPremium.toFixed()}`);
    }
    if (!Number.isInteger(contracts) || contracts <= 0) {
        throw invalid(exports.CONTRACTS, `contracts must be a whole number greater than 0, got ${contracts}`);
    }
    const total = new LocalDecimal(totalPremium);
    const share = total.dividedBy(contracts).toDecimalPlaces(SCALE, decimal_js_1.default.ROUND_DOWN);
    const shares = Array.from({ length: contracts - 1 }, () => new decimal_js_1.default(share));
    shares.push(new decimal_js_1.default(total.minus(share.times(contracts - 1))));
    return shares;
}
exports.allocatePremium = allocatePremium;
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
function premiumBasisAdjustment(isCall, lotPremium, lotContracts, closedBefore, closing) {
    const shares = allocatePremium(lotPremium, lotContracts);
    if (!Number.isInteger(closedBefore) || closedBefore < 0) {
        throw invalid(exports.CLOSED_BEFORE, `closed_before must be a whole number, not negative, got ${closedBefore}`);
    }
    if (!Number.isInteger(closing) || closing <= 0) {
        throw invalid(exports.CLOSING, `closing must be a whole number greater than 0, got ${closing}`);
    }
    if (closedBefore + closing > lotContracts) {
        throw invalid(exports.CLOSING, `closing ${closing} after ${closedBefore} closed is more than the lot's `
            + `${lotContracts} contracts`);
    }
    const premium = shares.slice(closedBefore, closedBefore + closing)
        .reduce((sum, s) => sum.plus(s), new LocalDecimal(0));
    // A zero premium stays 0, never -0.
    return new decimal_js_1.default(isCall || premium.isZero() ? premium : premium.negated());
}
exports.premiumBasisAdjustment = premiumBasisAdjustment;
function invalid(field, message) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, undefined, message)]);
}
//# sourceMappingURL=premium_basis_adjustment.js.map