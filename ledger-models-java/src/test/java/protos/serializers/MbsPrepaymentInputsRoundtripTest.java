package protos.serializers;

import com.google.protobuf.Descriptors.Descriptor;
import com.google.protobuf.Descriptors.EnumValueDescriptor;
import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.security.MbsExtensionProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.requests.valuation.MbsInput;
import fintekkers.requests.valuation.PrepaymentAssumptionProto;
import fintekkers.requests.valuation.PrepaymentConventionProto;
import fintekkers.requests.valuation.PrepaymentSourceProto;
import fintekkers.requests.valuation.ProductInput;
import fintekkers.requests.valuation.ValuationResponseProto;
import org.junit.jupiter.api.Test;
import testutil.Decimals;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-597: the PSA speed override and the model yield are LM-590's MbsInput
 * prepayment = 11 (convention PSA, source USER) and model_yield = 15; LM-597
 * adds ValuationResponseProto psa_speed_used = 90 (DecimalValueProto). WAL is
 * LM-595's WEIGHTED_AVERAGE_LIFE: MeasureProto has exactly one average-life
 * measure. Nothing defaults a speed, a yield or psa_speed_used.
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
                        .setPrepayment(PrepaymentAssumptionProto.newBuilder()
                                .setConvention(PrepaymentConventionProto.PSA)
                                .setSpeed(Decimals.decimal("150"))
                                .setSource(PrepaymentSourceProto.USER))
                        .setModelYield(Decimals.decimal("5.1")))
                .build();

        ProductInput parsed = ProductInput.parseFrom(original.toByteArray());

        assertEquals(PrepaymentConventionProto.PSA, parsed.getMbs().getPrepayment().getConvention());
        assertEquals(PrepaymentSourceProto.USER, parsed.getMbs().getPrepayment().getSource());
        assertEquals("150", Decimals.text(parsed.getMbs().getPrepayment().getSpeed()));
        assertEquals("5.1", Decimals.text(parsed.getMbs().getModelYield()));
        assertEquals(original, parsed);
        int speed = MbsInput.getDescriptor().findFieldByName("prepayment").getNumber();
        int yield = MbsInput.getDescriptor().findFieldByName("model_yield").getNumber();
        assertTrue(speed >= 10 && speed <= 19, "prepayment = " + speed);
        assertTrue(yield >= 10 && yield <= 19, "model_yield = " + yield);
    }

    // ---------- R3: exact numbers and types; existing numbers unchanged ----------

    private static void assertMessageField(Descriptor message, String name, int number, Descriptor type) {
        FieldDescriptor f = message.findFieldByName(name);
        assertNotNull(f, message.getName() + "." + name);
        assertEquals(number, f.getNumber(), name);
        assertEquals(FieldDescriptor.Type.MESSAGE, f.getType(), name);
        assertSame(type, f.getMessageType(), name);
    }

    @Test
    void fieldsHaveExactNumbersAndTypes() {
        assertMessageField(MbsInput.getDescriptor(), "prepayment", 11, PrepaymentAssumptionProto.getDescriptor());
        assertMessageField(MbsInput.getDescriptor(), "model_yield", 15, DecimalValueProto.getDescriptor());
        assertMessageField(ValuationResponseProto.getDescriptor(), "psa_speed_used", 90,
                DecimalValueProto.getDescriptor());
    }

    @Test
    void existingMbsInputNumbersUnchanged() {
        Map<String, Integer> byName = MbsInput.getDescriptor().getFields().stream()
                .collect(Collectors.toMap(FieldDescriptor::getName, FieldDescriptor::getNumber));
        assertEquals(Map.of("security", 1, "clean_price", 2, "history", 10, "prepayment", 11,
                "pass_through_rate", 12, "payment_delay_days", 13, "program", 14, "model_yield", 15,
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

    // ---------- R4: unset stays unset (no default speed, yield or speed used) ----------

    @Test
    void unsetSpeedAndYieldStayUnset() throws InvalidProtocolBufferException {
        ProductInput original = ProductInput.newBuilder()
                .setMbs(MbsInput.newBuilder()
                        .setSecurity(mbsSecurity())
                        .setCleanPrice(Decimals.decimal("101.5")))
                .build();

        ProductInput parsed = ProductInput.parseFrom(original.toByteArray());

        assertEquals("101.5", Decimals.text(parsed.getMbs().getCleanPrice()));
        assertFalse(parsed.getMbs().hasPrepayment());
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
