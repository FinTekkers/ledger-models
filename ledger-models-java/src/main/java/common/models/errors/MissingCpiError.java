package common.models.errors;

import common.models.security.MarketDataKind;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Objects;

/**
 * Typed input error: a CPI-U reading that a TIPS index ratio needs is missing.
 * Thrown by {@link common.models.taxLot.RealizedProfitLoss#ofTips}, never
 * replaced by 0, the clean price or a nearby month. ledger-service maps it to
 * the {@code TIPS_NO_CPI} warning.
 *
 * <p>A {@link MissingMarketDataError} with input type {@code tips}, kind
 * {@link MarketDataKind#CPI_U} and one violation on {@code tips.cpi}, so
 * existing catch sites keep working. The message names the month and the
 * side, e.g. {@code missing CPI-U 2026-01 for LOT settling 2026-03-16}. See
 * docs/adr/pnl_contract.md (LM-623).
 */
public class MissingCpiError extends MissingMarketDataError {
    /** Which side of a matched sale needed the reading. */
    public enum Side { SALE, LOT }

    private final YearMonth month;
    private final Side side;
    private final LocalDate settlementDate;

    /**
     * @param month          the CPI-U month with no reading
     * @param side           the side whose index ratio needed it
     * @param settlementDate that side's settlement date
     */
    public MissingCpiError(YearMonth month, Side side, LocalDate settlementDate) {
        super("tips", MarketDataKind.CPI_U, "tips.cpi", null,
                "missing CPI-U " + Objects.requireNonNull(month, "month") + " for "
                        + Objects.requireNonNull(side, "side") + " settling "
                        + Objects.requireNonNull(settlementDate, "settlementDate"));
        this.month = month;
        this.side = side;
        this.settlementDate = settlementDate;
    }

    /** The CPI-U month with no reading. */
    public YearMonth getMonth() {
        return month;
    }

    /** The side (sale or lot) whose index ratio needed the month. */
    public Side getSide() {
        return side;
    }

    /** That side's settlement date. */
    public LocalDate getSettlementDate() {
        return settlementDate;
    }
}
