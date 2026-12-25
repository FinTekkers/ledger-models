package common.models.taxLot;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import common.models.errors.MissingCpiError;
import common.models.errors.MissingMarketDataError;
import common.models.errors.ModelValidationException;
import common.models.security.MarketDataKind;
import common.models.taxLot.RealizedProfitLoss.Entry;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import org.junit.jupiter.api.Test;
import testutil.Options;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static common.models.taxLot.RealizedProfitLoss.PriceBasis.PER_100_FACE;
import static common.models.taxLot.RealizedProfitLoss.PriceBasis.PER_UNIT;
import static org.junit.jupiter.api.Assertions.*;

/** LM-623: REALIZED_PROFIT_LOSS from FIFO matches the caller has already made. */
class RealizedProfitLossTest {
    private static final LocalDate TRADE = LocalDate.of(2026, 3, 16);
    private static final LocalDate LOT_SETTLES = LocalDate.of(2026, 3, 16);
    private static final LocalDate SALE_SETTLES = LocalDate.of(2026, 9, 15);
    private static final BigDecimal BASE_CPI = new BigDecimal("300");

    private static Entry entry(String sale, String lot, String quantity) {
        return new Entry(new BigDecimal(sale), new BigDecimal(lot), new BigDecimal(quantity), TRADE, TRADE);
    }

    private static Entry tipsEntry(String sale, String lot, String quantity, LocalDate saleSettles, LocalDate lotSettles) {
        return new Entry(new BigDecimal(sale), new BigDecimal(lot), new BigDecimal(quantity), saleSettles, lotSettles);
    }

    /** Lot settling 2026-03-16 needs Dec 2025 and Jan 2026; sale settling 2026-09-15 needs Jun and Jul 2026. */
    private static Map<YearMonth, BigDecimal> readings() {
        Map<YearMonth, BigDecimal> cpiU = new HashMap<>();
        cpiU.put(YearMonth.of(2025, 12), new BigDecimal("310"));
        cpiU.put(YearMonth.of(2026, 1), new BigDecimal("311"));
        cpiU.put(YearMonth.of(2026, 6), new BigDecimal("318"));
        cpiU.put(YearMonth.of(2026, 7), new BigDecimal("320"));
        return cpiU;
    }

