package fintekkers.services;

import com.google.protobuf.Descriptors.MethodDescriptor;
import com.google.protobuf.Descriptors.ServiceDescriptor;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-592: Valuation.RunPriceSeries and Security.GetPriceSeries exist, are
 * unary and use the new request and response types; every existing method
 * of both services keeps its types and streaming. Parity with Python
 * test_lm592_price_series.py.
 */
class PriceSeriesServiceDescriptorTest {

    private static final String RESPONSE = "fintekkers.requests.price.PriceSeriesResponseProto";

    /** name -> [input, output, server streaming] as on main before LM-592. */
    private static final Map<String, List<String>> VALUATION = Map.of(
            "RunValuation", List.of("fintekkers.requests.valuation.ValuationRequestProto",
                    "fintekkers.requests.valuation.ValuationResponseProto", "false"),
            "RunCurve", List.of("fintekkers.requests.valuation.CurveRequestProto",
                    "fintekkers.requests.valuation.CurveResponseProto", "false"));

    private static final Map<String, List<String>> SECURITY = Map.ofEntries(
            Map.entry("CreateOrUpdate", List.of("fintekkers.requests.security.CreateSecurityRequestProto",
                    "fintekkers.requests.security.CreateSecurityResponseProto", "false")),
            Map.entry("GetByIds", List.of("fintekkers.requests.security.QuerySecurityRequestProto",
                    "fintekkers.requests.security.QuerySecurityResponseProto", "false")),
            Map.entry("Search", List.of("fintekkers.requests.security.QuerySecurityRequestProto",
                    "fintekkers.requests.security.QuerySecurityResponseProto", "true")),
            Map.entry("ListIds", List.of("fintekkers.requests.security.QuerySecurityRequestProto",
                    "fintekkers.requests.security.QuerySecurityResponseProto", "false")),
            Map.entry("Delete", List.of("fintekkers.requests.util.DeleteRequestProto",
                    "fintekkers.requests.util.DeleteResponseProto", "false")),
            Map.entry("ValidateCreateOrUpdate", List.of("fintekkers.requests.security.CreateSecurityRequestProto",
                    "fintekkers.requests.util.errors.SummaryProto", "false")),
            Map.entry("ValidateQueryRequest", List.of("fintekkers.requests.security.QuerySecurityRequestProto",
                    "fintekkers.requests.util.errors.SummaryProto", "false")),
            Map.entry("GetFields", List.of("google.protobuf.Empty",
                    "fintekkers.requests.security.GetFieldsResponseProto", "false")),
            Map.entry("GetFieldValues", List.of("fintekkers.requests.security.GetFieldValuesRequestProto",
                    "fintekkers.requests.security.GetFieldValuesResponseProto", "false")),
            Map.entry("CreateOrUpdateCorporateActions", List.of(
                    "fintekkers.requests.security.CreateCorporateActionsRequestProto",
                    "fintekkers.requests.security.CreateCorporateActionsResponseProto", "false")),
            Map.entry("SearchCorporateActions", List.of(
                    "fintekkers.requests.security.QueryCorporateActionsRequestProto",
                    "fintekkers.requests.security.QueryCorporateActionsResponseProto", "false")));

    /** RPCs added by later items; their own tests check their types. */
    private static final Map<String, Set<String>> LATER = Map.of(
            "Valuation", Set.of(),
            // LM-704: Security.GetValuation (SecurityValuationServiceDescriptorTest).
            "Security", Set.of("GetValuation"));

    private static ServiceDescriptor valuation() {
        return fintekkers.services.valuation_service.ValuationService.getDescriptor().findServiceByName("Valuation");
    }

    private static ServiceDescriptor security() {
        return fintekkers.services.security_service.SecurityService.getDescriptor().findServiceByName("Security");
    }

    private static void assertNewUnary(ServiceDescriptor service, String name, String input) {
        MethodDescriptor m = service.findMethodByName(name);
        assertNotNull(m, service.getName() + "." + name + " is missing");
        assertEquals(input, m.getInputType().getFullName());
        assertEquals(RESPONSE, m.getOutputType().getFullName());
        assertFalse(m.isClientStreaming(), name);
        assertFalse(m.isServerStreaming(), name);
    }

    private static void assertExistingUnchanged(ServiceDescriptor service, Map<String, List<String>> expected,
                                                String added) {
        Set<String> names = service.getMethods().stream().map(MethodDescriptor::getName)
                .collect(Collectors.toCollection(TreeSet::new));
        Set<String> extra = new TreeSet<>(names);
        extra.removeAll(expected.keySet());
        Set<String> allowed = new TreeSet<>(LATER.get(service.getName()));
        allowed.add(added);
        assertEquals(allowed, extra, "only " + allowed + " are new on " + service.getName());
        for (Map.Entry<String, List<String>> e : expected.entrySet()) {
            MethodDescriptor m = service.findMethodByName(e.getKey());
            assertNotNull(m, e.getKey());
            assertEquals(e.getValue().get(0), m.getInputType().getFullName(), e.getKey());
            assertEquals(e.getValue().get(1), m.getOutputType().getFullName(), e.getKey());
            assertEquals(Boolean.parseBoolean(e.getValue().get(2)), m.isServerStreaming(), e.getKey());
            assertFalse(m.isClientStreaming(), e.getKey());
        }
    }

    @Test
    void runPriceSeriesTakesTheInputAndReturnsTheResponse() {
        assertNewUnary(valuation(), "RunPriceSeries", "fintekkers.requests.valuation.PriceSeriesInputProto");
    }

    @Test
    void getPriceSeriesTakesTheRequestAndReturnsTheResponse() {
        assertNewUnary(security(), "GetPriceSeries", "fintekkers.requests.price.PriceSeriesRequestProto");
    }

    @Test
    void existingValuationMethodsAreUnchanged() {
        assertExistingUnchanged(valuation(), VALUATION, "RunPriceSeries");
    }

    @Test
    void existingSecurityMethodsAreUnchanged() {
        assertExistingUnchanged(security(), SECURITY, "GetPriceSeries");
    }
}
