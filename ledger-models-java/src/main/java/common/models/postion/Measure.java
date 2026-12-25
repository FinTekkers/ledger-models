package common.models.postion;

import fintekkers.models.position.MeasureProto;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * A measure is a financial unit that describes a security and/or a position's characteristic. A measure
 * could be pivoted by attributes.
 */
public enum Measure {
    DIRECTED_QUANTITY("The number of units of a given instrument. See {{Security.QuantityType}} for " +
            "instruction as to what the unit refers to. Generally, the idea is for the directed quantity to display " +
            "in a way that resonates with portfolio managers." +
            System.lineSeparator() + System.lineSeparator() +
            "Note that you may observe differences when comparing across transactions and tax lots, or across asset " +
            "types. For example, when creating a buy transaction on a bond, the tax lot will show a directed quantity " +
            "of the face amount. However the corresponding impact on cash of the bond will be based on the " +
            "'transacted value'. So if you buy 1 bond @ $99 with par of $100. The directed quantity for the bond tax " +
            "lot will be $100. However the cash impact is $99, hence you will see a tax lot impact on the cash " +
            "security."), //TODO: I'm not liking this approach. Currently it seems like tax lots are off

    MARKET_VALUE("The mark-to-market value of a given position, use prevailing market data. " +
            "For bonds, TIPS and FRNs it is the full (dirty) value: clean value plus ACCRUED_INTEREST " +
            "(LM-519). Equity and cash are unchanged: price / 100 * directed_quantity."),

    UNADJUSTED_COST_BASIS("The unadjusted price of a tax lot when established"),

    ADJUSTED_COST_BASIS("The unadjusted price of a tax lot, then adjusted for changes in cost-basis. " +
            "For example, accretions/amortizations on bonds; return of capital on cash equities; etc"),

    CURRENT_YIELD("The current yield of the security, essentially coupon / current price. " +
            "For equity securities, TTM dividends are used as a coupon equivalent."),

    YIELD_TO_MATURITY("The yield if the security is held to maturity. For bonds this is calculated " +
            "using the standard YTM formula. Not applicable to equity securities."),

    MACAULAY_DURATION("The weighted average time to receive the bond's cash flows, measured in years."),

    PRESENT_VALUE("The theoretical price of a bond computed as the sum of all future cashflows " +
            "discounted at the bond's yield to maturity. Returned as a quoted price (% of par)."),

    PROFIT_LOSS("The profit or loss on a position relative to its cost basis. " +
            "PROFIT_LOSS = full market value − full cost. Full cost includes the accrued interest " +
            "paid at purchase. Coupon income is booked as child cash (LM-493 decision 5) and is never " +
            "part of PROFIT_LOSS (LM-519). " +
            "Equity and cash: MarketValue - (UnadjustedCostBasis / d * DirectedQuantity), where d = 1 " +
            "for dollar-quoted securities (equities, cash); absent, never 0, when MarketValue, " +
            "UnadjustedCostBasis or DirectedQuantity is unavailable. " +
            "Bond, TIPS and FRN: MARKET_VALUE (full) minus the sum over the open lots of each lot's " +
            "clean cost plus the accrued interest paid at its settlement; absent, never 0 and never a " +
            "clean-cost fallback, when there are no lots, a lot has no open_date or a needed fixing or " +
            "CPI-U month is missing. Units: Dollars."),

    PROFIT_LOSS_PERCENT("The profit or loss as a percentage of the original cost basis. " +
            "PROFIT_LOSS = full market value − full cost. Full cost includes the accrued interest " +
            "paid at purchase. Coupon income is booked as child cash (LM-493 decision 5) and is never " +
            "part of PROFIT_LOSS (LM-519). " +
            "Equity and cash: ProfitLoss / (UnadjustedCostBasis / d * DirectedQuantity), where d = 1 " +
            "for dollar-quoted securities (equities, cash); absent, never 0, when MarketValue, " +
            "UnadjustedCostBasis or DirectedQuantity is unavailable. " +
            "Bond and TIPS: ProfitLoss / CostSide, the full cost from the lots as in PROFIT_LOSS; " +
            "absent, never 0 and never a clean-cost fallback, when PROFIT_LOSS is. " +
            "Units: Decimal (0-1 scale)."),

    ACCRUED_INTEREST("Bond coupon interest earned but not yet paid since the last coupon date. " +
            "Computed by valuation-service from coupon_rate, coupon_frequency, and the day-count " +
            "fraction between the last coupon and the as-of date. Bond-specific; null for non-bonds."),

    DIRTY_PRICE("Bond invoice price including accrued interest, expressed as % of par. " +
            "Computed by valuation-service as DirtyPrice = market_value / directed_quantity * 100. " +
            "Bond-specific; null for non-bonds."),

