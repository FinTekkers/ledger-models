package fintekkers.services;

import com.google.protobuf.Descriptors.MethodDescriptor;
import fintekkers.requests.security.SecurityValuationRequestProto;
import fintekkers.requests.security.SecurityValuationResponseProto;
import fintekkers.services.security_service.SecurityGrpc;
import io.grpc.MethodDescriptor.MethodType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-704: Security.GetValuation exists, is unary and takes
 * SecurityValuationRequestProto and returns SecurityValuationResponseProto,
 * in the descriptor and in the generated grpc-java stub. The other Security
 * methods are checked in PriceSeriesServiceDescriptorTest. Parity with Python
 * test_lm704_security_valuation.py.
 */
class SecurityValuationServiceDescriptorTest {

    @Test
    void getValuationTakesTheRequestAndReturnsTheResponse() {
        MethodDescriptor m = fintekkers.services.security_service.SecurityService.getDescriptor()
                .findServiceByName("Security").findMethodByName("GetValuation");
        assertNotNull(m, "Security.GetValuation is missing");
        assertEquals("fintekkers.requests.security.SecurityValuationRequestProto", m.getInputType().getFullName());
        assertEquals("fintekkers.requests.security.SecurityValuationResponseProto", m.getOutputType().getFullName());
        assertFalse(m.isClientStreaming());
        assertFalse(m.isServerStreaming());
    }

    @Test
    void generatedStubExposesGetValuation() throws NoSuchMethodException {
        io.grpc.MethodDescriptor<SecurityValuationRequestProto, SecurityValuationResponseProto> m =
                SecurityGrpc.getGetValuationMethod();
        assertEquals("fintekkers.services.security_service.Security/GetValuation", m.getFullMethodName());
        assertEquals(MethodType.UNARY, m.getType());
        assertEquals(SecurityValuationResponseProto.class,
                SecurityGrpc.SecurityBlockingStub.class
                        .getMethod("getValuation", SecurityValuationRequestProto.class).getReturnType());
    }
}
