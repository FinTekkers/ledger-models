package common.models.postion;

import fintekkers.models.position.MeasureProto;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Parity between {@link MeasureProto} and the Java wrapper enum {@link Measure} (LM-544).
 */
class MeasureTest {

    @Test
    void everyMeasureProtoHasAMeasureConstant() {
        Set<String> measureNames = Arrays.stream(Measure.values())
                .map(Enum::name)
                .collect(Collectors.toSet());

        List<String> missing = new ArrayList<>();
        for (MeasureProto proto : MeasureProto.values()) {
            if (proto == MeasureProto.UNKNOWN_MEASURE || proto == MeasureProto.UNRECOGNIZED) continue;
            if (!measureNames.contains(proto.name())) {
                missing.add(proto.name());
            }
        }

        assertEquals(List.of(), missing, "MeasureProto values with no Measure constant");
    }

    @Test
    void taxProfitLossResolvesFromProto() {
        assertEquals(Measure.TAX_PROFIT_LOSS, Measure.valueOf(MeasureProto.TAX_PROFIT_LOSS.name()));
    }

    @Test
    void existingConstantsKeepTheirNamesAndOrder() {
        List<String> existing = List.of(
                "DIRECTED_QUANTITY",
                "MARKET_VALUE",
                "UNADJUSTED_COST_BASIS",
                "ADJUSTED_COST_BASIS",
                "CURRENT_YIELD",
                "YIELD_TO_MATURITY",
                "MACAULAY_DURATION",
                "PRESENT_VALUE",
                "PROFIT_LOSS",
                "PROFIT_LOSS_PERCENT",
                "ACCRUED_INTEREST",
                "DIRTY_PRICE",
                "CLEAN_PRICE",
                "CONVEXITY",
                "MODIFIED_DURATION",
                "DISCOUNT_YIELD",
                "BOND_EQUIVALENT_YIELD",
                "REFERENCE_CPI",
                "INDEX_RATIO",
                "INFLATION_COMPENSATION");

        List<String> actual = Arrays.stream(Measure.values())
                .limit(existing.size())
                .map(Enum::name)
                .collect(Collectors.toList());

        assertEquals(existing, actual);
    }

    @Test
    void lm551NumbersLeave31ReservedAnd32TaxProfitLoss() {
        // LM-551: 31 stays reserved (LM-514), 32 stays TAX_PROFIT_LOSS (LM-540).
        assertEquals(null, MeasureProto.forNumber(31));
        assertEquals(MeasureProto.TAX_PROFIT_LOSS, MeasureProto.forNumber(32));
        assertEquals(MeasureProto.YIELD_TO_WORST, MeasureProto.forNumber(33));
        assertEquals(MeasureProto.YIELD_TO_NEXT_CALL, MeasureProto.forNumber(34));
        // Later items take the numbers after 34 (LM-585: REALIZED_PROFIT_LOSS).
        assertTrue(MeasureProto.REALIZED_PROFIT_LOSS.getNumber() > 34);
        assertTrue(MeasureProto.getDescriptor().isReservedNumber(31));
    }

    /** Every MeasureProto value before LM-584, by number (31 is reserved). */
    private static final String[] PRE_LM584 = {
            "UNKNOWN_MEASURE", "DIRECTED_QUANTITY", "MARKET_VALUE", "UNADJUSTED_COST_BASIS", "ADJUSTED_COST_BASIS",
            "CURRENT_YIELD", null, "YIELD_TO_MATURITY", "MACAULAY_DURATION", "PRESENT_VALUE", "REAL_YIELD",
            "INFLATION_ADJUSTED_PRINCIPAL", "PRESENT_VALUE_CASHFLOWS", "DISCOUNT_MARGIN", "SPREAD_DURATION",
            "PAR_YIELD", "SPOT_YIELD", "FORWARD_YIELD", "PROFIT_LOSS", "PROFIT_LOSS_PERCENT", "ACCRUED_INTEREST",
            "CONVEXITY", "DIRTY_PRICE", "CLEAN_PRICE", "MODIFIED_DURATION", "DV01", "DISCOUNT_YIELD",
            "BOND_EQUIVALENT_YIELD", "REFERENCE_CPI", "INDEX_RATIO", "INFLATION_COMPENSATION", null,
            "TAX_PROFIT_LOSS", "YIELD_TO_WORST", "YIELD_TO_NEXT_CALL", "REALIZED_PROFIT_LOSS"};

