"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildExerciseChildren = void 0;
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const errors_1 = require("../errors");
const contract_multiplier_1 = require("../security/contract_multiplier");
const option_rules_1 = require("../security/option_rules");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const premium_basis_adjustment_1 = require("./premium_basis_adjustment");
const transaction_1 = __importStar(require("./transaction"));
const transaction_rules_1 = require("./transaction_rules");
const transaction_type_1 = require("./transaction_type");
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
function buildExerciseChildren(parent, underlying, lotPremium, lotContracts, closedBefore, cashSecurity) {
    var _a, _b;
    const id = parent.getID();
    const type = parent.getTransactionType().proto;
    if (type !== transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE && type !== transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT) {
        throw invalid(transaction_rules_1.TRANSACTION_TYPE, id, `children are built only for OPTION_EXERCISE or OPTION_ASSIGNMENT, got ${(_a = transaction_type_pb_1.TransactionTypeProto[type]) !== null && _a !== void 0 ? _a : type}`);
    }
    if (parent.getChildrenTransactions().length > 0) {
        throw invalid(transaction_rules_1.CHILD_TRANSACTIONS, id, `option event ${id} already has children`);
    }
    const option = parent.proto.getSecurity();
    if (!option || !(0, option_rules_1.isOption)(option)) {
        throw invalid(transaction_rules_1.SECURITY, id, 'an option event must be on an option security');
    }
    const details = (_b = option.getOptionDetails()) !== null && _b !== void 0 ? _b : new security_pb_1.OptionDetailsProto();
    const kind = details.getOptionType();
    if (kind !== security_pb_1.OptionDetailsProto.OptionType.CALL && kind !== security_pb_1.OptionDetailsProto.OptionType.PUT) {
        throw invalid(option_rules_1.OPTION_TYPE, id, `option_type must be CALL or PUT, got ${kind}`);
    }
    const strike = strikeOf(details, id);
    const multiplier = (0, contract_multiplier_1.contractMultiplier)(option);
    const contracts = contractsOf(parent.getQuantity(), id);
    requireUnderlying(details, underlying, id);
    const isCall = kind === security_pb_1.OptionDetailsProto.OptionType.CALL;
    const buysStock = (type === transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE) === isCall;
    const adjustment = (0, premium_basis_adjustment_1.premiumBasisAdjustment)(isCall, lotPremium, lotContracts, closedBefore, contracts);
    const shares = multiplier.times(contracts);
    const tradeDate = parent.getTradeDate();
    const settlementDate = parent.getSettlementDate();
    if (!tradeDate)
        throw new Error('TradeDate is required to build an option event leg');
    if (!settlementDate)
        throw new Error('SettlementDate is required to build an option event leg');
    const stock = new transaction_1.default({
        tradeDate,
        settlementDate,
        asOfDate: parent.getAsOf().toDateTime().toJSDate(),
        price: strike,
        security: underlying,
        transactionType: new transaction_type_1.TransactionType(buysStock ? transaction_type_pb_1.TransactionTypeProto.BUY : transaction_type_pb_1.TransactionTypeProto.SELL),
        portfolio: parent.getPortfolio(),
        quantity: shares,
    });
    stock.proto.setPositionStatus(parent.getPositionStatus());
    stock.proto.setSettlementStatus(parent.getSettlementStatus());
    const parentAllocation = parent.proto.getStrategyAllocation();
    if (parentAllocation) {
        stock.proto.setStrategyAllocation(parentAllocation.clone());
    }
    else {
        stock.proto.clearStrategyAllocation();
    }
    stock.proto.setTradeName(parent.getTradeName());
    stock.proto.setPremiumBasisAdjustment((0, decimal_1.encodeDecimal)((0, decimal_1.fromDecimalJs)(adjustment)));
    parent.addChildTransaction(stock);
    (0, transaction_1.addCashChild)(cashSecurity, parent, new transaction_type_1.TransactionType(buysStock ? transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL : transaction_type_pb_1.TransactionTypeProto.DEPOSIT), strike.times(shares));
    return parent;
}
exports.buildExerciseChildren = buildExerciseChildren;
function strikeOf(details, id) {
    const raw = details.getStrike();
    if (!raw || (0, decimal_1.isUnsetDecimal)(raw)) {
        throw invalid(option_rules_1.STRIKE, id, "strike is required to build an option event's legs");
    }
    let strike;
    try {
        strike = (0, decimal_1.toDecimalJs)((0, decimal_1.decodeDecimal)(raw));
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError)
            throw invalid(option_rules_1.STRIKE, id, `strike is not a valid decimal: ${e.message}`);
        throw e;
    }
    if (strike.lte(0))
        throw invalid(option_rules_1.STRIKE, id, `strike must be positive, got ${strike.toFixed()}`);
    return strike;
}
/** The event's contracts: its quantity, a positive whole number. */
function contractsOf(quantity, id) {
    if (!quantity.isInteger() || quantity.lte(0) || quantity.gt(Number.MAX_SAFE_INTEGER)) {
        throw invalid(transaction_rules_1.QUANTITY, id, `quantity must be a positive whole number of contracts, got ${quantity.toFixed()}`);
    }
    return quantity.toNumber();
}
/** The underlying is given, and is the option's underlier when the option names one by UUID. */
function requireUnderlying(details, underlying, id) {
    var _a, _b;
    if (!underlying)
        throw invalid(option_rules_1.UNDERLIER, id, 'the underlying security is required for the stock leg');
    const raw = (_b = (_a = details.getUnderlier()) === null || _a === void 0 ? void 0 : _a.getUuid()) === null || _b === void 0 ? void 0 : _b.getRawUuid_asU8();
    if (raw && raw.length === 16) {
        const underlierId = uuid_1.UUID.fromU8Array(raw);
        if (!underlierId.equals(underlying.getID())) {
            throw invalid(option_rules_1.UNDERLIER, id, `the underlying ${underlying.getID()} is not the option's underlier ${underlierId}`);
        }
    }
}
function invalid(field, id, message) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, id, message)]);
}
//# sourceMappingURL=exercise_children.js.map