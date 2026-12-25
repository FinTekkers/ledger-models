package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.corporate_action.DividendProto;
import fintekkers.models.security.index.IndexTypeProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.valuation.OptionDividendInput;
import fintekkers.requests.valuation.OptionDividendsInput;
import fintekkers.requests.valuation.OptionInput;
import fintekkers.requests.valuation.OptionInputsUsedProto;
import fintekkers.requests.valuation.ProductInput;
import fintekkers.requests.valuation.SecurityBasedCurveInput;
import fintekkers.requests.valuation.ValuationResponseProto;
import org.junit.jupiter.api.Test;
import testutil.Decimals;
import testutil.Options;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-691: OptionInput's caller-supplied market data (underlier_price,
 * rate_curve, dividends), OptionInputsUsedProto, and the option input type's
 * accepts kinds. The .hex fixtures are shared with Python, Rust and JS.
 */
class OptionMarketDataInputsTest {

    private static final Path WIRE = Path.of("..", "test-fixtures", "wire", "lm691-option-market-data");
    private static final HexFormat HEX = HexFormat.of();

    private static byte[] fixture(String name) throws IOException {
        return HEX.parseHex(Files.readString(WIRE.resolve(name), StandardCharsets.UTF_8).trim());
    }

    private static LocalDateProto date(int year, int month, int day) {
        return LocalDateProto.newBuilder().setYear(year).setMonth(month).setDay(day).build();
    }

    private static OptionDividendInput dividend(LocalDateProto exDate, String amount, boolean projected) {
        return OptionDividendInput.newBuilder()
                .setDividend(DividendProto.newBuilder().setExDate(exDate).setAmount(Decimals.decimal(amount)))
                .setProjected(projected).build();
    }

    /** Announced 0.26 on 2027-02-09, then projected 0.26 on 2027-05-11. */
    private static List<OptionDividendInput> twoDividends() {
        return List.of(dividend(date(2027, 2, 9), "0.26", false), dividend(date(2027, 5, 11), "0.26", true));
    }

    private static OptionInput.Builder noneSet() {
        return OptionInput.newBuilder().setSecurity(Options.amazonCall()).setUnitPrice(Decimals.decimal("1.42"));
    }

    private static ProductInput allSet() {
        return ProductInput.newBuilder().setOption(noneSet()
                .setUnderlierPrice(Decimals.decimal("187.42"))
                .setRateCurve(SecurityBasedCurveInput.newBuilder().setIndex(IndexTypeProto.US_TREASURY)
                        .setReferenceDate(date(2026, 12, 24)))
                .setDividends(OptionDividendsInput.newBuilder().addAllDividends(twoDividends()))).build();
    }

    // ---------- Metric 1: OptionInput round-trips, unset reads as unset ----------

    @Test
    void allThreeFieldsRoundTrip() throws InvalidProtocolBufferException {
        ProductInput in = allSet();
        OptionInput back = ProductInput.parseFrom(in.toByteArray()).getOption();
        assertTrue(back.hasUnderlierPrice());
        assertEquals("187.42", Decimals.text(back.getUnderlierPrice()));
        assertTrue(back.hasRateCurve());
        assertEquals(IndexTypeProto.US_TREASURY, back.getRateCurve().getIndex());
        assertTrue(back.hasDividends());
        assertEquals(twoDividends(), back.getDividends().getDividendsList());
        assertEquals(in.getOption(), back);
    }

    @Test
    void noneSetReadsAsUnsetNotZeroOrEmpty() throws InvalidProtocolBufferException {
        OptionInput back = ProductInput.parseFrom(ProductInput.newBuilder().setOption(noneSet()).build().toByteArray())
                .getOption();
        assertFalse(back.hasUnderlierPrice());
        assertFalse(back.hasRateCurve());
        assertFalse(back.hasDividends());
        assertEquals("1.42", Decimals.text(back.getUnitPrice()));
    }

