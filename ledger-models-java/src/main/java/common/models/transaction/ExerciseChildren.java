package common.models.transaction;

import common.models.errors.InvalidDecimalException;
import common.models.errors.ModelValidationException;
import common.models.price.Price;
import common.models.security.CashSecurity;
import common.models.security.ContractMultiplier;
import common.models.security.OptionRules;
import common.models.security.Security;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.SecurityProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/***
 * Builds the two legs of an option exercise or assignment (LM-690; see
 * docs/adr/option_events_and_position_effect.md). The same in JS ({@code exercise_children.ts}).
 *
 * The parent is an {@code OPTION_EXERCISE} or {@code OPTION_ASSIGNMENT} on the option, built with
 * {@link Transaction#Transaction(fintekkers.models.transaction.TransactionProto)} and no children. Its quantity is
 * the number of contracts in the event. {@link #buildExerciseChildren} adds, directly on the parent and in this
 * order:
 *   - the stock leg: the underlying at the strike, quantity = contracts x multiplier, {@code BUY} for an exercised
 *     call or an assigned put and {@code SELL} for an exercised put or an assigned call. Its
 *     {@code premium_basis_adjustment} comes from {@link PremiumBasisAdjustment}; this class does no premium
 *     maths. The stock leg has no children.
 *   - the cash leg: strike x shares, {@code WITHDRAWAL} when the stock leg is a {@code BUY} and {@code DEPOSIT}
 *     when it is a {@code SELL}, built as every cash child is.
 * Both legs copy the parent's portfolio, dates, as_of, trade name, status, settlement status and strategy. The
 * parent closes the option itself, so the option leg's own gain is zero. Fees are not touched: an exercise or
 * assignment fee stays its own {@code FEE} transaction.
 *
 * The premium is an input because services own the lots: {@code lotPremium} is the opening lot's premium in
 * dollars (price x multiplier x contracts), {@code lotContracts} the contracts it opened with, and
 * {@code closedBefore} how many of them earlier events already closed.
 *
 * Every refusal is a {@link ModelValidationException}, raised before the parent changes.
 */
public final class ExerciseChildren {
    private ExerciseChildren() {}

    /** Adds the stock leg, then the cash leg, to {@code parent} and returns {@code parent}. */
    public static Transaction buildExerciseChildren(Transaction parent, Security underlying, BigDecimal lotPremium,
                                                    int lotContracts, int closedBefore) {
        Objects.requireNonNull(parent, "parent transaction must not be null");
        UUID id = parent.getID();
        TransactionType type = parent.getTransactionType();
        if (type != TransactionType.OPTION_EXERCISE && type != TransactionType.OPTION_ASSIGNMENT) {
            throw invalid(TransactionRules.TRANSACTION_TYPE, id,
                    "children are built only for OPTION_EXERCISE or OPTION_ASSIGNMENT, got " + type);
        }
        if (!parent.getChildTransactions().isEmpty()) {
            throw invalid(TransactionRules.CHILD_TRANSACTIONS, id, "option event " + id + " already has children");
        }
        Security optionSecurity = parent.getSecurity();
        SecurityProto option = optionSecurity != null ? optionSecurity.getProto() : null;
        if (option == null || !OptionRules.isOption(option)) {
            throw invalid(TransactionRules.SECURITY, id, "an option event must be on an option security");
        }
        OptionDetailsProto details = option.getOptionDetails();
        OptionDetailsProto.OptionType kind = details.getOptionType();
        if (kind != OptionDetailsProto.OptionType.CALL && kind != OptionDetailsProto.OptionType.PUT) {
            throw invalid(OptionRules.OPTION_TYPE, id, "option_type must be CALL or PUT, got " + kind);
        }
        BigDecimal strike = strikeOf(details, id);
        BigDecimal multiplier = ContractMultiplier.contractMultiplier(option);
        int contracts = contractsOf(parent.getQuantity(), id);
        requireUnderlying(details, underlying, id);

        boolean isCall = kind == OptionDetailsProto.OptionType.CALL;
        boolean buysStock = (type == TransactionType.OPTION_EXERCISE) == isCall;
        BigDecimal adjustment = PremiumBasisAdjustment.premiumBasisAdjustment(
                isCall, lotPremium, lotContracts, closedBefore, contracts);
        BigDecimal shares = multiplier.multiply(BigDecimal.valueOf(contracts));

        Transaction stock = new Transaction(
                UUID.randomUUID(), parent.getPortfolio(),
                Price.forTrade(strike, underlying, parent.getAsOf()),
                parent.getTradeDate(), parent.getSettlementDate(),
                shares, underlying,
                buysStock ? TransactionType.BUY : TransactionType.SELL,
                null, parent.getAsOf(), parent, parent.getTradeName(), parent.getPositionStatus());
        stock.settlementStatus = parent.settlementStatus;
        stock.settlementStatusValue = parent.settlementStatusValue;
        stock.strategyAllocationProto = parent.strategyAllocationProto;
        stock.strategyAllocation = parent.strategyAllocationProto == null ? null
                : TransactionSerializer.strategyOrNull(parent.strategyAllocationProto);
        stock.premiumBasisAdjustment = adjustment;
        parent.addChildTransaction(stock);

        Transaction.addCashChild(CashSecurity.USD, parent,
                buysStock ? TransactionType.WITHDRAWAL : TransactionType.DEPOSIT, strike.multiply(shares));
        return parent;
    }

    private static BigDecimal strikeOf(OptionDetailsProto details, UUID id) {
        if (!details.hasStrike() || ProtoSerializationUtil.isUnsetDecimal(details.getStrike())) {
            throw invalid(OptionRules.STRIKE, id, "strike is required to build an option event's legs");
        }
        BigDecimal strike;
        try {
            strike = ProtoSerializationUtil.deserializeBigDecimal(details.getStrike());
        } catch (InvalidDecimalException e) {
            throw invalid(OptionRules.STRIKE, id, "strike is not a valid decimal: " + e.getMessage());
        }
        if (strike.signum() <= 0) {
            throw invalid(OptionRules.STRIKE, id, "strike must be positive, got " + strike.toPlainString());
        }
        return strike;
    }

    /** The event's contracts: its quantity, a whole number. */
    private static int contractsOf(BigDecimal quantity, UUID id) {
        if (quantity == null) throw invalid(TransactionRules.QUANTITY, id, "quantity (contracts) is required");
        int contracts;
        try {
            contracts = quantity.intValueExact();
        } catch (ArithmeticException e) {
            contracts = 0;
        }
        if (contracts <= 0) {
            throw invalid(TransactionRules.QUANTITY, id,
                    "quantity must be a positive whole number of contracts, got " + quantity.toPlainString());
        }
        return contracts;
    }

    /** The underlying is given, and is the option's underlier when the option names one by UUID. */
    private static void requireUnderlying(OptionDetailsProto details, Security underlying, UUID id) {
        if (underlying == null) {
            throw invalid(OptionRules.UNDERLIER, id, "the underlying security is required for the stock leg");
        }
        if (details.hasUnderlier() && details.getUnderlier().getUuid().getRawUuid().size() == 16) {
            UUID underlierId = ProtoSerializationUtil.deserializeUUID(details.getUnderlier().getUuid());
            if (!underlierId.equals(underlying.getID())) {
                throw invalid(OptionRules.UNDERLIER, id, "the underlying " + underlying.getID()
                        + " is not the option's underlier " + underlierId);
            }
        }
    }

    private static ModelValidationException invalid(String field, UUID id, String message) {
        return new ModelValidationException(List.of(ModelValidationException.violation(field, id, message)));
    }
}
