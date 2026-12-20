package common.models.security;

import common.models.errors.MissingMarketDataError;
import common.models.errors.ModelValidationException;
import fintekkers.models.position.TaxLotProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.CouponFrequencyProto;
import fintekkers.models.security.CouponTypeProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import fintekkers.requests.valuation.BondInput;
import fintekkers.requests.valuation.CostBasisInput;
import fintekkers.requests.valuation.FrnInput;
import fintekkers.requests.valuation.MbsInput;
import fintekkers.requests.valuation.ProductInput;
import fintekkers.requests.valuation.TipsInput;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-571: BondInput.yield_to_maturity (3), an optional decimal in the units of
 * YIELD_TO_MATURITY. Unset is distinct from 0, on the wire too; a yield-only
 * request passes checkProductInput; both clean_price and the yield set is one
 * field-level validation violation. TipsInput, FrnInput and MbsInput carry no
 * yield. See docs/adr/bond_yield_input.md.
 */
class BondYieldInputTest {

    private static final UUID SECURITY_UUID = new UUID(0, 571);
    private static final String FIELD = "product_input.bond.yield_to_maturity";

    private static DecimalValueProto dec(String value) {
        return ProtoSerializationUtil.serializeBigDecimal(new BigDecimal(value));
    }

    private static SecurityProto treasuryNote() {
        return SecurityProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(SECURITY_UUID))
                .setProductType(ProductTypeProto.TREASURY_NOTE)
                .setIssuerName("LM-571")
                .setBondDetails(BondDetailsProto.newBuilder()
                        .setCouponRate(dec("9.25"))
                        .setCouponType(CouponTypeProto.FIXED)
                        .setCouponFrequency(CouponFrequencyProto.SEMIANNUALLY)
                        .setFaceValue(dec("100")))
                .build();
    }

    private static CostBasisInput lots() {
        return CostBasisInput.newBuilder().addLots(TaxLotProto.getDefaultInstance()).build();
    }

    @Test
    void fieldThreeIsAnOptionalDecimal() {
        var field = BondInput.getDescriptor().findFieldByName("yield_to_maturity");
        assertEquals(3, field.getNumber());
        assertEquals(DecimalValueProto.getDescriptor(), field.getMessageType());
        assertTrue(field.hasPresence());
        assertFalse(field.isRepeated());
    }

    @Test
    void unsetIsDistinctFromZero() {
        assertFalse(BondInput.getDefaultInstance().hasYieldToMaturity());
        BondInput zero = BondInput.newBuilder().setYieldToMaturity(dec("0")).build();
        assertTrue(zero.hasYieldToMaturity());
        assertEquals(0, BigDecimal.ZERO.compareTo(ProtoSerializationUtil.deserializeBigDecimal(zero.getYieldToMaturity())));
    }

    @Test
    void zeroYieldSurvivesTheWire() throws Exception {
        ProductInput zero = ProductInput.newBuilder()
                .setBond(BondInput.newBuilder().setSecurity(treasuryNote()).setYieldToMaturity(dec("0"))).build();
        BondInput back = ProductInput.parseFrom(zero.toByteArray()).getBond();
        assertTrue(back.hasYieldToMaturity());
        assertEquals(0, BigDecimal.ZERO.compareTo(ProtoSerializationUtil.deserializeBigDecimal(back.getYieldToMaturity())));
        ProductInput unset = ProductInput.newBuilder()
                .setBond(BondInput.newBuilder().setSecurity(treasuryNote()).setCleanPrice(dec("85"))).build();
        assertFalse(ProductInput.parseFrom(unset.toByteArray()).getBond().hasYieldToMaturity());
    }

    @Test
    void otherInputsHaveNoYieldField() {
        assertNull(TipsInput.getDescriptor().findFieldByName("yield_to_maturity"));
        assertNull(FrnInput.getDescriptor().findFieldByName("yield_to_maturity"));
        assertNull(MbsInput.getDescriptor().findFieldByName("yield_to_maturity"));
    }

    @Test
    void yieldOnlyRequestPasses() {
        BondInput.Builder bond = BondInput.newBuilder().setSecurity(treasuryNote()).setYieldToMaturity(dec("0.152529"));
        ProductInputs.checkProductInput(ProductInput.newBuilder().setBond(bond).build());
        ProductInputs.checkProductInput(ProductInput.newBuilder().setBond(bond.setCostBasis(lots())).build());
    }

    @Test
    void bothSetIsOneValidationViolation() {
        for (String[] values : new String[][] {{"85", "0.152529"}, {"0", "0"}}) {
            ProductInput both = ProductInput.newBuilder().setBond(BondInput.newBuilder().setSecurity(treasuryNote())
                    .setCleanPrice(dec(values[0])).setYieldToMaturity(dec(values[1]))).build();
            ModelValidationException e = assertThrows(ModelValidationException.class,
                    () -> ProductInputs.checkProductInput(both));
            assertFalse(e instanceof MissingMarketDataError);
            assertEquals(1, e.getViolations().size());
            FieldViolationProto v = e.getViolations().get(0);
            assertEquals(FIELD, v.getField());
            assertEquals(SECURITY_UUID, e.getObjectId());
            assertTrue(v.getMessage().contains("clean_price and yield_to_maturity are both set"));
        }
    }

    @Test
    void priceRequestsKeepTheirMeaning() {
        ProductInput built = ProductInputs.forSecurity(treasuryNote(), PriceProto.newBuilder().setPrice(dec("85")).build(),
                MarketData.NONE);
        assertTrue(built.getBond().hasCleanPrice());
        assertFalse(built.getBond().hasYieldToMaturity());
        ProductInputs.checkProductInput(built.toBuilder().setBond(built.getBond().toBuilder().setCostBasis(lots())).build());
    }
}
