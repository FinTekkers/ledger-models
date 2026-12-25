package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import common.models.errors.ModelValidationException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.security.ProductTypeProto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-521: MeasureSupport.of follows catalog/measures.json applies_to and
 * implemented for every measure, the same rule as Rust. The expected status is
 * derived here from ledger-models-protos' catalog and hierarchy.json, never
 * from a list in code.
 */
class MeasureSupportTest {

    private static final Path PROTOS = Path.of("..", "ledger-models-protos");

    private static JsonObject readJson(Path path) throws IOException {
        try (Reader r = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    /** {@code leaf} and its ancestors, walked from hierarchy.json parent links. */
    private static Set<String> lineage(String leaf) throws IOException {
        JsonObject types = readJson(PROTOS.resolve("hierarchy.json")).getAsJsonObject("product_types");
        Set<String> out = new HashSet<>();
        for (String node = leaf; node != null; ) {
            out.add(node);
            JsonElement parent = types.getAsJsonObject(node).get("parent");
            node = parent == null || parent.isJsonNull() ? null : parent.getAsString();
        }
        return out;
    }

    @Test
    void corpBondStatusFollowsTheCatalog() throws IOException {
        Set<String> covering = lineage("CORP_BOND");
        Set<MeasureSupport> seen = EnumSet.noneOf(MeasureSupport.class);
        boolean precedence = false;
        for (JsonElement e : readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures")) {
            JsonObject m = e.getAsJsonObject();
            String name = m.get("name").getAsString();
            assertTrue(Stream.of(MeasureProto.values()).anyMatch(v -> v.name().equals(name)),
                    name + " is not a MeasureProto name");
            boolean covered = false;
            for (JsonElement n : m.getAsJsonArray("applies_to")) covered |= covering.contains(n.getAsString());
            boolean implemented = m.get("implemented").getAsBoolean();
            // LM-595: not_implemented_for covering the product type also means NOT_IMPLEMENTED.
            if (m.has("not_implemented_for")) {
                for (JsonElement n : m.getAsJsonArray("not_implemented_for")) implemented &= !covering.contains(n.getAsString());
            }
            MeasureSupport expected = !covered ? MeasureSupport.NOT_APPLICABLE
                    : !implemented ? MeasureSupport.NOT_IMPLEMENTED
                    : MeasureSupport.SUPPORTED;
            assertEquals(expected, MeasureSupport.of(MeasureProto.valueOf(name), ProductTypeProto.CORP_BOND), name);
            precedence |= !covered && !implemented;
            seen.add(expected);
        }
        assertTrue(precedence, "no entry is both implemented: false and not applicable to CORP_BOND");
        assertEquals(EnumSet.allOf(MeasureSupport.class), seen);
    }

    @Test
    void reasonConstantsAndToString() {
        assertEquals("not implemented", MeasureSupport.REASON_NOT_IMPLEMENTED);
        assertEquals("not applicable", MeasureSupport.REASON_NOT_APPLICABLE);
        assertEquals(MeasureSupport.REASON_NOT_IMPLEMENTED, MeasureSupport.NOT_IMPLEMENTED.toString());
        assertEquals(MeasureSupport.REASON_NOT_APPLICABLE, MeasureSupport.NOT_APPLICABLE.toString());
        assertEquals(MeasureSupport.REASON_NOT_IMPLEMENTED, MeasureSupport.NOT_IMPLEMENTED.reason());
        assertEquals(MeasureSupport.REASON_NOT_APPLICABLE, MeasureSupport.NOT_APPLICABLE.reason());
        assertNull(MeasureSupport.SUPPORTED.reason());
        assertEquals("supported", MeasureSupport.SUPPORTED.toString());
    }

    @Test
    void productTypeOutsideTheHierarchyIsAnError() {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> MeasureSupport.of(MeasureProto.DV01, ProductTypeProto.PRODUCT_TYPE_UNKNOWN));
        assertEquals(1, e.getViolations().size());
        assertEquals("product_type", e.getViolations().get(0).getField());
    }

    // ---------- LM-529: AGENCY answers exactly as CORP_BOND ----------

    /** Every MeasureProto value from the generated enum, never from catalog keys. */
    private static Stream<MeasureProto> allMeasures() {
        return Stream.of(MeasureProto.values()).filter(m -> m != MeasureProto.UNRECOGNIZED);
    }

    @Test
    void agencyMatchesCorpBondForEveryMeasure() {
        allMeasures().forEach(m -> assertEquals(
                MeasureSupport.of(m, ProductTypeProto.CORP_BOND), MeasureSupport.of(m, ProductTypeProto.AGENCY), m.name()));
    }

    @Test
    void agencyParityIsNotVacuous() {
        assertTrue(allMeasures().anyMatch(m -> MeasureSupport.of(m, ProductTypeProto.CORP_BOND) == MeasureSupport.SUPPORTED),
                "no measure is SUPPORTED for CORP_BOND");
        // The one catalog row that lists leaves, edited by hand in LM-529.
        assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.AGENCY));
        assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.CORP_BOND));
    }

    /** LM-536 adds these leaves to ADJUSTED_COST_BASIS applies_to. */
    private static final Set<String> LM536_ACB_LEAVES =
            Set.of("TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF");

    @Test
    void lm536LeavesNowSupportAdjustedCostBasis() {
        for (String product : LM536_ACB_LEAVES) {
            assertEquals(MeasureSupport.SUPPORTED,
                    MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.valueOf(product)), product);
        }
    }

    /** VS-232: valuation-service computes the LM-596 MBS cost basis. */
    @Test
    void mbsSupportsAdjustedCostBasis() {
        assertEquals(MeasureSupport.SUPPORTED,
                MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, ProductTypeProto.MORTGAGE_BACKED));
    }

    /** LM-686: MARKET_VALUE applies to OPTION, so an EQUITY_VANILLA option is SUPPORTED (valuation-service VS-258). */
    @Test
    void optionSupportsMarketValueOnly() {
        assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.MARKET_VALUE, ProductTypeProto.EQUITY_VANILLA));
        assertEquals(MeasureSupport.NOT_APPLICABLE,
                MeasureSupport.of(MeasureProto.YIELD_TO_MATURITY, ProductTypeProto.EQUITY_VANILLA));
    }

    /** LM-635: valuation-service VS-251 returns the MBS pool schedule. */
    @Test
    void mbsSupportsPresentValueCashflows() {
        assertEquals(MeasureSupport.SUPPORTED,
                MeasureSupport.of(MeasureProto.PRESENT_VALUE_CASHFLOWS, ProductTypeProto.MORTGAGE_BACKED));
    }

    /**
     * The catalog before LM-586 switched on the credit spreads and MBS risk:
     * each entry in test-fixtures/catalog/lm-586-before.json set back to its
     * "before".
     */
    private static JsonArray preLm586Measures() throws IOException {
        JsonObject entries = readJson(Path.of("..", "test-fixtures", "catalog", "lm-586-before.json"))
                .getAsJsonObject("catalog_entries");
        JsonArray measures = readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures");
        for (int i = 0; i < measures.size(); i++) {
            String name = measures.get(i).getAsJsonObject().get("name").getAsString();
            if (entries.has(name)) measures.set(i, entries.getAsJsonObject(name).get("before"));
        }
        return measures;
    }

    /**
     * LM-590: listed for MORTGAGE_BACKED with implemented false; never a bullet
     * value. Checked on the catalog as LM-590 left it: LM-586 switches it on.
     */
    @Test
    void weightedAverageLifeNotImplementedForMbsOnly() throws IOException {
        JsonArray measures = preLm586Measures();
        for (ProductTypeProto product : ProductTypeProto.values()) {
            if (product == ProductTypeProto.UNRECOGNIZED || product == ProductTypeProto.PRODUCT_TYPE_UNKNOWN) continue;
            MeasureSupport expected = product == ProductTypeProto.MORTGAGE_BACKED
                    ? MeasureSupport.NOT_IMPLEMENTED : MeasureSupport.NOT_APPLICABLE;
            assertEquals(expected, MeasureSupport.of(measures, MeasureProto.WEIGHTED_AVERAGE_LIFE, product), product.name());
        }
    }

    /**
     * LM-604 narrows mbs to MARKET_VALUE and YIELD_TO_MATURITY: these 9 no
     * longer reach MORTGAGE_BACKED. Listed by name, never derived from the catalog.
     */
    private static final Set<String> LM604_NOT_APPLICABLE_FOR_MBS = Set.of(
            "CURRENT_YIELD", "MACAULAY_DURATION", "PRESENT_VALUE", "PRESENT_VALUE_CASHFLOWS", "ACCRUED_INTEREST",
            "CONVEXITY", "DIRTY_PRICE", "MODIFIED_DURATION", "DV01");

    /**
     * LM-595 lists MBS on these 3 again, with not_implemented_for MORTGAGE_BACKED:
     * they answer NOT_IMPLEMENTED for MBS until the MBS engine computes them.
     */
    private static final Set<String> LM595_NOT_IMPLEMENTED_FOR_MBS = Set.of("MODIFIED_DURATION", "CONVEXITY", "DV01");

    /**
     * LM-635 lists MBS on PRESENT_VALUE_CASHFLOWS again: valuation-service
     * VS-251 returns the projected pool schedule, so it answers SUPPORTED.
     */
    private static final Set<String> LM635_SUPPORTED_FOR_MBS = Set.of("PRESENT_VALUE_CASHFLOWS");

    @Test
    void lm604MbsAnswersAreNotApplicable() throws IOException {
        JsonObject mbsBefore = readJson(Path.of("..", "test-fixtures", "catalog", "lm-529-before.json"))
                .getAsJsonObject("measure_support").getAsJsonObject("MORTGAGE_BACKED");
        assertEquals(9, LM604_NOT_APPLICABLE_FOR_MBS.size());
        for (String name : LM604_NOT_APPLICABLE_FOR_MBS) {
            assertEquals("SUPPORTED", mbsBefore.get(name).getAsString(), name);
            // LM-595 flips its 3 from NOT_APPLICABLE to NOT_IMPLEMENTED, and
            // LM-586 (owner ruling, 21 Dec) to SUPPORTED. LM-635 flips
            // PRESENT_VALUE_CASHFLOWS to SUPPORTED; see mbsSupportsPresentValueCashflows.
            MeasureSupport expected = LM595_NOT_IMPLEMENTED_FOR_MBS.contains(name) || LM635_SUPPORTED_FOR_MBS.contains(name)
                    ? MeasureSupport.SUPPORTED : MeasureSupport.NOT_APPLICABLE;
            assertEquals(expected,
                    MeasureSupport.of(MeasureProto.valueOf(name), ProductTypeProto.MORTGAGE_BACKED), name);
        }
        for (MeasureProto kept : new MeasureProto[] {MeasureProto.MARKET_VALUE, MeasureProto.YIELD_TO_MATURITY}) {
            assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(kept, ProductTypeProto.MORTGAGE_BACKED), kept.name());
        }
    }

    /**
     * Guardrail 2: every pre-LM-529 product type x measure answer is unchanged,
     * except ADJUSTED_COST_BASIS for the LM-536 leaves and MBS (VS-232) and the
     * LM-604 MBS answers.
     */
    @Test
    void preLm529AnswersAreUnchanged() throws IOException {
        JsonObject before = readJson(Path.of("..", "test-fixtures", "catalog", "lm-529-before.json"))
                .getAsJsonObject("measure_support");
        assertEquals(28, before.size());
        assertTrue(!before.has("AGENCY"));
        for (Map.Entry<String, JsonElement> product : before.entrySet()) {
            JsonObject row = product.getValue().getAsJsonObject();
            // LM-540 adds TAX_PROFIT_LOSS after the snapshot; see taxProfitLossMatchesAdjustedCostBasis.
            // LM-551 adds YIELD_TO_WORST and YIELD_TO_NEXT_CALL; see callYieldMeasuresSupportedForCreditBond.
            // LM-585 adds REALIZED_PROFIT_LOSS; see realizedProfitLossSupportedWhereProfitLossApplies.
            // LM-584 adds Z_SPREAD, G_SPREAD and CS01; see creditSpreadsNotImplementedOnTheThreeLeaves.
            // LM-590 adds WEIGHTED_AVERAGE_LIFE; see weightedAverageLifeNotImplementedForMbsOnly.
            // LM-668 adds MATURITY_PROFIT_LOSS and COUPON_INCOME; see lm668MeasuresNotImplementedOnBonds.
            // LM-676 adds DIVIDEND_INCOME; see lm676DividendIncomeNotImplementedOnStock.
            // LM-689 adds the eight option measures; see lm689OptionMeasuresSupportedOnEquityVanilla.
            assertEquals(allMeasures().filter(m -> m != MeasureProto.TAX_PROFIT_LOSS
                            && m != MeasureProto.YIELD_TO_WORST && m != MeasureProto.YIELD_TO_NEXT_CALL
                            && m != MeasureProto.REALIZED_PROFIT_LOSS && !CREDIT_SPREADS.containsKey(m)
                            && m != MeasureProto.WEIGHTED_AVERAGE_LIFE && !LM668_MEASURES.contains(m)
                            && m != MeasureProto.DIVIDEND_INCOME && !LM689_MEASURES.contains(m)).count(),
                    row.size(), product.getKey());
            for (Map.Entry<String, JsonElement> m : row.entrySet()) {
                if (m.getKey().equals("ADJUSTED_COST_BASIS") && LM536_ACB_LEAVES.contains(product.getKey())) continue;
                // VS-232: ADJUSTED_COST_BASIS applies to MBS; see mbsSupportsAdjustedCostBasis.
                if (m.getKey().equals("ADJUSTED_COST_BASIS") && product.getKey().equals("MORTGAGE_BACKED")) continue;
                if (product.getKey().equals("MORTGAGE_BACKED") && LM604_NOT_APPLICABLE_FOR_MBS.contains(m.getKey())) continue;
                // 20 Dec P&L revert: MBS dropped from PROFIT_LOSS and PROFIT_LOSS_PERCENT, as LM-604 did.
                if (product.getKey().equals("MORTGAGE_BACKED") && Set.of("PROFIT_LOSS", "PROFIT_LOSS_PERCENT").contains(m.getKey())) continue;
                assertEquals(MeasureSupport.valueOf(m.getValue().getAsString()),
                        MeasureSupport.of(MeasureProto.valueOf(m.getKey()), ProductTypeProto.valueOf(product.getKey())),
                        product.getKey() + " " + m.getKey());
            }
        }
    }

    // ---------- LM-668: MATURITY_PROFIT_LOSS and COUPON_INCOME ----------

    private static final Set<MeasureProto> LM668_MEASURES =
            EnumSet.of(MeasureProto.MATURITY_PROFIT_LOSS, MeasureProto.COUPON_INCOME);

    /** LM-689: the option measures, written out (never read from the catalog). */
    private static final Set<MeasureProto> LM689_MEASURES = EnumSet.of(
            MeasureProto.MODEL_PRICE, MeasureProto.IMPLIED_VOLATILITY, MeasureProto.DELTA, MeasureProto.GAMMA,
            MeasureProto.VEGA, MeasureProto.THETA, MeasureProto.RHO, MeasureProto.DELTA_SHARES);

    /** LM-691: the catalog marks them implemented (valuation-service VS-262), so EQUITY_VANILLA is SUPPORTED. */
    @Test
    void lm689OptionMeasuresSupportedOnEquityVanilla() {
        for (MeasureProto measure : LM689_MEASURES) {
            assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(measure, ProductTypeProto.EQUITY_VANILLA),
                    measure.name());
            assertEquals(MeasureSupport.NOT_APPLICABLE, MeasureSupport.of(measure, ProductTypeProto.COMMON_STOCK),
                    measure.name());
        }
    }

    /**
     * LM-668: both are implemented false (ledger-service computes them in
     * LS-306), so a service that asks for them on a bond gets NOT_IMPLEMENTED,
     * and NOT_APPLICABLE outside GOV_BOND and CREDIT_BOND.
     */
    @Test
    void lm668MeasuresNotImplementedOnBonds() {
        for (MeasureProto measure : LM668_MEASURES) {
            for (ProductTypeProto bond : new ProductTypeProto[] {ProductTypeProto.TBILL, ProductTypeProto.TREASURY_NOTE,
                    ProductTypeProto.TIPS, ProductTypeProto.CORP_BOND}) {
                assertEquals(MeasureSupport.NOT_IMPLEMENTED, MeasureSupport.of(measure, bond), measure + " " + bond);
            }
            assertEquals(MeasureSupport.NOT_APPLICABLE, MeasureSupport.of(measure, ProductTypeProto.COMMON_STOCK),
                    measure.name());
        }
    }

    // ---------- LM-676: DIVIDEND_INCOME ----------

    /**
     * LM-676 metric 3: DIVIDEND_INCOME = 42 is in the catalog, implemented
     * false (ledger-service computes it), so a service that asks for it on a
     * stock gets NOT_IMPLEMENTED, and NOT_APPLICABLE on a bond.
     */
    @Test
    void lm676DividendIncomeNotImplementedOnStock() throws IOException {
        JsonObject entry = null;
        for (JsonElement e : readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures")) {
            if (e.getAsJsonObject().get("name").getAsString().equals("DIVIDEND_INCOME")) entry = e.getAsJsonObject();
        }
        assertNotNull(entry);
        assertEquals(42, entry.get("enum_value").getAsInt());
        assertEquals("ledger-service", entry.get("computed_by").getAsString());
        assertFalse(entry.get("implemented").getAsBoolean());
        for (ProductTypeProto stock : new ProductTypeProto[] {ProductTypeProto.COMMON_STOCK, ProductTypeProto.PREFERRED_STOCK,
                ProductTypeProto.ADR, ProductTypeProto.ETF}) {
            assertEquals(MeasureSupport.NOT_IMPLEMENTED, MeasureSupport.of(MeasureProto.DIVIDEND_INCOME, stock), stock.name());
        }
        assertEquals(MeasureSupport.NOT_APPLICABLE, MeasureSupport.of(MeasureProto.DIVIDEND_INCOME, ProductTypeProto.TBILL));
    }

    // ---------- LM-595: WEIGHTED_AVERAGE_LIFE and the MBS risk measures ----------

    /** The catalog as LM-595 left it: LM-586 switches MBS on. */
    @Test
    void lm595WalAndMbsRiskStatuses() throws IOException {
        JsonArray measures = preLm586Measures();
        assertEquals(MeasureSupport.NOT_IMPLEMENTED,
                MeasureSupport.of(measures, MeasureProto.WEIGHTED_AVERAGE_LIFE, ProductTypeProto.MORTGAGE_BACKED));
        assertEquals(MeasureSupport.NOT_APPLICABLE,
                MeasureSupport.of(measures, MeasureProto.WEIGHTED_AVERAGE_LIFE, ProductTypeProto.TREASURY_NOTE));
        for (String name : LM595_NOT_IMPLEMENTED_FOR_MBS) {
            MeasureProto measure = MeasureProto.valueOf(name);
            assertEquals(MeasureSupport.NOT_IMPLEMENTED,
                    MeasureSupport.of(measures, measure, ProductTypeProto.MORTGAGE_BACKED), name);
            assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(measures, measure, ProductTypeProto.TREASURY_NOTE), name);
        }
    }

    @Test
    void lm595MbsInputTypeMeasuresUnchanged() throws IOException {
        List<MeasureProto> expected = new ArrayList<>();
        for (JsonElement n : readJson(Path.of("..", "test-fixtures", "catalog", "measures-for-input-type.json"))
                .getAsJsonObject("input_types").getAsJsonArray("mbs")) {
            expected.add(MeasureProto.valueOf(n.getAsString()));
        }
        assertEquals(expected, ProductInputs.measuresForInputType("mbs"));
    }

    private static JsonArray withNotImplementedFor(String name, JsonElement value) throws IOException {
        JsonArray measures = readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures");
        for (JsonElement e : measures) {
            if (e.getAsJsonObject().get("name").getAsString().equals(name)) e.getAsJsonObject().add("not_implemented_for", value);
        }
        return measures;
    }

    @Test
    void lm595MalformedNotImplementedForIsARegistryError() throws IOException {
        JsonArray notCovered = new JsonArray();
        notCovered.add("TREASURY_NOTE");
        Map<MeasureProto, JsonArray> cases = Map.of(
                MeasureProto.DV01, withNotImplementedFor("DV01", new JsonPrimitive("MORTGAGE_BACKED")),
                MeasureProto.WEIGHTED_AVERAGE_LIFE, withNotImplementedFor("WEIGHTED_AVERAGE_LIFE", notCovered));
        for (Map.Entry<MeasureProto, JsonArray> c : cases.entrySet()) {
            for (ProductTypeProto product : new ProductTypeProto[] {ProductTypeProto.MORTGAGE_BACKED, ProductTypeProto.TREASURY_NOTE}) {
                assertThrows(IllegalStateException.class, () -> MeasureSupport.of(c.getValue(), c.getKey(), product),
                        c.getKey() + " " + product);
            }
            assertThrows(IllegalStateException.class, () -> ProductInputs.measuresForInputType(c.getValue(), "mbs"),
                    c.getKey().name());
        }
    }

    // ---------- LM-540 / LM-543: TAX_PROFIT_LOSS follows ADJUSTED_COST_BASIS ----------

    @Test
    void taxProfitLossIsMeasureProto32() {
        assertEquals(32, MeasureProto.TAX_PROFIT_LOSS.getNumber());
    }

    /**
     * LM-543: the outcome's product types, written out (never read from
     * ADJUSTED_COST_BASIS applies_to): fixed coupon bonds, TIPS, TREASURY_FRN,
     * TBILL, STRIPS and equities. SOFR and FED_FUNDS FRNs are CORP_BOND or AGENCY.
     */
    private static final Set<String> TAX_PROFIT_LOSS_LEAVES = Set.of(
            "TREASURY_NOTE", "TREASURY_BOND", "SOVEREIGN_BOND", "CORP_BOND", "AGENCY", "MUNI_BOND", "TIPS",
            "TREASURY_FRN", "TBILL", "STRIPS", "COMMON_STOCK", "PREFERRED_STOCK", "ADR", "ETF");

    /** Every ProductTypeProto value from the generated enum. */
    private static Stream<ProductTypeProto> allProductTypes() {
        return Stream.of(ProductTypeProto.values()).filter(p -> p != ProductTypeProto.UNRECOGNIZED);
    }

    /** Names of the hierarchy.json leaves that are ProductTypeProto values. */
    private static Set<String> leaves() throws IOException {
        JsonObject types = readJson(PROTOS.resolve("hierarchy.json")).getAsJsonObject("product_types");
        Set<String> parents = new HashSet<>();
        for (Map.Entry<String, JsonElement> t : types.entrySet()) {
            JsonElement parent = t.getValue().getAsJsonObject().get("parent");
            if (parent != null && !parent.isJsonNull()) parents.add(parent.getAsString());
        }
        Set<String> leaves = new HashSet<>();
        allProductTypes().forEach(p -> {
            if (types.has(p.name()) && !parents.contains(p.name())) leaves.add(p.name());
        });
        return leaves;
    }

    private static void assertProductTypeError(MeasureProto measure, ProductTypeProto product) {
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> MeasureSupport.of(measure, product), measure + " " + product);
        assertEquals(1, e.getViolations().size(), product.name());
        assertEquals("product_type", e.getViolations().get(0).getField(), product.name());
    }

    /**
     * LM-543 metric 1: over every ProductTypeProto, TAX_PROFIT_LOSS is
     * SUPPORTED exactly where ADJUSTED_COST_BASIS is; a non-leaf gives the
     * same product_type error for both. VS-232 added MORTGAGE_BACKED to
     * ADJUSTED_COST_BASIS only, so MBS is the one exception.
     */
    @Test
    void taxProfitLossMatchesAdjustedCostBasis() throws IOException {
        Set<String> leaves = leaves();
        int looped = 0;
        Set<String> supported = new HashSet<>();
        for (ProductTypeProto product : allProductTypes().toArray(ProductTypeProto[]::new)) {
            String name = product.name();
            if (leaves.contains(name)) {
                MeasureSupport acb = MeasureSupport.of(MeasureProto.ADJUSTED_COST_BASIS, product);
                MeasureSupport actual = MeasureSupport.of(MeasureProto.TAX_PROFIT_LOSS, product);
                if (name.equals("MORTGAGE_BACKED")) {
                    assertEquals(MeasureSupport.SUPPORTED, acb, name);
                    assertEquals(MeasureSupport.NOT_APPLICABLE, actual, name);
                    looped++;
                    continue;
                }
                assertEquals(acb == MeasureSupport.SUPPORTED, actual == MeasureSupport.SUPPORTED, name);
                if (actual == MeasureSupport.SUPPORTED) supported.add(name);
            } else {
                assertProductTypeError(MeasureProto.ADJUSTED_COST_BASIS, product);
                assertProductTypeError(MeasureProto.TAX_PROFIT_LOSS, product);
            }
            looped++;
        }
        assertTrue(looped > leaves.size() && !leaves.isEmpty());
        assertTrue(!supported.isEmpty(), "no product type is SUPPORTED");
    }

    /**
     * LM-543 metric 2: SUPPORTED on exactly the listed leaves, NOT_APPLICABLE
     * on every other leaf, a product_type error on every non-leaf.
     */
    @Test
    void taxProfitLossSupportedOnListedTypesOnly() throws IOException {
        Set<String> leaves = leaves();
        assertTrue(leaves.containsAll(TAX_PROFIT_LOSS_LEAVES));
        Set<String> supported = new HashSet<>();
        for (ProductTypeProto product : allProductTypes().toArray(ProductTypeProto[]::new)) {
            String name = product.name();
            if (!leaves.contains(name)) {
                assertProductTypeError(MeasureProto.TAX_PROFIT_LOSS, product);
            } else if (TAX_PROFIT_LOSS_LEAVES.contains(name)) {
                assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.TAX_PROFIT_LOSS, product), name);
                supported.add(name);
            } else {
                assertEquals(MeasureSupport.NOT_APPLICABLE, MeasureSupport.of(MeasureProto.TAX_PROFIT_LOSS, product), name);
            }
        }
        assertEquals(TAX_PROFIT_LOSS_LEAVES, supported);
    }

    // ---------- LM-551: YIELD_TO_WORST (33) and YIELD_TO_NEXT_CALL (34) ----------

    private static final Set<String> CREDIT_BOND_LEAVES = Set.of("CORP_BOND", "MUNI_BOND", "AGENCY");

    /**
     * LM-551 metric 1: the catalog lists both measures for CREDIT_BOND,
     * implemented; MeasureSupport answers SUPPORTED on every CREDIT_BOND leaf
     * and NOT_APPLICABLE on every other leaf.
     */
    @Test
    void callYieldMeasuresSupportedForCreditBond() throws IOException {
        assertEquals(33, MeasureProto.YIELD_TO_WORST.getNumber());
        assertEquals(34, MeasureProto.YIELD_TO_NEXT_CALL.getNumber());
        Set<String> found = new HashSet<>();
        for (JsonElement e : readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures")) {
            JsonObject m = e.getAsJsonObject();
            String name = m.get("name").getAsString();
            if (!name.equals("YIELD_TO_WORST") && !name.equals("YIELD_TO_NEXT_CALL")) continue;
            assertTrue(found.add(name), name);
            assertEquals(MeasureProto.valueOf(name).getNumber(), m.get("enum_value").getAsInt(), name);
            assertEquals(1, m.getAsJsonArray("applies_to").size(), name);
            assertEquals("CREDIT_BOND", m.getAsJsonArray("applies_to").get(0).getAsString(), name);
            assertTrue(m.get("implemented").getAsBoolean(), name);
        }
        assertEquals(Set.of("YIELD_TO_WORST", "YIELD_TO_NEXT_CALL"), found);

        Set<String> leaves = leaves();
        Set<String> credit = new HashSet<>();
        for (String leaf : leaves) {
            if (lineage(leaf).contains("CREDIT_BOND")) credit.add(leaf);
        }
        assertEquals(CREDIT_BOND_LEAVES, credit);
        for (MeasureProto measure : new MeasureProto[]{MeasureProto.YIELD_TO_WORST, MeasureProto.YIELD_TO_NEXT_CALL}) {
            for (String leaf : leaves) {
                MeasureSupport expected = credit.contains(leaf) ? MeasureSupport.SUPPORTED : MeasureSupport.NOT_APPLICABLE;
                assertEquals(expected, MeasureSupport.of(measure, ProductTypeProto.valueOf(leaf)), measure + " " + leaf);
            }
        }
    }

    // ---------- LM-585, LM-622: REALIZED_PROFIT_LOSS, implemented by ledger-service ----------

    /**
     * SUPPORTED on every leaf PROFIT_LOSS applies to (LM-622: implemented,
     * computed by ledger-service), NOT_APPLICABLE on every other leaf, a
     * product_type error on every non-leaf.
     */
    @Test
    void realizedProfitLossSupportedWhereProfitLossApplies() throws IOException {
        Set<String> leaves = leaves();
        Set<String> supported = new HashSet<>();
        for (ProductTypeProto product : allProductTypes().toArray(ProductTypeProto[]::new)) {
            String name = product.name();
            if (!leaves.contains(name)) {
                assertProductTypeError(MeasureProto.REALIZED_PROFIT_LOSS, product);
            } else if (MeasureSupport.of(MeasureProto.PROFIT_LOSS, product) == MeasureSupport.SUPPORTED) {
                assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(MeasureProto.REALIZED_PROFIT_LOSS, product), name);
                supported.add(name);
            } else {
                assertEquals(MeasureSupport.NOT_APPLICABLE, MeasureSupport.of(MeasureProto.REALIZED_PROFIT_LOSS, product), name);
            }
        }
        assertTrue(!supported.isEmpty(), "no product type is SUPPORTED");
    }

    // ---------- LM-584: Z_SPREAD (36), G_SPREAD (37) and CS01 (38) ----------

    private static final Map<MeasureProto, Integer> CREDIT_SPREADS =
            Map.of(MeasureProto.Z_SPREAD, 36, MeasureProto.G_SPREAD, 37, MeasureProto.CS01, 38);
    private static final Set<String> CREDIT_SPREAD_LEAVES = Set.of("CORP_BOND", "MUNI_BOND", "AGENCY");

    private static JsonObject catalogEntry(MeasureProto measure) throws IOException {
        JsonObject found = null;
        for (JsonElement e : readJson(PROTOS.resolve("catalog").resolve("measures.json")).getAsJsonArray("measures")) {
            JsonObject m = e.getAsJsonObject();
            if (!m.get("name").getAsString().equals(measure.name())) continue;
            assertNull(found, measure.name());
            found = m;
        }
        assertTrue(found != null, measure.name());
        return found;
    }

    /**
     * LM-584 metric 3: no catalog entry covers CONVERTIBLE_BOND or COCO
     * through the parent chain. Each lineage holds CREDIT_BOND and BOND, so
     * applies_to: ["CREDIT_BOND"] would fail here.
     */
    @Test
    void creditSpreadsSkipConvertiblesAndCocos() throws IOException {
        for (Map.Entry<MeasureProto, Integer> spread : CREDIT_SPREADS.entrySet()) {
            assertEquals((int) spread.getValue(), spread.getKey().getNumber());
            JsonObject entry = catalogEntry(spread.getKey());
            assertEquals((int) spread.getValue(), entry.get("enum_value").getAsInt());
            Set<String> appliesTo = new HashSet<>();
            entry.getAsJsonArray("applies_to").forEach(n -> appliesTo.add(n.getAsString()));
            for (String leaf : new String[]{"CONVERTIBLE_BOND", "COCO"}) {
                Set<String> chain = lineage(leaf);
                assertTrue(chain.containsAll(Set.of(leaf, "CREDIT_BOND", "BOND")), leaf);
                Set<String> overlap = new HashSet<>(appliesTo);
                overlap.retainAll(chain);
                assertTrue(overlap.isEmpty(), spread.getKey() + " covers " + leaf + " via " + overlap);
            }
        }
    }

    /**
     * LM-584: listed for CORP_BOND, MUNI_BOND and AGENCY with implemented
     * false, so MeasureSupport answers NOT_IMPLEMENTED there and
     * NOT_APPLICABLE on every other leaf. Checked on the catalog as LM-584
     * left it: LM-586 switches them on.
     */
    @Test
    void creditSpreadsNotImplementedOnTheThreeLeaves() throws IOException {
        JsonArray measures = preLm586Measures();
        for (MeasureProto measure : CREDIT_SPREADS.keySet()) {
            for (String leaf : leaves()) {
                MeasureSupport expected = CREDIT_SPREAD_LEAVES.contains(leaf)
                        ? MeasureSupport.NOT_IMPLEMENTED : MeasureSupport.NOT_APPLICABLE;
                assertEquals(expected, MeasureSupport.of(measures, measure, ProductTypeProto.valueOf(leaf)),
                        measure + " " + leaf);
            }
        }
    }
}
