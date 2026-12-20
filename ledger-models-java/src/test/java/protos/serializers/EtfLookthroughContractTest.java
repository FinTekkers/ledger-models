package protos.serializers;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.protobuf.Any;
import com.google.protobuf.ByteString;
import com.google.protobuf.Descriptors.Descriptor;
import com.google.protobuf.Descriptors.EnumValueDescriptor;
import com.google.protobuf.Descriptors.FieldDescriptor;
import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Timestamp;
import fintekkers.models.position.FieldMapEntry;
import fintekkers.models.position.FieldProto;
import fintekkers.models.position.LookthroughLineKindProto;
import fintekkers.models.position.MeasureMapEntry;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.position.PositionFilterOperator;
import fintekkers.models.position.PositionFilterProto;
import fintekkers.models.position.PositionLookthroughProto;
import fintekkers.models.position.PositionProto;
import fintekkers.models.position.PositionTypeProto;
import fintekkers.models.position.PositionViewProto;
import fintekkers.models.security.IdentifierProto;
import fintekkers.models.security.IdentifierTypeProto;
import fintekkers.models.security.IndexCompositionProto;
import fintekkers.models.security.IndexConstituentProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.requests.position.QueryPositionRequestProto;
import fintekkers.requests.position.QueryPositionResponseProto;
import fintekkers.requests.util.errors.Error.ErrorCode;
import fintekkers.requests.util.errors.Error.WarningProto;
import fintekkers.requests.util.errors.MessageOuterClass.Message;
import fintekkers.requests.util.errors.Summary.SummaryProto;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import testutil.Decimals;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-587 — ETF look-through contract. Parity with Python
 * test_lm587_lookthrough.py, Rust etf_lookthrough_test.rs and JS
 * etf_lookthrough.test.ts.
 *
 * IndexConstituentProto keeps fields 1-3 and adds shares_held = 4; a
 * composition with an ETF owner round-trips. QueryPositionRequestProto.lookthrough
 * is bool 34 and PositionProto.lookthrough is message 24; LookthroughLineKindProto
 * is 0-4. With look-through unset, a request, a response and an index
 * composition serialize byte-identical to main before LM-587; setting it
 * changes the bytes. The golden cases match the method in the lookthrough
 * comment, computed with BigDecimal.
 */
class EtfLookthroughContractTest {

    // Serialized on main at 2072cdb7, before LM-587, from the builders below
    // (the same builders as test_lm587_lookthrough.py).
    private static final String REQUEST_ON_MAIN =
            "a00102a80101f201020c34fa01010282020daa010a08343203455446a001018a021a0a0608808e8cd2061210416d65726963612f"
            + "4e65775f596f726b";
    private static final String RESPONSE_ON_MAIN =
            "f2017450015802a2010b080212075a0303d4786002aa0150080c224c0a3c747970652e676f6f676c65617069732e636f6d2f6669"
            + "6e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f746f120c5017d202072a035350593001"
            + "b2010c5028d202072a035553443001f2017550015802a2010b080212075a030186a06002aa0151080c224d0a3c747970652e676f"
            + "6f676c65617069732e636f6d2f66696e74656b6b6572732e6d6f64656c732e73656375726974792e536563757269747950726f74"
            + "6f120d5014d202082a044141504c3001b2010c5028d202072a035553443001c2023312310801122d0a2b6e6f20686f6c64696e67"
            + "7320666f7220515151206f6e206f72206265666f726520323032362d30362d3330";
    private static final String COMPOSITION_ON_MAIN =
            "520c501ed202072a0353505830015a0708ea0f1006181ea2011d0a0d5014d202082a044141504c300112065a0201f460041a045a"
            + "02c350";

    private static final HexFormat HEX = HexFormat.of();
    private static final BigDecimal CENT = new BigDecimal("0.01");

    private static JsonObject golden;

    @BeforeAll
    static void load() throws IOException {
        Path path = Path.of("..", "ledger-models-protos", "fixtures", "etf_lookthrough_golden_cases.json");
        try (Reader r = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
            golden = new Gson().fromJson(r, JsonObject.class);
        }
    }

