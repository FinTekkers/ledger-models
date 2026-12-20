package protos.serializers;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.TaxLotProto;
import fintekkers.models.security.MbsExtensionProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.valuation.CashInput;
import fintekkers.requests.valuation.CostBasisInput;
import fintekkers.requests.valuation.EquityInput;
import fintekkers.requests.valuation.MbsInput;
import fintekkers.requests.valuation.PoolMonthProto;
import fintekkers.requests.valuation.ProductInput;
import org.junit.jupiter.api.Test;
import testutil.Decimals;

import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-408 — the mbs (13), equity (14) and cash (15) ProductInput input types each
 * round-trip through bytes as the same input type, with the security, the price
 * and, for mbs, a non-default cost_basis. LM-596: the mbs input type's dated
 * pool-factor history (MbsInput.history) round-trips in date order, and a month
 * with no factor comes back with factor unset.
 */
class ProductInputTypesRoundtripTest {

    private static ProductInput roundtrip(ProductInput original) throws InvalidProtocolBufferException {
        return ProductInput.parseFrom(original.toByteArray());
    }

    private static SecurityProto security(ProductTypeProto productType, String issuerName) {
        return SecurityProto.newBuilder()
                .setProductType(productType)
                .setIssuerName(issuerName)
                .build();
    }

    @Test
    void mbsInputTypeRoundTrips() throws InvalidProtocolBufferException {
        SecurityProto security = security(ProductTypeProto.MORTGAGE_BACKED, "FNMA").toBuilder()
                .setMbsExtension(MbsExtensionProto.newBuilder()
                        .setPoolNumber("FN AS1234")
                        .setCurrentFactor(Decimals.decimal("0.8125")))
                .build();
        ProductInput original = ProductInput.newBuilder()
                .setMbs(MbsInput.newBuilder()
                        .setSecurity(security)
                        .setCleanPrice(Decimals.decimal("101.5"))
                        .setCostBasis(CostBasisInput.newBuilder()
                                .addLots(TaxLotProto.newBuilder()
                                        .setOpenDate(LocalDateProto.newBuilder().setYear(2025).setMonth(6).setDay(2))
                                        .setOpenQuantity(Decimals.decimal("250000"))
                                        .setPrice(Decimals.decimal("99.50")))))
                .build();

        ProductInput parsed = roundtrip(original);

        assertEquals(original, parsed);
        assertEquals(ProductInput.InputCase.MBS, parsed.getInputCase());
        MbsInput mbs = parsed.getMbs();
        assertTrue(mbs.hasSecurity());
        assertEquals(ProductTypeProto.MORTGAGE_BACKED, mbs.getSecurity().getProductType());
        assertEquals("FN AS1234", mbs.getSecurity().getMbsExtension().getPoolNumber());
        assertEquals("101.5", Decimals.text(mbs.getCleanPrice()));
        assertTrue(mbs.hasCostBasis());
        assertEquals(1, mbs.getCostBasis().getLotsCount());
        assertEquals("250000", Decimals.text(mbs.getCostBasis().getLots(0).getOpenQuantity()));
        assertEquals("99.50", Decimals.text(mbs.getCostBasis().getLots(0).getPrice()));
    }

    private static PoolMonthProto poolMonth(int year, int month, String factor) {
        PoolMonthProto.Builder builder = PoolMonthProto.newBuilder()
                .setMonth(LocalDateProto.newBuilder().setYear(year).setMonth(month).setDay(1));
        if (factor != null) {
            builder.setFactor(Decimals.decimal(factor));
        }
        return builder.build();
    }

    @Test
    void mbsFactorHistoryRoundTrips() throws InvalidProtocolBufferException {
        ProductInput original = ProductInput.newBuilder()
                .setMbs(MbsInput.newBuilder()
                        .setSecurity(security(ProductTypeProto.MORTGAGE_BACKED, "FNMA"))
                        .addHistory(poolMonth(2026, 8, "0.9512"))
                        .addHistory(poolMonth(2026, 9, "0.9387"))
                        .addHistory(poolMonth(2026, 10, null))
                        .addHistory(poolMonth(2026, 11, "0.9140")))
                .build();

        ProductInput parsed = roundtrip(original);

        assertEquals(original, parsed);
        List<PoolMonthProto> history = parsed.getMbs().getHistoryList();
        List<String> got = history.stream()
                .map(m -> m.getMonth().getYear() + "-" + m.getMonth().getMonth() + "-" + m.getMonth().getDay()
                        + "=" + (m.hasFactor() ? Decimals.text(m.getFactor()) : "unset"))
                .collect(Collectors.toList());
        assertEquals(List.of("2026-8-1=0.9512", "2026-9-1=0.9387", "2026-10-1=unset", "2026-11-1=0.9140"), got);
        // Absent, never defaulted to 0 or 1.
        assertFalse(history.get(2).hasFactor());
    }

    @Test
    void equityInputTypeRoundTrips() throws InvalidProtocolBufferException {
        ProductInput original = ProductInput.newBuilder()
                .setEquity(EquityInput.newBuilder()
                        .setSecurity(security(ProductTypeProto.COMMON_STOCK, "equity"))
                        .setUnitPrice(Decimals.decimal("187.25")))
                .build();

        ProductInput parsed = roundtrip(original);

        assertEquals(original, parsed);
        assertEquals(ProductInput.InputCase.EQUITY, parsed.getInputCase());
        EquityInput equity = parsed.getEquity();
        assertTrue(equity.hasSecurity());
        assertEquals(ProductTypeProto.COMMON_STOCK, equity.getSecurity().getProductType());
        assertEquals("equity", equity.getSecurity().getIssuerName());
        assertEquals("187.25", Decimals.text(equity.getUnitPrice()));
    }

    @Test
    void cashInputTypeRoundTrips() throws InvalidProtocolBufferException {
        ProductInput original = ProductInput.newBuilder()
                .setCash(CashInput.newBuilder()
                        .setSecurity(security(ProductTypeProto.MONEY_MARKET_FUND, "cash"))
                        .setUnitPrice(Decimals.decimal("1.00")))
                .build();

        ProductInput parsed = roundtrip(original);

        assertEquals(original, parsed);
        assertEquals(ProductInput.InputCase.CASH, parsed.getInputCase());
        CashInput cash = parsed.getCash();
        assertTrue(cash.hasSecurity());
        assertEquals(ProductTypeProto.MONEY_MARKET_FUND, cash.getSecurity().getProductType());
        assertEquals("cash", cash.getSecurity().getIssuerName());
        assertEquals("1.00", Decimals.text(cash.getUnitPrice()));
    }
}
