package common.models.security.mbs;

import fintekkers.models.security.MbsProgramProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;

import java.util.Optional;
import java.util.OptionalInt;

/**
 * LM-590: the four scalar {@code MbsInput} terms for the MBS
 * {@code ProductInputs.forSecurity} overload, copied to fields 12-15 as they
 * are. An unset term (or {@code UNKNOWN_MBS_PROGRAM}) leaves the field unset,
 * and {@code checkProductInput} then rejects it: there is no default.
 * {@code passThroughRate} and {@code modelYield} are PERCENTAGES like
 * {@code coupon_rate} (4.5 = 4.5%); {@code paymentDelayDays} is days after
 * the accrual month end (24 for UMBS 30-year). {@code modelYield} is needed
 * only when the price resolves to nothing. Immutable. See
 * docs/adr/mbs_pool_history_and_prepayment.md.
 */
public final class MbsTerms {
    private final DecimalValueProto passThroughRate;
    private final Integer paymentDelayDays;
    private final MbsProgramProto program;
    private final DecimalValueProto modelYield;

    private MbsTerms(Builder b) {
        this.passThroughRate = b.passThroughRate;
        this.paymentDelayDays = b.paymentDelayDays;
        this.program = b.program;
        this.modelYield = b.modelYield;
    }

    public static Builder builder() {
        return new Builder();
    }

    public Optional<DecimalValueProto> passThroughRate() {
        return Optional.ofNullable(passThroughRate);
    }

    public OptionalInt paymentDelayDays() {
        return paymentDelayDays == null ? OptionalInt.empty() : OptionalInt.of(paymentDelayDays);
    }

    /** {@code UNKNOWN_MBS_PROGRAM} when not set. */
    public MbsProgramProto program() {
        return program;
    }

    public Optional<DecimalValueProto> modelYield() {
        return Optional.ofNullable(modelYield);
    }

    public static final class Builder {
        private DecimalValueProto passThroughRate;
        private Integer paymentDelayDays;
        private MbsProgramProto program = MbsProgramProto.UNKNOWN_MBS_PROGRAM;
        private DecimalValueProto modelYield;

        private Builder() { }

        public Builder passThroughRate(DecimalValueProto passThroughRate) {
            this.passThroughRate = passThroughRate;
            return this;
        }

        public Builder paymentDelayDays(int paymentDelayDays) {
            this.paymentDelayDays = paymentDelayDays;
            return this;
        }

        /** {@code null} reads as {@code UNKNOWN_MBS_PROGRAM}. */
        public Builder program(MbsProgramProto program) {
            this.program = program == null ? MbsProgramProto.UNKNOWN_MBS_PROGRAM : program;
            return this;
        }

        public Builder modelYield(DecimalValueProto modelYield) {
            this.modelYield = modelYield;
            return this;
        }

        public MbsTerms build() {
            return new MbsTerms(this);
        }
    }
}