    private static DecimalValueProto dec(String unscaledHex, int scale) {
        return DecimalValueProto.newBuilder().setUnscaledValue(ByteString.copyFrom(HEX.parseHex(unscaledHex)))
                .setScale(scale).build();
    }

    private static SecurityProto ticker(String ticker, ProductTypeProto productType) {
        return SecurityProto.newBuilder().setProductType(productType).addIdentifiers(IdentifierProto.newBuilder()
                .setIdentifierValue(ticker).setIdentifierType(IdentifierTypeProto.EXCH_TICKER)).build();
    }

    private static QueryPositionRequestProto.Builder request() {
        return QueryPositionRequestProto.newBuilder()
                .setPositionType(PositionTypeProto.TAX_LOT).setPositionView(PositionViewProto.DEFAULT_VIEW)
                .addFields(FieldProto.SECURITY).addFields(FieldProto.PRODUCT_TYPE)
                .addMeasures(MeasureProto.MARKET_VALUE)
                .setFilterFields(PositionFilterProto.newBuilder().addFilters(FieldMapEntry.newBuilder()
                        .setField(FieldProto.PRODUCT_TYPE).setStringValue("ETF")
                        .setOperator(PositionFilterOperator.EQUALS)))
                .setAsOf(LocalTimestampProto.newBuilder()
                        .setTimestamp(Timestamp.newBuilder().setSeconds(1782777600L))
                        .setTimeZone("America/New_York"));
    }

    private static PositionProto row(String ticker, ProductTypeProto productType, String mvHex) {
        Any security = Any.newBuilder()
                .setTypeUrl("type.googleapis.com/fintekkers.models.security.SecurityProto")
                .setValue(ticker(ticker, productType).toByteString()).build();
        return PositionProto.newBuilder()
                .setPositionView(PositionViewProto.DEFAULT_VIEW).setPositionType(PositionTypeProto.TAX_LOT)
                .addMeasures(MeasureMapEntry.newBuilder().setMeasure(MeasureProto.MARKET_VALUE)
                        .setMeasureDecimalValue(dec(mvHex, 2)))
                .addFields(FieldMapEntry.newBuilder().setField(FieldProto.SECURITY).setFieldValuePacked(security))
                .setReportingCurrency(ticker("USD", ProductTypeProto.CURRENCY))
                .build();
    }

    private static QueryPositionResponseProto.Builder response() {
        return QueryPositionResponseProto.newBuilder()
                .addPositions(row("SPY", ProductTypeProto.ETF, "03d478"))
                .addPositions(row("AAPL", ProductTypeProto.COMMON_STOCK, "0186a0"))
                .setErrorsOrWarnings(SummaryProto.newBuilder().addWarnings(WarningProto.newBuilder()
                        .setCode(ErrorCode.WARNING)
                        .setDetail(Message.newBuilder()
                                .setMessageForUser("no holdings for QQQ on or before 2026-06-30"))));
    }

    private static IndexCompositionProto composition(SecurityProto owner, IndexConstituentProto.Builder constituent) {
        return IndexCompositionProto.newBuilder()
                .setIndexSecurity(owner)
                .setEffectiveDate(LocalDateProto.newBuilder().setYear(2026).setMonth(6).setDay(30))
                .addConstituents(constituent.setSecurity(ticker("AAPL", ProductTypeProto.COMMON_STOCK)))
                .build();
    }

    private static String hex(com.google.protobuf.MessageLite m) {
        return HEX.formatHex(m.toByteArray());
    }

    // Metric 1: IndexConstituentProto.

    @Test
    void constituentFields1To3AreUnchanged() {
        Descriptor d = IndexConstituentProto.getDescriptor();
        assertEquals("security", d.findFieldByNumber(1).getName());
        assertEquals("fintekkers.models.security.SecurityProto", d.findFieldByNumber(1).getMessageType().getFullName());
        assertEquals("weight", d.findFieldByNumber(2).getName());
        assertEquals("fintekkers.models.util.DecimalValueProto", d.findFieldByNumber(2).getMessageType().getFullName());
        assertEquals("shares_in_index", d.findFieldByNumber(3).getName());
        assertEquals("fintekkers.models.util.DecimalValueProto", d.findFieldByNumber(3).getMessageType().getFullName());
    }

