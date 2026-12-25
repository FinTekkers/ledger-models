package common.models.taxLot;

import common.models.errors.MissingCpiError;
import common.models.errors.ModelValidationException;
import common.models.security.ContractMultiplier;
import fintekkers.models.security.SecurityProto;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/***
 * REALIZED_PROFIT_LOSS (measure.proto, the spec) from sales the caller has already matched to lots FIFO.
 *
 * Rule (Java only: ledger-service, LS-282, is the only caller; see docs/adr/pnl_contract.md, LM-623):
 *   - result = sum over the entries of (sale_price / d - lot_price / d) * matched_quantity, in exact decimals;
 *   - d = 100 for bonds (PriceBasis.PER_100_FACE), 1 for equities (PriceBasis.PER_UNIT). The caller picks it;
 *   - TIPS (ofTips): d = 100, and each side is scaled by the IndexRatio at its own settlement date;
 *   - options (ofOption, LM-686): d = 1, prices per share, and the sum is scaled by
 *     ContractMultiplier.contractMultiplier(security), so a caller never multiplies by the multiplier;
 *   - no entries gives exactly BigDecimal.ZERO;
 *   - no lot selection or matching: the entries are summed as given, in any order, with no sorting, netting or
 *     quantity checks.
 *
 * IndexRatio is valuation-service's rule for PROFIT_LOSS (REFERENCE_CPI and INDEX_RATIO in measure.proto):
 *   RefCPI = CPI(m-3) + (d - 1) / days_in_month * (CPI(m-2) - CPI(m-3)), rounded to 5 decimals, HALF_UP,
 *   for settlement month m and day d; IndexRatio = RefCPI / base_cpi, rounded to 5 decimals, HALF_UP, unfloored.
 * A missing CPI-U month throws MissingCpiError. It never falls back to 0, the clean price or a nearby month, and
 * the Appendix B unpublished-month fill is the caller's: pass the filled index as that month's reading.
 *
 * The result is not rounded. Compare with compareTo() or print with toPlainString().
 */
public final class RealizedProfitLoss {
    static final int CPI_SCALE = 5;

    private RealizedProfitLoss() {}

    /** d in (sale_price / d - lot_price / d) * matched_quantity. */
    public enum PriceBasis {
        /** d = 100: bonds, prices per 100 face. */
        PER_100_FACE(BigDecimal.valueOf(100)),
        /** d = 1: equities, prices per share. */
        PER_UNIT(BigDecimal.ONE);

        private final BigDecimal divisor;

        PriceBasis(BigDecimal divisor) {
            this.divisor = divisor;
        }

        public BigDecimal divisor() {
            return divisor;
        }
    }

    /**
     * One FIFO match, already made by the caller: the quantity a sale closes from one lot, at the sale's and the
     * lot's clean prices (TaxLotProto.price), in the security's price convention. Settlement dates are used only by
     * ofTips.
     */
    public record Entry(BigDecimal salePrice, BigDecimal lotPrice, BigDecimal matchedQuantity,
                        LocalDate saleSettlementDate, LocalDate lotSettlementDate) {
        public Entry {
            Objects.requireNonNull(salePrice, "salePrice");
            Objects.requireNonNull(lotPrice, "lotPrice");
            Objects.requireNonNull(matchedQuantity, "matchedQuantity");
            Objects.requireNonNull(saleSettlementDate, "saleSettlementDate");
            Objects.requireNonNull(lotSettlementDate, "lotSettlementDate");
        }
    }

    /** Non-TIPS. Settlement dates are ignored. An empty list gives BigDecimal.ZERO. */
    public static BigDecimal of(List<Entry> entries, PriceBasis basis) {
        Objects.requireNonNull(entries, "entries");
        Objects.requireNonNull(basis, "basis");
        BigDecimal total = BigDecimal.ZERO;
        for (Entry entry : entries) {
            Objects.requireNonNull(entry, "entry");
            total = total.add(entry.salePrice().subtract(entry.lotPrice()).multiply(entry.matchedQuantity()));
        }
        return total.divide(basis.divisor());
    }

