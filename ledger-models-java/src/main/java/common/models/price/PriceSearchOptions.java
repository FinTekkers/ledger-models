package common.models.price;

import fintekkers.models.util.DateRange.DateRangeProto;
import fintekkers.requests.price.PriceHorizonProto;

import java.util.Optional;
import java.util.OptionalInt;

/**
 * LM-661: the optional fields of a price Search request that
 * {@link PriceSearchRequests#build} sends. Each one, when set, is copied to the
 * QueryPriceRequestProto field of the same name, as its proto comment defines
 * it; when unset, the field is not written. Immutable.
 *
 * <ul>
 *   <li>{@code limit}: caps the total items across the Search stream; at least 1.</li>
 *   <li>{@code dateRange}: leave {@code start} unset for an open-start query.</li>
 *   <li>{@code horizon}: e.g. PRICE_HORIZON_MAX.</li>
 * </ul>
 * {@code dateRange} and {@code horizon} share the time_range oneof, so
 * {@link Builder#build()} rejects both. A null {@code dateRange} or
 * {@code horizon} means unset.
 */
public final class PriceSearchOptions {

    /** No option set: the request is exactly the one built before LM-661. */
    public static final PriceSearchOptions NONE = builder().build();

    private final Integer limit;
    private final DateRangeProto dateRange;
    private final PriceHorizonProto horizon;

    private PriceSearchOptions(Integer limit, DateRangeProto dateRange, PriceHorizonProto horizon) {
        this.limit = limit;
        this.dateRange = dateRange;
        this.horizon = horizon;
    }

    public static Builder builder() {
        return new Builder();
    }

    public OptionalInt getLimit() {
        return limit == null ? OptionalInt.empty() : OptionalInt.of(limit);
    }

    public Optional<DateRangeProto> getDateRange() {
        return Optional.ofNullable(dateRange);
    }

    public Optional<PriceHorizonProto> getHorizon() {
        return Optional.ofNullable(horizon);
    }

    public static final class Builder {
        private Integer limit;
        private DateRangeProto dateRange;
        private PriceHorizonProto horizon;

        private Builder() {
        }

        public Builder limit(int limit) {
            this.limit = limit;
            return this;
        }

        public Builder dateRange(DateRangeProto dateRange) {
            this.dateRange = dateRange;
            return this;
        }

        public Builder horizon(PriceHorizonProto horizon) {
            this.horizon = horizon;
            return this;
        }

        /**
         * @throws IllegalArgumentException (an input error) when {@code limit}
         *         is below 1, or both {@code dateRange} and {@code horizon} are set
         */
        public PriceSearchOptions build() {
            if (limit != null && limit < 1) {
                throw new IllegalArgumentException("limit must be at least 1, got " + limit);
            }
            if (dateRange != null && horizon != null) {
                throw new IllegalArgumentException("set dateRange or horizon, not both");
            }
            return new PriceSearchOptions(limit, dateRange, horizon);
        }
    }
}