    @Test
    void emptyDividendsWrapperIsPresentAndEmpty() throws InvalidProtocolBufferException {
        OptionInput back = ProductInput.parseFrom(ProductInput.newBuilder()
                .setOption(noneSet().setDividends(OptionDividendsInput.getDefaultInstance())).build().toByteArray())
                .getOption();
        assertTrue(back.hasDividends());
        assertEquals(0, back.getDividends().getDividendsCount());
    }

    // ---------- Metric 2: the inputs-used block ----------

    @Test
    void inputsUsedRoundTripsWithProjectedFalseAndTrue() throws InvalidProtocolBufferException {
        ValuationResponseProto in = ValuationResponseProto.newBuilder().setOptionInputsUsed(OptionInputsUsedProto
                .newBuilder().addAllDividends(twoDividends()).setPriceDate(date(2026, 12, 24))).build();
        OptionInputsUsedProto back = ValuationResponseProto.parseFrom(in.toByteArray()).getOptionInputsUsed();
        assertEquals(2, back.getDividendsCount());
        assertFalse(back.getDividends(0).getProjected());
        assertTrue(back.getDividends(1).getProjected());
        assertEquals(date(2027, 2, 9), back.getDividends(0).getDividend().getExDate());
        assertEquals(date(2027, 5, 11), back.getDividends(1).getDividend().getExDate());
        assertEquals("0.26", Decimals.text(back.getDividends(0).getDividend().getAmount()));
        assertEquals("0.26", Decimals.text(back.getDividends(1).getDividend().getAmount()));
        assertEquals(date(2026, 12, 24), back.getPriceDate());
        assertEquals(in.getOptionInputsUsed(), back);
    }

    // ---------- Metrics 1 and 2: the shared fixtures ----------

    @Test
    void sharedFixturesDecodeAndReencodeToTheSameBytes() throws IOException {
        byte[] all = fixture("all-set.hex");
        ProductInput allIn = ProductInput.parseFrom(all);
        assertTrue(allIn.getOption().hasUnderlierPrice() && allIn.getOption().hasRateCurve()
                && allIn.getOption().hasDividends());
        assertEquals("187.42", Decimals.text(allIn.getOption().getUnderlierPrice()));
        assertEquals(2, allIn.getOption().getRateCurve().getPointsCount());
        assertArrayEquals(all, allIn.toByteArray());

        byte[] used = fixture("inputs-used.hex");
        OptionInputsUsedProto usedIn = ValuationResponseProto.parseFrom(used).getOptionInputsUsed();
        assertEquals(twoDividends(), usedIn.getDividendsList());
        assertEquals(date(2026, 12, 24), usedIn.getPriceDate());
        assertArrayEquals(used, ValuationResponseProto.parseFrom(used).toByteArray());
    }

    /** Guardrail 2: none-set.hex was encoded by the bindings before LM-691. */
    @Test
    void preLm691BytesDecodeUnsetAndNoneSetEncodesToThem() throws IOException {
        byte[] before = fixture("none-set.hex");
        ProductInput old = ProductInput.parseFrom(before);
        assertFalse(old.getOption().hasUnderlierPrice());
        assertFalse(old.getOption().hasRateCurve());
        assertFalse(old.getOption().hasDividends());
        ProductInput rebuilt = ProductInput.newBuilder().setOption(OptionInput.newBuilder()
                .setSecurity(SecurityProto.newBuilder().setProductType(ProductTypeProto.EQUITY_VANILLA))
                .setUnitPrice(Decimals.decimal("1.42"))).build();
        assertArrayEquals(before, rebuilt.toByteArray());
        ProductInputs.checkProductInput(old);
    }

    /** Guardrail 2: an option with none of the new fields passes checkProductInput and forSecurity. */
    @Test
    void quotedPriceCallersAreUnchanged() {
        ProductInputs.checkProductInput(ProductInput.newBuilder().setOption(noneSet()).build());
        ProductInput built = ProductInputs.forSecurity(Options.amazonCall(),
                PriceProto.newBuilder().setPrice(Decimals.decimal("1.42")).build(), MarketData.NONE);
        assertFalse(built.getOption().hasUnderlierPrice());
        assertFalse(built.getOption().hasRateCurve());
        assertFalse(built.getOption().hasDividends());
    }

