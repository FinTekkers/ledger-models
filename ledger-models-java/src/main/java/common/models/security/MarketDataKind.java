package common.models.security;

/**
 * The market data a valuation input type needs beyond the price, named by the
 * {@code requires} lists in {@code hierarchy.json} {@code valuation_input_types},
 * or that it takes without requiring it, named by the optional {@code accepts}
 * lists (LM-691). A closed vocabulary: loading a value outside it fails.
 * See docs/adr/valuation_input_types.md.
 */
public enum MarketDataKind {
    /** CPI-U index readings (TIPS inflation accrual). */
    CPI_U,
    /** Reference-rate fixings for a floating coupon. */
    FRN_FIXINGS,
    /** Forward curve for projecting floating coupons. */
    FRN_CURVE,
    /** An MBS pool's month-by-month history, {@code MbsInput.history} (LM-590). */
    MBS_POOL_HISTORY,
    /** An MBS pool's prepayment speed, {@code MbsInput.prepayment} (LM-590). */
    PREPAYMENT_ASSUMPTION,
    /** The underlier's spot price per share, {@code OptionInput.underlier_price} (LM-691). */
    UNDERLIER_PRICE,
    /** The Treasury rate curve, {@code OptionInput.rate_curve} (LM-691). */
    RATE_CURVE,
    /** The dividends expected before expiry, {@code OptionInput.dividends} (LM-691). */
    DIVIDENDS
}
