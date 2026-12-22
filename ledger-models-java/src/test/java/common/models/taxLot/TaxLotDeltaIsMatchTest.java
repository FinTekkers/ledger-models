package common.models.taxLot;

import common.models.postion.Field;
import common.models.postion.PositionFilter;
import common.models.price.Price;
import common.models.security.Security;
import fintekkers.models.security.SecurityProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.DummyEquityObjects;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.UUID;

import static fintekkers.models.position.PositionStatusProto.EXECUTED;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-281: {@code TaxLotDelta.isMatch} delegates to
 * {@code PositionFilter.matches}, so {@code ASSET_CLASS} filters use the
 * shared {@code assetClassMatches} rule while ordering operators keep their
 * {@code compareTo} behaviour.
 */
class TaxLotDeltaIsMatchTest {

    private static TaxLotDelta taxLotWithAssetClass(String assetClass) {
        return taxLot(assetClass, LocalDate.of(2024, 6, 15));
    }

    private static TaxLotDelta taxLot(String assetClass, LocalDate openDate) {
        SecurityProto securityProto = SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.now()))
                .setIssuerName("Test Issuer")
                .setAssetClass(assetClass)
                .build();
        Security security = new Security(securityProto);
        return new TaxLotDelta(UUID.randomUUID(), DummyEquityObjects.getDummyPortfolio(),
                TaxLotDelta.TaxLotStatus.Open, Price.getPrice(BigDecimal.TEN, security),
                openDate, null, BigDecimal.TEN, security,
                ZonedDateTime.now(), null, EXECUTED);
    }

    @Test
    void assetClassEqualsFixedIncomeMatchesRatesSecurity() {
        TaxLotDelta taxLot = taxLotWithAssetClass("RATES");

        PositionFilter filter = PositionFilter.from(Field.ASSET_CLASS,
                PositionFilter.Operator.EQUALS, "FIXED_INCOME");

        assertTrue(taxLot.isMatch(filter));
    }

    @Test
    void assetClassNotEqualsFixedIncomeKeepsEquitySecurity() {
        TaxLotDelta equityTaxLot = taxLotWithAssetClass("EQUITY");
        TaxLotDelta ratesTaxLot = taxLotWithAssetClass("RATES");

        PositionFilter filter = PositionFilter.from(Field.ASSET_CLASS,
                PositionFilter.Operator.NOT_EQUALS, "FIXED_INCOME");

        assertTrue(equityTaxLot.isMatch(filter));
        assertFalse(ratesTaxLot.isMatch(filter));
    }

    @Test
    void orderingOperatorOnOpenDateKeepsCompareToBehaviour() {
        TaxLotDelta taxLot = taxLotWithAssetClass("RATES");

        PositionFilter after = PositionFilter.from(Field.TAX_LOT_OPEN_DATE,
                PositionFilter.Operator.LESS_THAN, LocalDate.of(2024, 12, 31));
        assertTrue(taxLot.isMatch(after));

        PositionFilter before = PositionFilter.from(Field.TAX_LOT_OPEN_DATE,
                PositionFilter.Operator.LESS_THAN, LocalDate.of(2024, 1, 1));
        assertFalse(taxLot.isMatch(before));
    }

    @Test
    void nullCloseDateNotEqualsDoesNotMatch() {
        // LM-284: the helper's lot has no close date, so TAX_LOT_CLOSE_DATE
        // is null; NOT_EQUALS drops a null on any field but ASSET_CLASS.
        TaxLotDelta taxLot = taxLotWithAssetClass("RATES");

        PositionFilter filter = PositionFilter.from(Field.TAX_LOT_CLOSE_DATE,
                PositionFilter.Operator.NOT_EQUALS, LocalDate.of(2030, 1, 1));

        assertFalse(taxLot.isMatch(filter));
    }

    @Test
    void openDateRangeAndsBothBounds() {
        // LM-659: two conditions on one field are both kept and ANDed.
        PositionFilter range = new PositionFilter();
        range.addFilter(Field.TAX_LOT_OPEN_DATE, PositionFilter.Operator.MORE_THAN_OR_EQUALS, LocalDate.of(2026, 12, 1));
        range.addFilter(Field.TAX_LOT_OPEN_DATE, PositionFilter.Operator.LESS_THAN_OR_EQUALS, LocalDate.of(2026, 12, 31));

        assertFalse(taxLot("RATES", LocalDate.of(2026, 11, 30)).isMatch(range));
        assertTrue(taxLot("RATES", LocalDate.of(2026, 12, 15)).isMatch(range));
        assertFalse(taxLot("RATES", LocalDate.of(2027, 1, 1)).isMatch(range));
    }
}