    // ---------- Metric 3: the option input type's market data ----------

    @Test
    void marketDataForAnOptionHasTheThreeKinds() {
        List<MarketDataKind> kinds = ProductInputs.marketDataFor(Options.amazonCall());
        assertTrue(kinds.containsAll(Set.of(MarketDataKind.RATE_CURVE, MarketDataKind.DIVIDENDS,
                MarketDataKind.UNDERLIER_PRICE)), kinds.toString());
        assertEquals(List.of(), ProductInputs.requiredMarketData(Options.amazonCall()));
    }

    @Test
    void everyKindHasAFieldAndAPresenceRule() {
        ProductInput none = ProductInput.newBuilder().setOption(noneSet()).build();
        ProductInput all = allSet();
        for (MarketDataKind kind : MarketDataKind.values()) {
            assertFalse(ProductInputs.fieldOf(kind).isEmpty(), kind.name());
            assertFalse(ProductInputs.has(none, kind), kind.name());
        }
        assertEquals("underlier_price", ProductInputs.fieldOf(MarketDataKind.UNDERLIER_PRICE));
        assertEquals("rate_curve", ProductInputs.fieldOf(MarketDataKind.RATE_CURVE));
        assertEquals("dividends", ProductInputs.fieldOf(MarketDataKind.DIVIDENDS));
        for (MarketDataKind kind : List.of(MarketDataKind.UNDERLIER_PRICE, MarketDataKind.RATE_CURVE,
                MarketDataKind.DIVIDENDS)) {
            assertTrue(ProductInputs.has(all, kind), kind.name());
        }
    }

    @Test
    void aKindInBothRequiresAndAcceptsIsARegistryError() {
        JsonObject section = new Gson().fromJson("{\"entries\": [{\"node\": \"OPTION\", \"input_type\": \"option\","
                + " \"requires\": [\"DIVIDENDS\"], \"accepts\": [\"DIVIDENDS\"]}], \"unpriced\": []}", JsonObject.class);
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> ProductInputs.parse(section));
        assertTrue(e.getMessage().contains("DIVIDENDS"), e.getMessage());
    }

    // ---------- Metric 4: the option input type's measures ----------

    /** LM-689's option measures, written out (never read from the catalog). */
    private static final List<MeasureProto> LM689_MEASURES = List.of(
            MeasureProto.MODEL_PRICE, MeasureProto.IMPLIED_VOLATILITY, MeasureProto.DELTA, MeasureProto.GAMMA,
            MeasureProto.VEGA, MeasureProto.THETA, MeasureProto.RHO, MeasureProto.DELTA_SHARES);

    /**
     * The option input type reaches every LM-689 measure: once the catalog
     * marks them implemented (valuation-service VS-262), measuresForInputType
     * returns them. While they are implemented false it returns only
     * MARKET_VALUE, the measures-for-input-type.json option row.
     */
    @Test
    void optionInputTypeReachesTheLm689Measures() throws IOException {
        JsonArray measures;
        try (var r = Files.newBufferedReader(Path.of("..", "ledger-models-protos", "catalog", "measures.json"))) {
            measures = new Gson().fromJson(r, JsonObject.class).getAsJsonArray("measures");
        }
        assertEquals(List.of(MeasureProto.MARKET_VALUE), ProductInputs.measuresForInputType(measures, "option"));
        for (JsonElement e : measures) {
            JsonObject m = e.getAsJsonObject();
            if (LM689_MEASURES.contains(MeasureProto.valueOf(m.get("name").getAsString()))) m.addProperty("implemented", true);
        }
        List<MeasureProto> expected = new ArrayList<>(List.of(MeasureProto.MARKET_VALUE));
        expected.addAll(LM689_MEASURES);
        assertEquals(expected, ProductInputs.measuresForInputType(measures, "option"));
    }
}
