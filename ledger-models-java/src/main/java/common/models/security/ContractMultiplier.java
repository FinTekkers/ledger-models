package common.models.security;

import common.models.errors.InvalidDecimalException;
import common.models.errors.ModelValidationException;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * The contract multiplier (LM-686, docs/adr/option_contract.md), the same in
 * all four languages: what one unit of quantity is worth in units of price.
 * The only code that reads {@code OptionDetailsProto.multiplier} for maths;
 * the cash leg, {@code RealizedProfitLoss.ofOption} and valuation multiply by
 * what it returns, and no other code multiplies by the multiplier.
 *
 * <ul>
 *   <li>Not an option ({@link OptionRules#isOption} false): exactly
 *       {@link BigDecimal#ONE}, scale 0, so {@code x.multiply(ONE)} keeps
 *       {@code x}'s value and scale.</li>
 *   <li>An option: {@code option_details.multiplier}, shares per contract,
 *       e.g. 100.</li>
 *   <li>An option whose multiplier is unset: {@link ModelValidationException}
 *       with one violation on {@code option_details.multiplier}, code
 *       {@code OPTION_MULTIPLIER_MISSING}. Zero, negative or undecodable:
 *       the same, with code {@code OPTION_MULTIPLIER_INVALID}. Never a
 *       guessed 100.</li>
 * </ul>
 */
public final class ContractMultiplier {
    public static final String OPTION_MULTIPLIER_INVALID = "OPTION_MULTIPLIER_INVALID";

    private ContractMultiplier() {}

    /** The multiplier for {@code security}: 1 for a non-option, the option's multiplier for an option. */
    public static BigDecimal contractMultiplier(SecurityProto security) {
        if (!OptionRules.isOption(security)) return BigDecimal.ONE;
        UUID id = uuidOf(security);
        DecimalValueProto raw = security.getOptionDetails().getMultiplier();
        if (!security.hasOptionDetails() || !security.getOptionDetails().hasMultiplier()
                || ProtoSerializationUtil.isUnsetDecimal(raw)) {
            throw invalid(id, "multiplier is required for an option: shares per contract, e.g. 100",
                    OptionRules.OPTION_MULTIPLIER_MISSING);
        }
        BigDecimal multiplier;
        try {
            multiplier = ProtoSerializationUtil.deserializeBigDecimal(raw);
        } catch (InvalidDecimalException ex) {
            throw invalid(id, "multiplier is not a valid decimal: " + ex.getMessage(), OPTION_MULTIPLIER_INVALID);
        }
        if (multiplier.signum() <= 0) {
            throw invalid(id, "multiplier must be positive: multiplier=" + multiplier.toPlainString(),
                    OPTION_MULTIPLIER_INVALID);
        }
        return multiplier;
    }

    private static ModelValidationException invalid(UUID id, String message, String code) {
        return new ModelValidationException(List.of(
                ModelValidationException.violation(OptionRules.MULTIPLIER, id, message, code)));
    }

    /** The security's UUID, or null when unset or not 16 bytes. */
    private static UUID uuidOf(SecurityProto security) {
        return security.getUuid().getRawUuid().size() == 16
                ? ProtoSerializationUtil.deserializeUUID(security.getUuid()) : null;
    }
}
