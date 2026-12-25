package common.models.security;

import common.models.errors.ModelValidationException;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.CashDetailsProto;
import fintekkers.models.security.EquityDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;
import testutil.Options;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

/** LM-686: contractMultiplier is 1 for every non-option and the option's multiplier for an option. */
class ContractMultiplierTest {

    private static void assertOne(SecurityProto security) {
        BigDecimal m = ContractMultiplier.contractMultiplier(security);
        // Exactly ONE, scale 0: x.multiply(ONE) keeps x's scale, so existing cash legs keep their bytes.
        assertSame(BigDecimal.ONE, m);
        assertEquals(0, m.scale());
    }

    @Test
    void equityReturnsOne() {
        assertOne(SecurityProto.newBuilder().setProductType(ProductTypeProto.COMMON_STOCK)
                .setEquityDetails(EquityDetailsProto.getDefaultInstance()).build());
    }

    @Test
    void bondReturnsOne() {
        assertOne(SecurityProto.newBuilder().setProductType(ProductTypeProto.TREASURY_NOTE)
                .setBondDetails(BondDetailsProto.newBuilder().setFaceValue(Decimals.decimal("1000"))).build());
    }

    @Test
    void cashReturnsOne() {
        assertOne(SecurityProto.newBuilder().setProductType(ProductTypeProto.CURRENCY)
                .setCashDetails(CashDetailsProto.getDefaultInstance()).build());
    }

    @Test
    void optionReturnsItsMultiplier() {
        assertEquals(0, new BigDecimal("100").compareTo(ContractMultiplier.contractMultiplier(Options.amazonCall())));
        assertEquals(0, new BigDecimal("102").compareTo(ContractMultiplier.contractMultiplier(
                Options.option(Options.amazonCallDetails().setMultiplier(Decimals.decimal("102"))))));
    }

    private static FieldViolationProto onlyViolation(SecurityProto security) {
        // The typed input error (INVALID_ARGUMENT), never a state error or an NPE.
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> ContractMultiplier.contractMultiplier(security));
        assertEquals(1, e.getViolations().size());
        FieldViolationProto v = e.getViolations().get(0);
        assertEquals("option_details.multiplier", v.getField());
        assertEquals(ProtoSerializationUtil.deserializeUUID(security.getUuid()), e.getObjectId());
        assertFalse(v.getMessage().isEmpty());
        return v;
    }

    @Test
    void optionWithNoMultiplierRaisesTheTypedInputError() {
        FieldViolationProto v = onlyViolation(Options.option(Options.amazonCallDetails().clearMultiplier()));
        assertEquals(OptionRules.OPTION_MULTIPLIER_MISSING, v.getCode());
    }

    @Test
    void optionWithAnEmptyMultiplierRaisesTheTypedInputError() {
        FieldViolationProto v = onlyViolation(Options.option(
                Options.amazonCallDetails().setMultiplier(DecimalValueProto.getDefaultInstance())));
        assertEquals(OptionRules.OPTION_MULTIPLIER_MISSING, v.getCode());
    }

    @Test
    void optionTypeWithNoOptionDetailsRaisesTheTypedInputError() {
        SecurityProto security = Options.amazonCall().toBuilder().clearOptionDetails().build();
        assertEquals(OptionRules.OPTION_MULTIPLIER_MISSING, onlyViolation(security).getCode());
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "0.00", "-100"})
    void zeroOrNegativeMultiplierRaisesTheSameTypedInputError(String value) {
        FieldViolationProto v = onlyViolation(Options.option(
                Options.amazonCallDetails().setMultiplier(Decimals.decimal(value))));
        assertEquals(ContractMultiplier.OPTION_MULTIPLIER_INVALID, v.getCode());
    }
}
