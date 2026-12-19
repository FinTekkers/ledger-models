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
        // LM-584 takes 35 for Z_SPREAD; see lm584NumbersAreAppendedAfterEveryExistingValue.
        assertEquals(MeasureProto.Z_SPREAD, MeasureProto.forNumber(35));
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
            "TAX_PROFIT_LOSS", "YIELD_TO_WORST", "YIELD_TO_NEXT_CALL"};

    @Test
    void lm584NumbersAreAppendedAfterEveryExistingValue() {
        // LM-584 metric 1: Z_SPREAD = 35, G_SPREAD = 36, CS01 = 37; 0-34 keep
        // their number and name, and 31 (like 6) maps to no value.
        assertEquals(35, MeasureProto.Z_SPREAD.getNumber());
        assertEquals(36, MeasureProto.G_SPREAD.getNumber());
        assertEquals(37, MeasureProto.CS01.getNumber());
        for (int number = 0; number < PRE_LM584.length; number++) {
            MeasureProto value = MeasureProto.forNumber(number);
            assertEquals(PRE_LM584[number], value == null ? null : value.name(), "number " + number);
        }
        assertNull(MeasureProto.forNumber(31));
        assertTrue(MeasureProto.getDescriptor().isReservedNumber(31));
        assertTrue(MeasureProto.getDescriptor().isReservedName("DV01_PER_MILLION"));
        assertNull(MeasureProto.forNumber(38));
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