    CLEAN_PRICE("Bond quoted price excluding accrued interest, expressed as % of par. " +
            "An input (clean_price), never computed; with BondInput.yield_to_maturity and no clean_price, " +
            "the clean price solved from that yield (LM-571, amends LM-400). Both set is INVALID_ARGUMENT. " +
            "Bond-specific; null for non-bonds."),

    CONVEXITY("Second-order sensitivity of bond price to yield changes (curvature of the price-yield curve). " +
            "Computed by valuation-service as Σ[t(t+1) × PV_t] / (P_dollar × n² × (1+r)²). " +
            "Bond-specific; null for non-bonds."),

    MODIFIED_DURATION("First-order sensitivity of bond price to yield changes, expressed in years. " +
            "Computed by valuation-service as MacaulayDuration / (1 + y/n). " +
            "Bond-specific; null for non-bonds."),

    DISCOUNT_YIELD("U.S. Treasury Bill discount-basis yield (360-day simple). " +
            "Computed as (F - P) / F × 360 / days_to_maturity. " +
            "TBill-specific (and principal-only Strips <1yr); null otherwise. " +
            "Market convention used by TreasuryDirect auction results."),

    BOND_EQUIVALENT_YIELD("U.S. Treasury Bill bond-equivalent yield (365-day, conventional). " +
            "Computed as (F - P) / P × 365 / days_to_maturity. " +
            "Comparable to YTM on coupon-bearing Treasuries. " +
            "TBill-specific (and principal-only Strips <1yr); null otherwise."),

    REFERENCE_CPI("TIPS reference CPI for the settlement date, in index points. " +
            "Taken from TipsInput.cpi: the reference_cpi as given, or derived by valuation-service " +
            "from the monthly readings for months m-3 and m-2, rounded to 5 decimals per 31 CFR 356 Appendix B. " +
            "TIPS-specific; null otherwise."),

    INDEX_RATIO("TIPS index ratio: REFERENCE_CPI / base_cpi. Dimensionless, rounded to 5 decimals per 31 CFR 356 Appendix B, unfloored. " +
            "TIPS-specific; null otherwise."),

    INFLATION_COMPENSATION("TIPS dollar inflation accrual on original face at the as-of date. " +
            "See MeasureProto.INFLATION_COMPENSATION for the spec; computed by valuation-service. " +
            "TIPS-specific; absent otherwise."),

    REAL_YIELD("TIPS yield in real (inflation-adjusted) terms. " +
            "See MeasureProto.REAL_YIELD for the spec; computed by valuation-service. " +
            "TIPS only; for nominal bonds it returns the same value as YIELD_TO_MATURITY."),

    INFLATION_ADJUSTED_PRINCIPAL("TIPS principal adjusted for cumulative CPI change since issuance, " +
            "unfloored; the par floor applies only to principal at maturity. " +
            "See MeasureProto.INFLATION_ADJUSTED_PRINCIPAL for the spec; computed by valuation-service. " +
            "TIPS only."),

    PRESENT_VALUE_CASHFLOWS("Request flag, not a decimal value: when requested, valuation-service fills " +
            "the cashflows field of the ValuationResponseProto with the future cashflow schedule. " +
            "See MeasureProto.PRESENT_VALUE_CASHFLOWS for the spec. Bond, TIPS, FRN."),

    DISCOUNT_MARGIN("FRN spread over the reference rate at which projected cashflows are discounted " +
            "to the current price; the FRN analogue of YIELD_TO_MATURITY. " +
            "See MeasureProto.DISCOUNT_MARGIN for the spec; computed by valuation-service. FRN only."),

    SPREAD_DURATION("FRN price sensitivity to a change in the discount margin, in years. " +
            "See MeasureProto.SPREAD_DURATION for the spec; computed by valuation-service. FRN only."),

    PAR_YIELD("Curve point, not a per-position value: the par yield at a maturity on a curve " +
            "built from a CurveRequestProto. " +
            "See MeasureProto.PAR_YIELD for the spec; computed by valuation-service."),

    SPOT_YIELD("Curve point, not a per-position value: the zero-coupon yield at a maturity, " +
            "bootstrapped from the par curve. " +
            "See MeasureProto.SPOT_YIELD for the spec; computed by valuation-service."),

    FORWARD_YIELD("Curve point, not a per-position value: the forward yield between adjacent tenors, " +
            "implied by the spot curve. " +
            "See MeasureProto.FORWARD_YIELD for the spec; computed by valuation-service."),

    DV01("Dollar change in value for a 1bp yield increase. " +
            "See MeasureProto.DV01 for the spec; computed by valuation-service. " +
            "Bond, TIPS, FRN; unimplemented for Equity and Cash."),