    @Test
    void lm584NumbersAreAppendedAfterEveryExistingValue() {
        // LM-584 metric 1: Z_SPREAD = 36, G_SPREAD = 37, CS01 = 38 (LM-585
        // merged first and took 35 for REALIZED_PROFIT_LOSS); 0-35 keep their
        // number and name, and 31 (like 6) maps to no value.
        assertEquals(36, MeasureProto.Z_SPREAD.getNumber());
        assertEquals(37, MeasureProto.G_SPREAD.getNumber());
        assertEquals(38, MeasureProto.CS01.getNumber());
        for (int number = 0; number < PRE_LM584.length; number++) {
            MeasureProto value = MeasureProto.forNumber(number);
            assertEquals(PRE_LM584[number], value == null ? null : value.name(), "number " + number);
        }
        assertNull(MeasureProto.forNumber(31));
        assertTrue(MeasureProto.getDescriptor().isReservedNumber(31));
        // LM-590 appended WEIGHTED_AVERAGE_LIFE = 39 after these.
        assertEquals(MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.forNumber(39));
        // LM-668 appended MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41.
        assertEquals(MeasureProto.MATURITY_PROFIT_LOSS, MeasureProto.forNumber(40));
        assertEquals(MeasureProto.COUPON_INCOME, MeasureProto.forNumber(41));
        // LM-676 appended DIVIDEND_INCOME = 42.
        assertEquals(MeasureProto.DIVIDEND_INCOME, MeasureProto.forNumber(42));
        // LM-689 appended the eight option measures, 43 to 50.
        assertEquals(MeasureProto.MODEL_PRICE, MeasureProto.forNumber(43));
        assertEquals(MeasureProto.DELTA_SHARES, MeasureProto.forNumber(50));
        assertNull(MeasureProto.forNumber(51));
    }

    @Test
    void lm689OptionMeasuresResolveByNameAbove42() {
        // LM-689 metric 1: each name resolves from the generated bindings to
        // its number in measure.proto, after DIVIDEND_INCOME = 42, and has a
        // Measure constant (PositionSerializer reads measures by name).
        String[] names = {"MODEL_PRICE", "IMPLIED_VOLATILITY", "DELTA", "GAMMA", "VEGA", "THETA", "RHO",
                "DELTA_SHARES"};
        for (int i = 0; i < names.length; i++) {
            int number = MeasureProto.valueOf(names[i]).getNumber();
            assertEquals(43 + i, number, names[i]);
            assertTrue(number > 42, names[i]);
            assertEquals(names[i], Measure.valueOf(names[i]).name());
        }
    }

    @Test
    void lm676DividendIncomeIs42AndPointsToTheSpec() {
        assertEquals(42, MeasureProto.valueOf("DIVIDEND_INCOME").getNumber());
        assertTrue(Measure.valueOf("DIVIDEND_INCOME").getDescription().contains("See MeasureProto.DIVIDEND_INCOME"));
    }

    @Test
    void maturityProfitLossAndCouponIncomeResolveByName() {
        // LM-668 metric 5: both resolve from the generated bindings and the
        // hand-written Measure enum, which points to the proto spec.
        assertEquals(40, MeasureProto.valueOf("MATURITY_PROFIT_LOSS").getNumber());
        assertEquals(41, MeasureProto.valueOf("COUPON_INCOME").getNumber());
        for (String name : new String[] {"MATURITY_PROFIT_LOSS", "COUPON_INCOME"}) {
            assertTrue(Measure.valueOf(name).getDescription().contains("See MeasureProto." + name), name);
        }
    }

    @Test
    void weightedAverageLifeResolvesFromProtoAndPointsToTheSpec() {
        // LM-590 metric 1: WEIGHTED_AVERAGE_LIFE is a measure.
        assertEquals(39, MeasureProto.WEIGHTED_AVERAGE_LIFE.getNumber());
        Measure measure = Measure.valueOf("WEIGHTED_AVERAGE_LIFE");
        assertTrue(measure.getDescription().contains("See MeasureProto.WEIGHTED_AVERAGE_LIFE"));
    }

    @Test
    void creditSpreadMeasuresResolveFromProtoAndPointToTheSpec() {
        for (MeasureProto proto : new MeasureProto[]{MeasureProto.Z_SPREAD, MeasureProto.G_SPREAD, MeasureProto.CS01}) {
            Measure measure = Measure.valueOf(proto.name());
            assertTrue(measure.getDescription().contains("See MeasureProto." + proto.name()), proto.name());
        }
    }

    @Test
    void callYieldMeasuresResolveFromProtoAndPointToTheSpec() {
        assertEquals(Measure.YIELD_TO_WORST, Measure.valueOf(MeasureProto.YIELD_TO_WORST.name()));
        assertEquals(Measure.YIELD_TO_NEXT_CALL, Measure.valueOf(MeasureProto.YIELD_TO_NEXT_CALL.name()));
        assertTrue(Measure.YIELD_TO_WORST.getDescription().contains("See MeasureProto.YIELD_TO_WORST"));
        assertTrue(Measure.YIELD_TO_NEXT_CALL.getDescription().contains("See MeasureProto.YIELD_TO_NEXT_CALL"));
    }

    @Test
    void taxProfitLossDescriptionPointsToProto() {
        String description = Measure.TAX_PROFIT_LOSS.getDescription();
        assertTrue(description.contains("See MeasureProto.TAX_PROFIT_LOSS"), description);
        assertFalse(description.contains("ADJUSTED_COST_BASIS"), description);
    }
}