    @Test
    void sharesHeldIsDecimalField4() {
        FieldDescriptor f = IndexConstituentProto.getDescriptor().findFieldByName("shares_held");
        assertEquals(4, f.getNumber());
        assertFalse(f.isRepeated());
        assertEquals("fintekkers.models.util.DecimalValueProto", f.getMessageType().getFullName());
        assertEquals(4, IndexConstituentProto.getDescriptor().getFields().size());
    }

    @Test
    void etfOwnerCompositionRoundTrips() throws InvalidProtocolBufferException {
        IndexCompositionProto sent = composition(ticker("SPY", ProductTypeProto.ETF),
                IndexConstituentProto.newBuilder().setSharesHeld(Decimals.decimal("50000")));
        IndexCompositionProto back = IndexCompositionProto.parseFrom(sent.toByteArray());
        assertEquals(sent, back);
        assertEquals(ProductTypeProto.ETF, back.getIndexSecurity().getProductType());
        assertEquals("50000", Decimals.text(back.getConstituents(0).getSharesHeld()));
    }

    @Test
    void indexCompositionWithoutSharesHeldIsByteIdenticalToMain() {
        IndexCompositionProto c = composition(ticker("SPX", ProductTypeProto.EQUITY_INDEX),
                IndexConstituentProto.newBuilder().setWeight(dec("01f4", 4)).setSharesInIndex(dec("c350", 0)));
        assertEquals(COMPOSITION_ON_MAIN, hex(c));
        assertFalse(c.getConstituents(0).hasSharesHeld());
    }

    // Metric 2: the request flag.

    @Test
    void requestWithoutLookthroughIsByteIdenticalToMain() {
        QueryPositionRequestProto r = request().build();
        assertEquals(REQUEST_ON_MAIN, hex(r));
        assertFalse(r.getLookthrough());
    }

    @Test
    void settingLookthroughChangesTheRequestBytes() {
        String flagged = hex(request().setLookthrough(true).build());
        assertNotEquals(REQUEST_ON_MAIN, flagged);
        assertEquals(REQUEST_ON_MAIN + "900201", flagged);
    }

    @Test
    void lookthroughIsBoolField34() {
        FieldDescriptor f = QueryPositionRequestProto.getDescriptor().findFieldByName("lookthrough");
        assertEquals(34, f.getNumber());
        assertEquals(FieldDescriptor.Type.BOOL, f.getType());
    }

    @Test
    void positionLookthroughIsMessageField24() {
        FieldDescriptor f = PositionProto.getDescriptor().findFieldByName("lookthrough");
        assertEquals(24, f.getNumber());
        assertEquals("fintekkers.models.position.PositionLookthroughProto", f.getMessageType().getFullName());
        Descriptor sub = PositionLookthroughProto.getDescriptor();
        assertEquals("via_security", sub.findFieldByNumber(1).getName());
        assertEquals("fintekkers.models.security.SecurityProto", sub.findFieldByNumber(1).getMessageType().getFullName());
        assertEquals("line_kind", sub.findFieldByNumber(2).getName());
        assertEquals("fintekkers.models.position.LookthroughLineKindProto",
                sub.findFieldByNumber(2).getEnumType().getFullName());
    }

    // Metric 3: line kinds and the response.

    @Test
    void lineKindsAre0To4() {
        Map<Integer, String> values = new TreeMap<>();
        for (EnumValueDescriptor v : LookthroughLineKindProto.getDescriptor().getValues()) {
            values.put(v.getNumber(), v.getName());
        }
        assertEquals(Map.of(0, "UNKNOWN_LINE_KIND", 1, "DIRECT", 2, "DERIVED", 3, "CASH_AND_OTHER",
                4, "PREMIUM_DISCOUNT"), values);
    }