    TAX_PROFIT_LOSS("Unrealised gain or loss for tax against the adjusted cost basis. " +
            "See MeasureProto.TAX_PROFIT_LOSS for the spec; computed by valuation-service."),

    YIELD_TO_WORST("Callable bond: the lowest yield over each non-make-whole call after settlement and maturity. " +
            "See MeasureProto.YIELD_TO_WORST for the spec; computed by valuation-service. CREDIT_BOND."),

    YIELD_TO_NEXT_CALL("Callable bond: the yield to the first non-make-whole call after settlement. " +
            "See MeasureProto.YIELD_TO_NEXT_CALL for the spec; computed by valuation-service. CREDIT_BOND."),

    REALIZED_PROFIT_LOSS("Realised gain or loss on a position's sales, clean FIFO. " +
            "See MeasureProto.REALIZED_PROFIT_LOSS for the spec; computed by ledger-service."),

    Z_SPREAD("The constant spread over the Treasury zero curve that reprices the workout flows to the dirty price. " +
            "See MeasureProto.Z_SPREAD for the spec; computed by valuation-service. CORP_BOND, MUNI_BOND, AGENCY."),

    G_SPREAD("Yield to worst over the Treasury curve's zero rate at the workout date. " +
            "See MeasureProto.G_SPREAD for the spec; computed by valuation-service. CORP_BOND, MUNI_BOND, AGENCY."),

    CS01("Dollar change in value for a 1bp change in Z_SPREAD. " +
            "See MeasureProto.CS01 for the spec; computed by valuation-service. CORP_BOND, MUNI_BOND, AGENCY."),

    WEIGHTED_AVERAGE_LIFE("Principal-weighted average time, in years, until an MBS pool's principal is returned. " +
            "See MeasureProto.WEIGHTED_AVERAGE_LIFE for the spec; computed by valuation-service. MORTGAGE_BACKED."),

    MATURITY_PROFIT_LOSS("Par minus clean cost on lots closed by MATURATION, positive when par exceeds cost. " +
            "See MeasureProto.MATURITY_PROFIT_LOSS for the spec; computed by ledger-service."),

    COUPON_INCOME("Cumulative coupon income, net of the accrued interest paid on closed lots. " +
            "See MeasureProto.COUPON_INCOME for the spec; computed by ledger-service."),

    DIVIDEND_INCOME("Cumulative cash dividends credited, return of capital included. " +
            "See MeasureProto.DIVIDEND_INCOME for the spec; computed by ledger-service."),

    MODEL_PRICE("Option model price per share, in the option's currency. " +
            "See MeasureProto.MODEL_PRICE for the spec; computed by valuation-service."),

    IMPLIED_VOLATILITY("Annualised vol the option model uses, a decimal fraction (0.25 is 25%). " +
            "See MeasureProto.IMPLIED_VOLATILITY for the spec; computed by valuation-service."),

    DELTA("Option price change per share per 1 unit move in the underlying price. " +
            "See MeasureProto.DELTA for the spec; computed by valuation-service."),

    GAMMA("Change in DELTA per 1 unit move in the underlying price, per share. " +
            "See MeasureProto.GAMMA for the spec; computed by valuation-service."),

    VEGA("Option price change per share per 1 vol point (0.01). " +
            "See MeasureProto.VEGA for the spec; computed by valuation-service."),

    THETA("Option price change per share per calendar day. " +
            "See MeasureProto.THETA for the spec; computed by valuation-service."),

    RHO("Option price change per share per 1 percentage point in the rate. " +
            "See MeasureProto.RHO for the spec; computed by valuation-service."),

    DELTA_SHARES("DELTA x signed contracts x multiplier: a short call is negative, a short put positive. " +
            "See MeasureProto.DELTA_SHARES for the spec; computed by valuation-service.");

    static {
        Set<String> measureNames = Arrays.stream(Measure.values())
                .map(Enum::name)
                .collect(Collectors.toSet());

        for (MeasureProto proto : MeasureProto.values()) {
            if (proto == MeasureProto.UNKNOWN_MEASURE || proto == MeasureProto.UNRECOGNIZED) continue;
            if (!measureNames.contains(proto.name())) {
                System.err.println(
                        "MeasureProto." + proto.name() + " has no corresponding Measure enum constant. " +
                        "Add it to common.models.postion.Measure.");
            }
        }
    }

    private final Class clazz;
    private final String description;

    Measure(String description) {
        this.description = description;
        this.clazz = BigDecimal.class;
    }

    Class getType() {
        return this.clazz;
    }

    public String getDescription() {
        return description;
    }
}