import type { Decimal } from 'decimal.js';
import { OptionDetailsProto } from '../../../fintekkers/models/security/security_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { ModelValidationError, violation } from '../errors';
import { contractMultiplier } from '../security/contract_multiplier';
import { isOption, OPTION_TYPE, STRIKE, UNDERLIER } from '../security/option_rules';
import type Security from '../security/security';
import { decodeDecimal, encodeDecimal, fromDecimalJs, isUnsetDecimal, toDecimalJs } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import { premiumBasisAdjustment } from './premium_basis_adjustment';
import Transaction, { addCashChild } from './transaction';
import { CHILD_TRANSACTIONS, QUANTITY, SECURITY, TRANSACTION_TYPE } from './transaction_rules';
import { TransactionType } from './transaction_type';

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
export function buildExerciseChildren(
    parent: Transaction,
    underlying: Security,
    lotPremium: Decimal,
    lotContracts: number,
    closedBefore: number,
    cashSecurity: Security,
): Transaction {
    const id = parent.getID();
    const type = parent.getTransactionType().proto;
    if (type !== TransactionTypeProto.OPTION_EXERCISE && type !== TransactionTypeProto.OPTION_ASSIGNMENT) {
        throw invalid(TRANSACTION_TYPE, id,
            `children are built only for OPTION_EXERCISE or OPTION_ASSIGNMENT, got ${TransactionTypeProto[type] ?? type}`);
    }
    if (parent.getChildrenTransactions().length > 0) {
        throw invalid(CHILD_TRANSACTIONS, id, `option event ${id} already has children`);
    }
    const option = parent.proto.getSecurity();
    if (!option || !isOption(option)) {
        throw invalid(SECURITY, id, 'an option event must be on an option security');
    }
    const details = option.getOptionDetails() ?? new OptionDetailsProto();
    const kind = details.getOptionType();
    if (kind !== OptionDetailsProto.OptionType.CALL && kind !== OptionDetailsProto.OptionType.PUT) {
        throw invalid(OPTION_TYPE, id, `option_type must be CALL or PUT, got ${kind}`);
    }
    const strike = strikeOf(details, id);
    const multiplier = contractMultiplier(option);
    const contracts = contractsOf(parent.getQuantity(), id);
    requireUnderlying(details, underlying, id);

    const isCall = kind === OptionDetailsProto.OptionType.CALL;
    const buysStock = (type === TransactionTypeProto.OPTION_EXERCISE) === isCall;
    const adjustment = premiumBasisAdjustment(isCall, lotPremium, lotContracts, closedBefore, contracts);
    const shares = multiplier.times(contracts);

    const tradeDate = parent.getTradeDate();
    const settlementDate = parent.getSettlementDate();
    if (!tradeDate) throw new Error('TradeDate is required to build an option event leg');
    if (!settlementDate) throw new Error('SettlementDate is required to build an option event leg');
    const stock = new Transaction({
        tradeDate,
        settlementDate,
        asOfDate: parent.getAsOf().toDateTime().toJSDate(),
        price: strike,
        security: underlying,
        transactionType: new TransactionType(buysStock ? TransactionTypeProto.BUY : TransactionTypeProto.SELL),
        portfolio: parent.getPortfolio(),
        quantity: shares,
    });
    stock.proto.setPositionStatus(parent.getPositionStatus());
    stock.proto.setSettlementStatus(parent.getSettlementStatus());
    const parentAllocation = parent.proto.getStrategyAllocation();
    if (parentAllocation) {
        stock.proto.setStrategyAllocation(parentAllocation.clone());
    } else {
        stock.proto.clearStrategyAllocation();
    }
    stock.proto.setTradeName(parent.getTradeName());
    stock.proto.setPremiumBasisAdjustment(encodeDecimal(fromDecimalJs(adjustment)));
    parent.addChildTransaction(stock);

    addCashChild(cashSecurity, parent,
        new TransactionType(buysStock ? TransactionTypeProto.WITHDRAWAL : TransactionTypeProto.DEPOSIT),
        strike.times(shares));
    return parent;
}

function strikeOf(details: OptionDetailsProto, id: UUID): Decimal {
    const raw = details.getStrike();
    if (!raw || isUnsetDecimal(raw)) {
        throw invalid(STRIKE, id, "strike is required to build an option event's legs");
    }
    let strike: Decimal;
    try {
        strike = toDecimalJs(decodeDecimal(raw));
    } catch (e) {
        if (e instanceof ModelValidationError) throw invalid(STRIKE, id, `strike is not a valid decimal: ${e.message}`);
        throw e;
    }
    if (strike.lte(0)) throw invalid(STRIKE, id, `strike must be positive, got ${strike.toFixed()}`);
    return strike;
}

/** The event's contracts: its quantity, a positive whole number. */
function contractsOf(quantity: Decimal, id: UUID): number {
    if (!quantity.isInteger() || quantity.lte(0) || quantity.gt(Number.MAX_SAFE_INTEGER)) {
        throw invalid(QUANTITY, id, `quantity must be a positive whole number of contracts, got ${quantity.toFixed()}`);
    }
    return quantity.toNumber();
}

/** The underlying is given, and is the option's underlier when the option names one by UUID. */
function requireUnderlying(details: OptionDetailsProto, underlying: Security | null | undefined, id: UUID): void {
    if (!underlying) throw invalid(UNDERLIER, id, 'the underlying security is required for the stock leg');
    const raw = details.getUnderlier()?.getUuid()?.getRawUuid_asU8();
    if (raw && raw.length === 16) {
        const underlierId = UUID.fromU8Array(raw);
        if (!underlierId.equals(underlying.getID())) {
            throw invalid(UNDERLIER, id, `the underlying ${underlying.getID()} is not the option's underlier ${underlierId}`);
        }
    }
}

function invalid(field: string, id: UUID, message: string): ModelValidationError {
    return new ModelValidationError([violation(field, id, message)]);
}