    private static void assertExactly(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), "expected " + expected + ", got " + actual.toPlainString());
    }

    /** LM-686 metric 1: 4 Amazon 265 calls bought at 1.42 and sold at 2.00, multiplier 100. */
    @Test
    void optionIsScaledByTheContractMultiplier() {
        assertExactly("232", RealizedProfitLoss.ofOption(List.of(entry("2.00", "1.42", "4")), Options.amazonCall()));
        // Two lots, FIFO: (2.00 - 1.42) x 3 x 100 + (2.00 - 1.50) x 1 x 100.
        assertExactly("224", RealizedProfitLoss.ofOption(
                List.of(entry("2.00", "1.42", "3"), entry("2.00", "1.50", "1")), Options.amazonCall()));
        assertSame(BigDecimal.ZERO, RealizedProfitLoss.ofOption(List.of(), Options.amazonCall()));
    }

    /** A stock through ofOption is multiplied by exactly 1: the same as of(entries, PER_UNIT). */
    @Test
    void stockThroughOfOptionEqualsPerUnit() {
        SecurityProto stock = SecurityProto.newBuilder().setProductType(ProductTypeProto.COMMON_STOCK).build();
        List<Entry> entries = List.of(entry("101", "98", "100"), entry("101", "100", "50"));
        assertEquals(RealizedProfitLoss.of(entries, PER_UNIT), RealizedProfitLoss.ofOption(entries, stock));
    }

    /** LM-686 metric 3: the multiplier comes only from contractMultiplier, so a missing one is the typed error. */
    @Test
    void optionWithNoMultiplierRaisesTheTypedInputError() {
        SecurityProto noMultiplier = Options.option(Options.amazonCallDetails().clearMultiplier());
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> RealizedProfitLoss.ofOption(List.of(entry("2.00", "1.42", "4")), noMultiplier));
        assertEquals("option_details.multiplier", e.getField());
        // Checked even with no entries.
        assertThrows(ModelValidationException.class, () -> RealizedProfitLoss.ofOption(List.of(), noMultiplier));
    }

    @Test
    void equityGoldenFifo() {
        // Buy 100 at 98, buy 100 at 100, sell 150 at 101, matched FIFO: (101 - 98) x 100 + (101 - 100) x 50.
        BigDecimal result = RealizedProfitLoss.of(List.of(entry("101", "98", "100"), entry("101", "100", "50")), PER_UNIT);

        assertExactly("350", result);
    }

    @Test
    void tipsGoldenEachSideOwnIndexRatio() {
        // Hand-computed by the LM-585 formula with valuation-service's IndexRatio rule (REFERENCE_CPI and
        // INDEX_RATIO in measure.proto: 5 decimals, HALF_UP):
        //   lot  2026-03-16: RefCPI = 310 + 15/31 x (311 - 310) = 310.483870... -> 310.48387;
        //                    IR = 310.48387 / 300 = 1.0349462... -> 1.03495
        //   sale 2026-09-15: RefCPI = 318 + 14/30 x (320 - 318) = 318.933333... -> 318.93333;
        //                    IR = 318.93333 / 300 = 1.0631111 -> 1.06311
        //   (101.25 / 100 x 1.06311 - 99.5 / 100 x 1.03495) x 10,000 = (1.076398875 - 1.02977525) x 10,000
        //   = 466.23625
        Map<YearMonth, BigDecimal> cpiU = readings();
        assertExactly("1.03495", RealizedProfitLoss.indexRatio(LOT_SETTLES, BASE_CPI, cpiU, MissingCpiError.Side.LOT));
        assertExactly("1.06311", RealizedProfitLoss.indexRatio(SALE_SETTLES, BASE_CPI, cpiU, MissingCpiError.Side.SALE));

        BigDecimal result = RealizedProfitLoss.ofTips(
                List.of(tipsEntry("101.25", "99.5", "10000", SALE_SETTLES, LOT_SETTLES)), BASE_CPI, cpiU);

        BigDecimal expected = new BigDecimal("466.23625");
        assertTrue(result.subtract(expected).abs().compareTo(new BigDecimal("1e-9")) <= 0,
                "expected " + expected + " within 1e-9, got " + result.toPlainString());
        // Clean only, with no index ratio: (101.25 - 99.5) / 100 x 10,000 = 175.
        BigDecimal cleanOnly = RealizedProfitLoss.of(List.of(entry("101.25", "99.5", "10000")), PER_100_FACE);
        assertExactly("175", cleanOnly);
        assertNotEquals(0, result.compareTo(cleanOnly));
    }

    @Test
    void indexRatioMatchesTheLm405WorkedExample() throws IOException {
        // Parity with valuation-service's rule: the reference CPIs and index ratios LM-405 published for
        // 912810RL4, re-derived from the same owner-supplied inputs.
        JsonObject example = JsonParser.parseString(
                Files.readString(Path.of("..", "test-fixtures", "tips", "912810RL4.json"))).getAsJsonObject();
        Map<YearMonth, BigDecimal> cpiU = new HashMap<>();
        for (JsonElement reading : example.getAsJsonObject("cpi_u_nsa").getAsJsonArray("readings")) {
            JsonObject r = reading.getAsJsonObject();
            cpiU.put(YearMonth.of(r.get("year").getAsInt(), r.get("month").getAsInt()), new BigDecimal(r.get("value").getAsString()));
        }
        BigDecimal baseCpi = new BigDecimal(example.getAsJsonObject("security").get("base_cpi").getAsString());
        JsonObject expected = example.getAsJsonObject("expected");
        LocalDate lot = LocalDate.parse(example.getAsJsonObject("lot").get("settlement_date").getAsString());
        LocalDate valuation = LocalDate.parse(example.getAsJsonObject("valuation").get("date").getAsString());

        assertExactly(expected.get("lot_reference_cpi").getAsString(),
                RealizedProfitLoss.referenceCpi(lot, cpiU, MissingCpiError.Side.LOT));
        assertExactly(expected.get("lot_index_ratio").getAsString(),
                RealizedProfitLoss.indexRatio(lot, baseCpi, cpiU, MissingCpiError.Side.LOT));
        assertExactly(expected.get("valuation_reference_cpi").getAsString(),
                RealizedProfitLoss.referenceCpi(valuation, cpiU, MissingCpiError.Side.SALE));
        assertExactly(expected.get("valuation_index_ratio").getAsString(),
                RealizedProfitLoss.indexRatio(valuation, baseCpi, cpiU, MissingCpiError.Side.SALE));
    }

    @Test
    void missingCpiThrowsTyped() {
        // Jan 2026 is the lot's m-2.
        Map<YearMonth, BigDecimal> cpiU = readings();
        cpiU.remove(YearMonth.of(2026, 1));
        List<Entry> entries = List.of(tipsEntry("101.25", "99.5", "10000", SALE_SETTLES, LOT_SETTLES));

        MissingCpiError error = assertThrows(MissingCpiError.class, () -> RealizedProfitLoss.ofTips(entries, BASE_CPI, cpiU));

        assertEquals(YearMonth.of(2026, 1), error.getMonth());
        assertEquals(MissingCpiError.Side.LOT, error.getSide());
        assertEquals(LOT_SETTLES, error.getSettlementDate());
    }

    @Test
    void missingCpiOnSecondEntrySaleSideThrowsBeforeAnySum() {
        // Entry 1 has every reading. Entry 2's sale settles 2026-12-15, whose m-3 (Sep 2026) is missing.
        LocalDate lateSale = LocalDate.of(2026, 12, 15);
        Map<YearMonth, BigDecimal> cpiU = readings();
        cpiU.put(YearMonth.of(2026, 10), new BigDecimal("322"));
        List<Entry> entries = List.of(
                tipsEntry("101.25", "99.5", "10000", SALE_SETTLES, LOT_SETTLES),
                tipsEntry("102", "99.5", "5000", lateSale, LOT_SETTLES));

        MissingCpiError error = assertThrows(MissingCpiError.class, () -> RealizedProfitLoss.ofTips(entries, BASE_CPI, cpiU));

        assertEquals(MissingCpiError.Side.SALE, error.getSide());
        assertEquals(YearMonth.of(2026, 9), error.getMonth());
        assertEquals(lateSale, error.getSettlementDate());
        // LS-282 maps it through the existing type.
        MissingMarketDataError asMarketData = error;
        assertEquals(MarketDataKind.CPI_U, asMarketData.getKind());
        assertEquals("tips.cpi", asMarketData.getField());
        assertTrue(error.getMessage().contains("2026-09") && error.getMessage().contains("SALE"), error.getMessage());
    }

    @Test
    void missingM3WithM2PresentThrows() {
        // Dec 2025 is the lot's m-3; Jan 2026 (m-2) is present. No fallback to the nearby month.
        Map<YearMonth, BigDecimal> cpiU = readings();
        cpiU.remove(YearMonth.of(2025, 12));
        List<Entry> entries = List.of(tipsEntry("101.25", "99.5", "10000", SALE_SETTLES, LOT_SETTLES));

        MissingCpiError error = assertThrows(MissingCpiError.class, () -> RealizedProfitLoss.ofTips(entries, BASE_CPI, cpiU));

        assertEquals(YearMonth.of(2025, 12), error.getMonth());
        assertEquals(MissingCpiError.Side.LOT, error.getSide());
    }

    @Test
    void emptyIsZero() {
        assertExactly("0", RealizedProfitLoss.of(List.of(), PER_UNIT));
        assertExactly("0", RealizedProfitLoss.of(List.of(), PER_100_FACE));
        assertExactly("0", RealizedProfitLoss.ofTips(List.of(), BASE_CPI, Map.of()));
    }

    @Test
    void entriesAreSummedAsGivenWithNoMatching() {
        // A loss before a gain: (95 - 100) x 10 + (101 - 98) x 20 = -50 + 60. No sorting or netting.
        assertExactly("10", RealizedProfitLoss.of(List.of(entry("95", "100", "10"), entry("101", "98", "20")), PER_UNIT));

        // Two entries on the same 100-share lot price closing 150 in all: summed as given, no lot check.
        assertExactly("300", RealizedProfitLoss.of(List.of(entry("102", "100", "100"), entry("102", "100", "50")), PER_UNIT));
    }

    @Test
    void baseCpiMustBePositive() {
        List<Entry> entries = List.of(tipsEntry("101.25", "99.5", "10000", SALE_SETTLES, LOT_SETTLES));
        for (BigDecimal bad : new BigDecimal[]{null, BigDecimal.ZERO, new BigDecimal("-1")}) {
            ModelValidationException error = assertThrows(ModelValidationException.class,
                    () -> RealizedProfitLoss.ofTips(entries, bad, readings()));
            assertEquals("base_cpi", error.getField());
        }
    }

    @Test
    void existingMissingMarketDataMessageIsUnchanged() {
        MissingMarketDataError error = new MissingMarketDataError("tips", MarketDataKind.CPI_U, "tips.cpi", null);
        assertEquals("missing market data CPI_U for input type tips", error.getViolations().get(0).getMessage());
    }
}
