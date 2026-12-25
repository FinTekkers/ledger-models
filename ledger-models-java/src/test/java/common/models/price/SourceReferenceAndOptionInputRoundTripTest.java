package common.models.price;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.requests.valuation.OptionInput;
import fintekkers.requests.valuation.ProductInput;
import org.junit.jupiter.api.Test;
import testutil.Decimals;
import testutil.Options;

import static org.junit.jupiter.api.Assertions.*;

/** LM-686 metric 4: PriceProto.source_reference and ProductInput.option round-trip through bytes. */
class SourceReferenceAndOptionInputRoundTripTest {

    @Test
    void sourceReferenceRoundTrips() throws InvalidProtocolBufferException {
        PriceProto price = PriceProto.newBuilder().setPrice(Decimals.decimal("1.42"))
                .setPriceSource(PriceSourceProto.QUOTE).setSourceReference("broker ticket 4417").build();
        PriceProto back = PriceProto.parseFrom(price.toByteArray());
        assertTrue(back.hasSourceReference());
        assertEquals("broker ticket 4417", back.getSourceReference());
        assertEquals(price, back);
    }

    @Test
    void noSourceReferenceReadsAsUnset() throws InvalidProtocolBufferException {
        PriceProto back = PriceProto.parseFrom(PriceProto.newBuilder().setPrice(Decimals.decimal("1.42")).build().toByteArray());
        assertFalse(back.hasSourceReference());
        // An explicit "" is set, unlike no value.
        assertTrue(PriceProto.parseFrom(PriceProto.newBuilder().setSourceReference("").build().toByteArray())
                .hasSourceReference());
    }

    @Test
    void optionInputRoundTrips() throws InvalidProtocolBufferException {
        ProductInput in = ProductInput.newBuilder().setOption(OptionInput.newBuilder()
                .setSecurity(Options.amazonCall()).setUnitPrice(Decimals.decimal("1.42"))).build();
        ProductInput back = ProductInput.parseFrom(in.toByteArray());
        assertEquals(ProductInput.InputCase.OPTION, back.getInputCase());
        assertEquals("1.42", Decimals.text(back.getOption().getUnitPrice()));
        assertEquals(in, back);
    }
}
