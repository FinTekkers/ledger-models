import type { Decimal } from 'decimal.js';
import type Security from '../security/security';
import Transaction from './transaction';
/**
 * Builds the two legs of an option exercise or assignment (LM-690; see
 * docs/adr/option_events_and_position_effect.md), the JS twin of Java's
 * ExerciseChildren.
 *
 * The parent is an OPTION_EXERCISE or OPTION_ASSIGNMENT on the option, built
 * with `new Transaction(proto)` and no children. Its quantity is the number
 * of contracts in the event. buildExerciseChildren adds, directly on the
 * parent and in this order:
 * - the stock leg: `underlying` at the strike, quantity = contracts x
 *   multiplier, BUY for an exercised call or an assigned put and SELL for an
 *   exercised put or an assigned call. Its premium_basis_adjustment comes
 *   from premiumBasisAdjustment; this module does no premium maths. The
 *   stock leg has no children.
 * - the cash leg: strike x shares in `cashSecurity`, WITHDRAWAL when the stock
 *   leg is a BUY and DEPOSIT when it is a SELL, built as every cash child is.
 * Both legs copy the parent's portfolio, dates, as_of, trade name, status,
 * settlement status and strategy. The parent closes the option itself, so the
 * option leg's own gain is zero. Fees are not touched: an exercise or
 * assignment fee stays its own FEE transaction.
 *
 * The premium is an input because services own the lots: `lotPremium` is the
 * opening lot's premium in dollars (price x multiplier x contracts),
 * `lotContracts` the contracts it opened with, and `closedBefore` how many of
 * them earlier events already closed.
 *
 * Every refusal is a ModelValidationError, raised before the parent changes.
 * Returns `parent`.
 */
export declare function buildExerciseChildren(parent: Transaction, underlying: Security, lotPremium: Decimal, lotContracts: number, closedBefore: number, cashSecurity: Security): Transaction;