    /**
     * Options (LM-686): sum of (sale_price - lot_price) * matched_quantity * multiplier, with prices per share of
     * the underlier, quantities in contracts and multiplier = {@link ContractMultiplier#contractMultiplier}.
     * E.g. 4 contracts bought at 1.42 and sold at 2.00, multiplier 100: (2.00 - 1.42) * 4 * 100 = 232.
     * Settlement dates are ignored. An empty list gives BigDecimal.ZERO; the security is still checked.
     *
     * @throws ModelValidationException on field option_details.multiplier when the option's multiplier is unset,
     *                                  zero or negative
     */
    public static BigDecimal ofOption(List<Entry> entries, SecurityProto security) {
        Objects.requireNonNull(entries, "entries");
        Objects.requireNonNull(security, "security");
        BigDecimal multiplier = ContractMultiplier.contractMultiplier(security);
        if (entries.isEmpty()) return BigDecimal.ZERO;
        return of(entries, PriceBasis.PER_UNIT).multiply(multiplier);
    }

    /**
     * TIPS, d = 100: sum of (sale_price / 100 * IndexRatio(sale settlement) - lot_price / 100 *
     * IndexRatio(lot settlement)) * matched_quantity, with prices on the real basis.
     *
     * @param baseCpi the security's tips_extension.base_cpi; must be positive
     * @param cpiU    CPI-U readings by month; months no settlement date needs are ignored
     * @throws MissingCpiError          when any entry's sale or lot side needs a month cpiU lacks. Every month is
     *                                  checked before anything is summed; no value is returned.
     * @throws ModelValidationException on field base_cpi when baseCpi is null, zero or negative
     */
    public static BigDecimal ofTips(List<Entry> entries, BigDecimal baseCpi, Map<YearMonth, BigDecimal> cpiU) {
        Objects.requireNonNull(entries, "entries");
        Objects.requireNonNull(cpiU, "cpiU");
        if (baseCpi == null || baseCpi.signum() <= 0) {
            throw new ModelValidationException(List.of(ModelValidationException.violation(
                    "base_cpi", null, "base_cpi must be positive, got " + baseCpi)));
        }

        // Every index ratio first, so a missing month throws before any sum.
        List<BigDecimal[]> ratios = new ArrayList<>(entries.size());
        for (Entry entry : entries) {
            Objects.requireNonNull(entry, "entry");
            ratios.add(new BigDecimal[]{
                    indexRatio(entry.saleSettlementDate(), baseCpi, cpiU, MissingCpiError.Side.SALE),
                    indexRatio(entry.lotSettlementDate(), baseCpi, cpiU, MissingCpiError.Side.LOT)});
        }

        BigDecimal total = BigDecimal.ZERO;
        for (int i = 0; i < entries.size(); i++) {
            Entry entry = entries.get(i);
            BigDecimal sale = entry.salePrice().multiply(ratios.get(i)[0]);
            BigDecimal lot = entry.lotPrice().multiply(ratios.get(i)[1]);
            total = total.add(sale.subtract(lot).multiply(entry.matchedQuantity()));
        }
        return total.divide(PriceBasis.PER_100_FACE.divisor());
    }

    /** IndexRatio = referenceCpi / baseCpi, rounded to 5 decimals, HALF_UP, unfloored. Not public API. */
    static BigDecimal indexRatio(LocalDate settlement, BigDecimal baseCpi, Map<YearMonth, BigDecimal> cpiU,
                                 MissingCpiError.Side side) {
        return referenceCpi(settlement, cpiU, side).divide(baseCpi, CPI_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * RefCPI = CPI(m-3) + (d - 1) / days_in_month * (CPI(m-2) - CPI(m-3)), rounded to 5 decimals, HALF_UP, for
     * settlement month m and day d. Not public API: the rule is specified once, in measure.proto REFERENCE_CPI.
     */
    static BigDecimal referenceCpi(LocalDate settlement, Map<YearMonth, BigDecimal> cpiU, MissingCpiError.Side side) {
        YearMonth m = YearMonth.from(settlement);
        BigDecimal low = reading(cpiU, m.minusMonths(3), side, settlement);
        BigDecimal high = reading(cpiU, m.minusMonths(2), side, settlement);
        BigDecimal daysInMonth = BigDecimal.valueOf(m.lengthOfMonth());
        // (low * days_in_month + (d - 1) * (high - low)) / days_in_month, rounded once.
        BigDecimal numerator = low.multiply(daysInMonth)
                .add(BigDecimal.valueOf(settlement.getDayOfMonth() - 1L).multiply(high.subtract(low)));
        return numerator.divide(daysInMonth, CPI_SCALE, RoundingMode.HALF_UP);
    }

    private static BigDecimal reading(Map<YearMonth, BigDecimal> cpiU, YearMonth month, MissingCpiError.Side side,
                                      LocalDate settlement) {
        BigDecimal value = cpiU.get(month);
        if (value == null)
            throw new MissingCpiError(month, side, settlement);
        return value;
    }
}