    @Test
    void responseOnMainReserialisesByteIdenticalWithoutTag24() throws InvalidProtocolBufferException {
        assertEquals(RESPONSE_ON_MAIN, hex(response().build()));
        QueryPositionResponseProto parsed = QueryPositionResponseProto.parseFrom(HEX.parseHex(RESPONSE_ON_MAIN));
        assertEquals(RESPONSE_ON_MAIN, hex(parsed));
        assertEquals(2, parsed.getPositionsCount());
        for (PositionProto p : parsed.getPositionsList()) {
            assertFalse(p.hasLookthrough());
        }
        assertEquals("no holdings for QQQ on or before 2026-06-30",
                parsed.getErrorsOrWarnings().getWarnings(0).getDetail().getMessageForUser());
    }

    @Test
    void settingPositionLookthroughChangesTheResponseBytes() {
        QueryPositionResponseProto.Builder r = response();
        r.setPositions(0, r.getPositions(0).toBuilder().setLookthrough(
                PositionLookthroughProto.newBuilder().setLineKind(LookthroughLineKindProto.DIRECT)));
        assertNotEquals(RESPONSE_ON_MAIN, hex(r.build()));
    }

    // Metric 4: the golden cases, computed from the inputs with BigDecimal.

    private static BigDecimal num(JsonObject o, String key) {
        return new BigDecimal(o.get(key).getAsString());
    }

    private static BigDecimal cent(BigDecimal x) {
        return x.setScale(2, RoundingMode.HALF_EVEN);
    }

    @Test
    void goldenCasesMatchTheMethod() {
        JsonArray cases = golden.getAsJsonArray("cases");
        assertEquals(5, cases.size());
        for (JsonElement e : cases) {
            JsonObject c = e.getAsJsonObject();
            String name = c.get("name").getAsString();
            JsonObject expected = c.getAsJsonObject("expected");
            BigDecimal qty = num(c, "etf_qty");
            BigDecimal price = num(c, "etf_price");
            BigDecimal nav = num(c, "nav");
            BigDecimal outstanding = num(c, "shares_outstanding");
            assertEquals("SPY", c.get("etf").getAsString(), name);

            JsonArray constituents = c.getAsJsonArray("constituents");
            JsonArray derived = expected.getAsJsonArray("derived");
            assertEquals(constituents.size(), derived.size(), name);
            List<BigDecimal> derivedMv = new ArrayList<>();
            for (int i = 0; i < constituents.size(); i++) {
                JsonObject k = constituents.get(i).getAsJsonObject();
                JsonObject want = derived.get(i).getAsJsonObject();
                assertEquals(k.get("ticker").getAsString(), want.get("ticker").getAsString(), name);
                BigDecimal q = qty.multiply(num(k, "shares_held")).divide(outstanding, 12, RoundingMode.HALF_EVEN);
                assertEquals(0, q.compareTo(num(want, "qty")), name + " " + k.get("ticker") + " qty " + q);
                BigDecimal mv = cent(q.multiply(num(k, "price")));
                assertEquals(num(want, "mv"), mv, name + " " + k.get("ticker") + " mv");
                derivedMv.add(mv);
            }
            BigDecimal sumDerived = derivedMv.stream().reduce(BigDecimal.ZERO, BigDecimal::add);

            BigDecimal etfMv = cent(qty.multiply(price));
            BigDecimal premiumDiscount = cent(qty.multiply(price.subtract(nav)));
            BigDecimal cashAndOther = etfMv.subtract(premiumDiscount).subtract(sumDerived);
            assertEquals(num(expected, "etf_mv"), etfMv, name);
            assertEquals(num(expected, "premium_discount"), premiumDiscount, name);
            assertEquals(num(expected, "cash_and_other"), cashAndOther, name);
            // Cash & other = ETF qty × NAV − Σ derived MV, within a cent of the unrounded formula.
            BigDecimal raw = qty.multiply(nav).subtract(sumDerived);
            assertTrue(cashAndOther.subtract(raw).abs().compareTo(CENT) <= 0, name);
            // All lines sum to the ETF MV to the cent.
            BigDecimal total = num(expected, "cash_and_other").add(num(expected, "premium_discount"));
            for (JsonElement d : derived) {
                total = total.add(num(d.getAsJsonObject(), "mv"));
            }
            assertEquals(num(expected, "etf_mv"), total, name);
        }
    }
}
