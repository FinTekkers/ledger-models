package protos.serializers;

import com.google.protobuf.Descriptors.Descriptor;
import com.google.protobuf.Descriptors.EnumValueDescriptor;
import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.InvalidProtocolBufferException;
import common.models.security.ProductInputs;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.security.MbsExtensionProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.requests.valuation.MbsInput;
import fintekkers.requests.valuation.ProductInput;
import fintekkers.requests.valuation.ValuationResponseProto;
import org.junit.jupiter.api.Test;
import testutil.Decimals;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-597: MbsInput psa_speed_override = 10 and model_yield = 11, and
 * ValuationResponseProto psa_speed_used = 90, all DecimalValueProto. WAL is
 * LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
 * measure. The wrapper builder never sets the new inputs (no default speed).
 * Parity with Python test_lm597_mbs_prepayment.py, Rust
 * mbs_prepayment_roundtrip_test.rs and JS mbs_prepayment.test.ts.
 */
class MbsPrepaymentInputsRoundtripTest {

    private static SecurityProto mbsSecurity() {
        return SecurityProto.newBuilder()
                .setProductType(ProductTypeProto.MORTGAGE_BACKED)
                .setMbsExtension(MbsExtensionProto.newBuilder()
                        .setPoolNumber("FN AS1234")
                        .setCurrentFactor(Decimals.decimal("0.8125")))
                .build();
    }

    // ---------- metric 1: both inputs round-trip, numbered in 10-19 ----------

    @Test
    void mbsInputsRoundTripAndAreNumbered10To19() throws InvalidProtocolBufferException {
        ProductInput original = ProductInput.newBuilder()
                .setMbs(MbsInput.newBuilder()
                        .setSecurity(mbsSecurity())
                        .setCleanPrice(Decimals.decimal("101.5"))
                        .setPsaSpeedOverride(Decimals.decimal("150"))
                        .setModelYield(Decimals.decimal("0.045")))
                .build();

        ProductInput parsed = ProductInput.parseFrom(original.toByteArray());

        assertEquals("150", Decimals.text(parsed.getMbs().getPsaSpeedOverride()));
        assertEquals("0.045", Decimals.text(parsed.getMbs().getModelYield()));
        assertEquals(original, parsed);
        int speed = MbsInput.getDescriptor().findFieldByName("psa_speed_override").getNumber();
        int yield = MbsInput.getDescriptor().findFieldByName("model_yield").getNumber();
        assertTrue(speed >= 10 && speed <= 19, "psa_speed_override = " + speed);
        assertTrue(yield >= 10 && yield <= 19, "model_yield = " + yield);
    }

    // ---------- R3: exact numbers and types; existing numbers unchanged ----------

    private static void assertDecimalField(Descriptor message, String name, int number) {
        FieldDescriptor f = message.findFieldByName(name);
        assertNotNull(f, message.getName() + "." + name);
        assertEquals(number, f.getNumber(), name);
        assertEquals(FieldDescriptor.Type.MESSAGE, f.getType(), name);
        assertSame(DecimalValueProto.getDescriptor(), f.getMessageType(), name);
    }

    @Test
    void newFieldsHaveExactNumbersAndTypes() {
        assertDecimalField(MbsInput.getDescriptor(), "psa_speed_override", 10);
        assertDecimalField(MbsInput.getDescriptor(), "model_yield", 11);
        assertDecimalField(ValuationResponseProto.getDescriptor(), "psa_speed_used", 90);
    }

    @Test
    void existingMbsInputNumbersUnchanged() {
        Map<String, Integer> byName = MbsInput.getDescriptor().getFields().stream()
                .collect(Collectors.toMap(FieldDescriptor::getName, FieldDescriptor::getNumber));
        assertEquals(Map.of("security", 1, "clean_price", 2, "psa_speed_override", 10, "model_yield", 11,
                "cost_basis", 20), byName);
    }

    // ---------- metric 2: psa_speed_used round-trips unchanged ----------

    @Test
    void psaSpeedUsedRoundTrips() throws InvalidProtocolBufferException {
        ValuationResponseProto original = ValuationResponseProto.newBuilder()
                .setPsaSpeedUsed(Decimals.decimal("150"))
                .build();

        ValuationResponseProto parsed = ValuationResponseProto.parseFrom(original.toByteArray());

        assertTrue(parsed.hasPsaSpeedUsed());
        assertEquals("150", Decimals.text(parsed.getPsaSpeedUsed()));
        assertEquals(original, parsed);
    }

    // ---------- R4: unset stays unset (no default speed or yield) ----------

    @Test
    void mbsBuilderLeavesBothInputsUnset() throws InvalidProtocolBufferException {
        PriceProto price = PriceProto.newBuilder().setPrice(Decimals.decimal("101.5")).build();
        ProductInput out = ProductInputs.forSecurity(mbsSecurity(), price, null);

        ProductInput parsed = ProductInput.parseFrom(out.toByteArray());

        assertEquals(ProductInput.InputCase.MBS, parsed.getInputCase());
        assertEquals("101.5", Decimals.text(parsed.getMbs().getCleanPrice()));
        assertFalse(parsed.getMbs().hasPsaSpeedOverride());
        assertFalse(parsed.getMbs().hasModelYield());
    }

    @Test
    void freshResponseHasNoPsaSpeedUsed() throws InvalidProtocolBufferException {
        ValuationResponseProto parsed =
                ValuationResponseProto.parseFrom(ValuationResponseProto.getDefaultInstance().toByteArray());

        assertFalse(parsed.hasPsaSpeedUsed());
    }

    // ---------- metric 3 + R5: WAL is LM-595's WEIGHTED_AVERAGE_LIFE ----------

    @Test
    void measureProtoHasExactlyOneAverageLifeMeasure() {
        List<String> names = MeasureProto.getDescriptor().getValues().stream()
                .map(EnumValueDescriptor::getName)
                .filter(n -> n.contains("AVERAGE_LIFE") || n.contains("WAL"))
                .collect(Collectors.toList());
        assertEquals(List.of("WEIGHTED_AVERAGE_LIFE"), names);
    }
}
