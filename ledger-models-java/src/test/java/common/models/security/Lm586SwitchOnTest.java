package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import common.models.errors.ModelValidationException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.position.PositionProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import fintekkers.requests.valuation.ProductInput;
import fintekkers.requests.valuation.ValuationRequestProto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * LM-586: Z_SPREAD, G_SPREAD and CS01 are SUPPORTED on CORP_BOND, MUNI_BOND
 * and AGENCY and NOT_APPLICABLE on TREASURY_FRN. Owner ruling (21 Dec):
 * CONVEXITY, MODIFIED_DURATION, DV01 and WEIGHTED_AVERAGE_LIFE are SUPPORTED
 * on MORTGAGE_BACKED, and an MbsInput whose request asks only for
 * WEIGHTED_AVERAGE_LIFE passes validation without a price. Names are written
 * out, never read from the catalog. The planned CONVERTIBLE_BOND and COCO
 * have no ProductTypeProto value; MeasureSupportTest checks no entry covers
 * them.
 */
class Lm586SwitchOnTest {

    private static final List<MeasureProto> CREDIT_SPREADS =
            List.of(MeasureProto.Z_SPREAD, MeasureProto.G_SPREAD, MeasureProto.CS01);
    private static final List<ProductTypeProto> LEAVES =
            List.of(ProductTypeProto.CORP_BOND, ProductTypeProto.MUNI_BOND, ProductTypeProto.AGENCY);
    private static final List<MeasureProto> MBS_SWITCHED_ON = List.of(MeasureProto.CONVEXITY,
            MeasureProto.MODIFIED_DURATION, MeasureProto.DV01, MeasureProto.WEIGHTED_AVERAGE_LIFE);
    private static final Path PROTOS_CATALOG = Path.of("..", "ledger-models-protos", "catalog", "measures.json");
    // A WAL request's MbsInput with no clean_price and no model_yield, shared with Python, JS and Rust.
    private static final Path NO_PRICE = Path.of("..", "test-fixtures", "product-inputs", "mbs-missing-price.json");

    @Test
    void creditSpreadsSupportedOnCorpBond() {
        assertSupportedOn(ProductTypeProto.CORP_BOND);
    }

    @Test
    void creditSpreadsSupportedOnMuniBond() {
        assertSupportedOn(ProductTypeProto.MUNI_BOND);
    }

    @Test
    void creditSpreadsSupportedOnAgency() {
        assertSupportedOn(ProductTypeProto.AGENCY);
    }

    private static void assertSupportedOn(ProductTypeProto leaf) {
        for (MeasureProto measure : CREDIT_SPREADS) {
            assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(measure, leaf), measure + " " + leaf);
        }
    }

    @Test
    void creditSpreadsNotApplicableOnTreasuryFrn() {
        for (MeasureProto measure : CREDIT_SPREADS) {
            assertEquals(MeasureSupport.NOT_APPLICABLE, MeasureSupport.of(measure, ProductTypeProto.TREASURY_FRN),
                    measure.name());
        }
    }

    @Test
    void plannedConvertibleBondAndCocoHaveNoProductType() {
        for (String planned : new String[] {"CONVERTIBLE_BOND", "COCO"}) {
            assertFalse(Arrays.stream(ProductTypeProto.values()).anyMatch(p -> p.name().equals(planned)), planned);
        }
    }

    @Test
    void mbsMeasuresSupported() {
        for (MeasureProto measure : MBS_SWITCHED_ON) {
            assertEquals(MeasureSupport.SUPPORTED, MeasureSupport.of(measure, ProductTypeProto.MORTGAGE_BACKED),
                    measure.name());
        }
    }

    @Test
    void bindingCatalogIsByteIdenticalToSource() throws IOException {
        Path bundled = Path.of("src", "main", "resources", "catalog", "measures.json");
        assertArrayEquals(Files.readAllBytes(PROTOS_CATALOG), Files.readAllBytes(bundled));
    }

    private static JsonObject noPriceCase() throws IOException {
        try (Reader r = Files.newBufferedReader(NO_PRICE, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(r, JsonObject.class);
        }
    }

    private static ProductInput mbsWithoutPrice() throws IOException {
        JsonElement hex = noPriceCase().getAsJsonObject("typed").get("product_input_hex");
        ProductInput input = ProductInput.parseFrom(HexFormat.of().parseHex(hex.getAsString()));
        assertFalse(input.getMbs().hasCleanPrice() || input.getMbs().hasModelYield());
        return input;
    }

    private static List<String> fields(ModelValidationException e) {
        return e.getViolations().stream().map(FieldViolationProto::getField).collect(Collectors.toList());
    }

    @Test
    void walOnlyPassesWithoutAPrice() throws IOException {
        ProductInputs.checkProductInput(mbsWithoutPrice(), List.of(MeasureProto.WEIGHTED_AVERAGE_LIFE));
    }

    @Test
    void noMeasuresStillNeedsAPrice() throws IOException {
        ProductInput input = mbsWithoutPrice();
        ModelValidationException e = assertThrows(ModelValidationException.class,
                () -> ProductInputs.checkProductInput(input));
        assertEquals(List.of("mbs.model_yield"), fields(e));
    }

    @Test
    void anyPriceMeasureStillNeedsAPrice() throws IOException {
        ProductInput input = mbsWithoutPrice();
        List<List<MeasureProto>> cases = List.of(
                List.of(MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.MARKET_VALUE),
                List.of(MeasureProto.DV01),
                List.of());
        for (List<MeasureProto> measures : cases) {
            ModelValidationException e = assertThrows(ModelValidationException.class,
                    () -> ProductInputs.checkProductInput(input, measures), measures.toString());
            assertEquals(List.of("mbs.model_yield"), fields(e), measures.toString());
        }
    }

    @Test
    void typedRequestForWalOnlyNeedsNoPrice() throws IOException {
        ValuationRequestProto request = ValuationRequests.typed(LocalTimestampProto.getDefaultInstance(),
                mbsWithoutPrice(), PositionProto.getDefaultInstance(), List.of(MeasureProto.WEIGHTED_AVERAGE_LIFE));
        assertEquals(List.of(MeasureProto.WEIGHTED_AVERAGE_LIFE), request.getMeasuresList());
    }

    @Test
    void typedRequestForAPriceMeasureStillNeedsAPrice() throws IOException {
        ProductInput input = mbsWithoutPrice();
        assertThrows(ModelValidationException.class, () -> ValuationRequests.typed(
                LocalTimestampProto.getDefaultInstance(), input, PositionProto.getDefaultInstance(),
                List.of(MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.MARKET_VALUE)));
    }
}
