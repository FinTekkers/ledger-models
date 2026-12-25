package common.models.security;

import common.models.errors.ModelValidationException;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;

import static common.models.errors.ModelValidationException.violation;

/**
 * Option expiry rule (LM-687, docs/adr/option_contract.md "Expiry states"),
 * the same in all four languages (test-fixtures/golden/lm-687.json). What
 * happened to an option lot on its {@code expiry_date}, checked in this order:
 * <ol>
 *   <li>{@code eventRecorded}: an expiry, exercise or assignment is already
 *       booked, so {@link State#EVENT_RECORDED} whatever the close.</li>
 *   <li>No close: {@link State#CLOSE_MISSING}. Never a result computed from 0
 *       or from an earlier close.</li>
 *   <li>A CALL with close &gt; strike, or a PUT with close &lt; strike:
 *       {@link State#IN_THE_MONEY}.</li>
 *   <li>Anything else, including close = strike (at the money):
 *       {@link State#OUT_OF_THE_MONEY}.</li>
 * </ol>
 * Close and strike are compared as exact decimals ({@link BigDecimal#compareTo},
 * so 100 equals 100.00). Every result carries the option's expiry_date.
 *
 * <p>Pure: it reads no store, calls no service and reads no clock. LM-684
 * reuses it for short lots.
 */
public final class OptionExpiry {

    /** The direction of the lot being expired. */
    public enum LotDirection { LONG, SHORT }

    /** What happened to the lot at expiry. */
    public enum State { EVENT_RECORDED, OUT_OF_THE_MONEY, IN_THE_MONEY, CLOSE_MISSING }

    /** The state and the option's expiry_date. */
    public record Result(State state, LocalDate expiryDate) {}

    private OptionExpiry() {}

    /**
     * Classifies an option lot at expiry.
     *
     * @param details       the option contract; option_type, strike and expiry_date must be set
     * @param direction     the lot's direction. It does not change the state today; it is required so
     *                      LM-684 calls this same rule for short lots
     * @param rawClose      the underlier's raw traded close on expiry_date (never an adjusted close),
     *                      or null when there is none
     * @param eventRecorded true when an expiry, exercise or assignment is recorded for the lot; the
     *                      caller decides it from stored transactions
     * @throws ModelValidationException naming the field when option_type, strike or expiry_date is
     *                                  missing or invalid
     */
    public static Result classify(OptionDetailsProto details, LotDirection direction,
                                  BigDecimal rawClose, boolean eventRecorded) {
        Objects.requireNonNull(details, "OptionDetailsProto must not be null");
        Objects.requireNonNull(direction, "LotDirection must not be null");
        int optionType = details.getOptionTypeValue();
        if (optionType != OptionDetailsProto.OptionType.CALL_VALUE
                && optionType != OptionDetailsProto.OptionType.PUT_VALUE) {
            throw invalid(OptionRules.OPTION_TYPE, "option_type must be CALL or PUT");
        }
        BigDecimal strike = strike(details);
        LocalDate expiryDate = expiryDate(details);

        if (eventRecorded) return new Result(State.EVENT_RECORDED, expiryDate);
        if (rawClose == null) return new Result(State.CLOSE_MISSING, expiryDate);
        int cmp = rawClose.compareTo(strike);
        boolean inTheMoney = optionType == OptionDetailsProto.OptionType.CALL_VALUE ? cmp > 0 : cmp < 0;
        return new Result(inTheMoney ? State.IN_THE_MONEY : State.OUT_OF_THE_MONEY, expiryDate);
    }

    private static BigDecimal strike(OptionDetailsProto details) {
        if (!details.hasStrike() || ProtoSerializationUtil.isUnsetDecimal(details.getStrike())) {
            throw invalid(OptionRules.STRIKE, "strike is required");
        }
        try {
            return ProtoSerializationUtil.deserializeBigDecimal(details.getStrike());
        } catch (IllegalArgumentException e) {
            throw invalid(OptionRules.STRIKE, "strike is not a valid decimal");
        }
    }

    private static LocalDate expiryDate(OptionDetailsProto details) {
        if (!details.hasExpiryDate()) throw invalid(OptionRules.EXPIRY_DATE, "expiry_date is required");
        LocalDateProto date = details.getExpiryDate();
        try {
            if (date.getYear() < 1 || date.getYear() > 9999) throw new DateTimeException("year out of range");
            return LocalDate.of(date.getYear(), date.getMonth(), date.getDay());
        } catch (DateTimeException e) {
            throw invalid(OptionRules.EXPIRY_DATE, "expiry_date is not a valid date");
        }
    }

    private static ModelValidationException invalid(String field, String message) {
        return new ModelValidationException(List.of(violation(field, null, message)));
    }
}
