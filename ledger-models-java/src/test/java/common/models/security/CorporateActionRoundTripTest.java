package common.models.security;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.ByteString;
import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Timestamp;
import common.models.errors.InvalidFieldException;
import common.models.security.corporateaction.Dividend;
import common.models.security.corporateaction.Split;
import common.util.ObjectTypes;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.corporate_action.DividendProto;
import fintekkers.models.security.corporate_action.DividendTaxSplitProto;
import fintekkers.models.security.corporate_action.DividendTaxSplitStatusProto;
import fintekkers.models.security.corporate_action.DividendTaxTypeProto;
import fintekkers.models.security.corporate_action.DividendTypeProto;
import fintekkers.models.security.corporate_action.SplitProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.models.util.Uuid.UUIDProto;
import fintekkers.requests.security.CreateCorporateActionsRequestProto;
import fintekkers.requests.security.CreateCorporateActionsResponseProto;
import fintekkers.requests.security.QueryCorporateActionsRequestProto;
import fintekkers.requests.security.QueryCorporateActionsResponseProto;
import fintekkers.requests.util.RequestOperationTypeProto;
import fintekkers.requests.util.errors.Error.ErrorCode;
import fintekkers.requests.util.errors.Error.WarningProto;
import fintekkers.requests.util.errors.MessageOuterClass;
import fintekkers.requests.util.errors.Summary.SummaryProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-591: Dividend, Split and the corporate-action requests round-trip
 * unchanged, from the shared golden cases. Parity with Python
 * test_corporate_action.py, Rust corporate_action_roundtrip_test.rs and JS
 * corporate-action-roundtrip.test.ts.
 *
 * <p>Cases live in ledger-models-protos/fixtures/corporate_action_golden_cases.json.
 * Tolerance is zero: decimals by plain string with scale kept, dates by day,
 * as_of by seconds, nanos and time zone; unset stays unset.
 */
class CorporateActionRoundTripTest {

    private static final JsonObject FIXTURE = load();

    private static JsonObject load() {
        try {
            return JsonParser.parseString(Files.readString(
                    Path.of("..", "ledger-models-protos", "fixtures", "corporate_action_golden_cases.json")))
                    .getAsJsonObject();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String str(JsonObject c, String key) {
        JsonElement e = c.get(key);
        return e == null || e.isJsonNull() ? null : e.getAsString();
    }

    private static UUID uuidOf(String nameOrId) {
        JsonObject securities = FIXTURE.getAsJsonObject("securities");
        return UUID.fromString(securities.has(nameOrId) ? securities.get(nameOrId).getAsString() : nameOrId);
    }

    private static LocalDateProto date(String text) {
        return ProtoSerializationUtil.serializeLocalDate(LocalDate.parse(text));
    }

    private static BigDecimal decimal(String text) {
        return new BigDecimal(text);
    }

    private static LocalTimestampProto asOf(JsonObject spec) {
        return LocalTimestampProto.newBuilder()
                .setTimestamp(Timestamp.newBuilder()
                        .setSeconds(spec.get("seconds").getAsLong())
                        .setNanos(spec.get("nanos").getAsInt()))
                .setTimeZone(spec.get("time_zone").getAsString())
                .build();
    }

    private static SecurityProto currency(String name) {
        return SecurityProto.newBuilder().setIsLink(true)
                .setUuid(ProtoSerializationUtil.serializeUUID(uuidOf(name))).build();
    }

    private static Dividend dividend(String name) {
        JsonObject c = FIXTURE.getAsJsonObject("dividends").getAsJsonObject(name);
        DividendProto.Builder b = DividendProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(str(c, "uuid"))))
                .setAsOf(asOf(c.getAsJsonObject("as_of")))
                .setSecurityId(ProtoSerializationUtil.serializeUUID(uuidOf(str(c, "security_id"))))
                .setExDate(date(str(c, "ex_date")))
                .setAmount(ProtoSerializationUtil.serializeBigDecimal(decimal(str(c, "amount"))))
                .setSettlementCurrency(currency(str(c, "settlement_currency")))
                .setDividendType(DividendTypeProto.valueOf(str(c, "dividend_type")));
        if (str(c, "record_date") != null) b.setRecordDate(date(str(c, "record_date")));
        if (str(c, "pay_date") != null) b.setPayDate(date(str(c, "pay_date")));
        return Dividend.fromProto(b.build());
    }

    private static Split split(String name) {
        JsonObject c = FIXTURE.getAsJsonObject("splits").getAsJsonObject(name);
        SplitProto.Builder b = SplitProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(UUID.fromString(str(c, "uuid"))))
                .setAsOf(asOf(c.getAsJsonObject("as_of")))
                .setSecurityId(ProtoSerializationUtil.serializeUUID(uuidOf(str(c, "security_id"))))
                .setExDate(date(str(c, "ex_date")))
                .setFromQuantity(ProtoSerializationUtil.serializeBigDecimal(decimal(str(c, "from_quantity"))))
                .setToQuantity(ProtoSerializationUtil.serializeBigDecimal(decimal(str(c, "to_quantity"))));
        if (str(c, "cash_in_lieu") != null) {
            b.setCashInLieu(ProtoSerializationUtil.serializeBigDecimal(decimal(str(c, "cash_in_lieu"))));
        }
        return Split.fromProto(b.build());
    }

    private static List<String> names(JsonArray array) {
        List<String> out = new ArrayList<>();
        array.forEach(e -> out.add(e.getAsString()));
        return out;
    }

    private static List<DividendProto> dividends(JsonArray names) {
        return names(names).stream().map(n -> dividend(n).toProto()).toList();
    }

    private static List<SplitProto> splits(JsonArray names) {
        return names(names).stream().map(n -> split(n).toProto()).toList();
    }

    private static CreateCorporateActionsRequestProto createRequest() {
        JsonObject c = FIXTURE.getAsJsonObject("create_request");
        return ObjectTypes.stampOwn(CreateCorporateActionsRequestProto.newBuilder()
                .setOperationType(RequestOperationTypeProto.valueOf(str(c, "operation_type")))
                .addAllDividends(dividends(c.getAsJsonArray("dividends")))
                .addAllSplits(splits(c.getAsJsonArray("splits")))
                .setAsOf(asOf(c.getAsJsonObject("as_of")))).build();
    }

    private static CreateCorporateActionsResponseProto createResponse() {
        JsonObject c = FIXTURE.getAsJsonObject("create_response");
        return ObjectTypes.stampOwn(CreateCorporateActionsResponseProto.newBuilder()
                .setCorporateActionsRequest(createRequest())
                .addAllDividends(dividends(c.getAsJsonArray("dividends")))
                .addAllSplits(splits(c.getAsJsonArray("splits")))
                .setErrorsOrWarnings(SummaryProto.newBuilder().addWarnings(WarningProto.newBuilder()
                        .setCode(ErrorCode.WARNING)
                        .setDetail(MessageOuterClass.Message.newBuilder()
                                .setMessageForUser(str(c, "warning")))))).build();
    }

    private static QueryCorporateActionsRequestProto queryRequest() {
        JsonObject c = FIXTURE.getAsJsonObject("query_request");
        QueryCorporateActionsRequestProto.Builder b = QueryCorporateActionsRequestProto.newBuilder()
                .setExDateFrom(date(str(c, "ex_date_from")))
                .setExDateTo(date(str(c, "ex_date_to")))
                .setAsOf(asOf(c.getAsJsonObject("as_of")))
                .setLimit(c.get("limit").getAsInt())
                .setPageToken(str(c, "page_token"));
        names(c.getAsJsonArray("security_ids"))
                .forEach(s -> b.addSecurityIds(ProtoSerializationUtil.serializeUUID(uuidOf(s))));
        return ObjectTypes.stampOwn(b).build();
    }

    private static QueryCorporateActionsResponseProto queryResponse() {
        JsonObject c = FIXTURE.getAsJsonObject("query_response");
        return ObjectTypes.stampOwn(QueryCorporateActionsResponseProto.newBuilder()
                .setQueryRequest(queryRequest())
                .addAllDividends(dividends(c.getAsJsonArray("dividends")))
                .addAllSplits(splits(c.getAsJsonArray("splits")))
                .setNextPageToken(str(c, "next_page_token"))).build();
    }

    private static void assertAsOf(LocalTimestampProto ts, JsonObject spec, String what) {
        assertEquals(spec.get("seconds").getAsLong(), ts.getTimestamp().getSeconds(), what + ": seconds");
        assertEquals(spec.get("nanos").getAsInt(), ts.getTimestamp().getNanos(), what + ": nanos");
        assertEquals(spec.get("time_zone").getAsString(), ts.getTimeZone(), what + ": time_zone");
    }

    private static Optional<LocalDate> optionalDate(String text) {
        return Optional.ofNullable(text).map(LocalDate::parse);
    }

    private static void assertDividend(DividendProto p, String name) {
        JsonObject c = FIXTURE.getAsJsonObject("dividends").getAsJsonObject(name);
        Dividend w = Dividend.fromProto(p);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_DIVIDEND, ObjectTypes.readType(p), name);
        assertEquals(Optional.of(ObjectTypes.SCHEMA_VERSION), ObjectTypes.readVersion(p), name);
        assertEquals(Optional.of(UUID.fromString(str(c, "uuid"))), w.getUuid(), name);
        assertAsOf(p.getAsOf(), c.getAsJsonObject("as_of"), name);
        assertEquals(c.getAsJsonObject("as_of").get("nanos").getAsInt(), w.getAsOf().orElseThrow().getNano(), name);
        assertEquals(uuidOf(str(c, "security_id")), w.getSecurityId(), name);
        assertEquals(LocalDate.parse(str(c, "ex_date")), w.getExDate(), name);
        assertEquals(optionalDate(str(c, "record_date")), w.getRecordDate(), name);
        assertEquals(optionalDate(str(c, "pay_date")), w.getPayDate(), name);
        assertEquals(str(c, "pay_date") != null, p.hasPayDate(), name + ": pay_date presence");
        assertEquals(str(c, "record_date") != null, p.hasRecordDate(), name + ": record_date presence");
        assertEquals(str(c, "amount"), w.getAmount().toPlainString(), name);
        assertEquals(currency(str(c, "settlement_currency")), w.getSettlementCurrency(), name);
        assertEquals(DividendTypeProto.valueOf(str(c, "dividend_type")), w.getDividendType(), name);
    }

    private static void assertSplit(SplitProto p, String name) {
        JsonObject c = FIXTURE.getAsJsonObject("splits").getAsJsonObject(name);
        Split w = Split.fromProto(p);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_SPLIT, ObjectTypes.readType(p), name);
        assertEquals(Optional.of(ObjectTypes.SCHEMA_VERSION), ObjectTypes.readVersion(p), name);
        assertEquals(Optional.of(UUID.fromString(str(c, "uuid"))), w.getUuid(), name);
        assertAsOf(p.getAsOf(), c.getAsJsonObject("as_of"), name);
        assertEquals(uuidOf(str(c, "security_id")), w.getSecurityId(), name);
        assertEquals(LocalDate.parse(str(c, "ex_date")), w.getExDate(), name);
        assertEquals(str(c, "from_quantity"), w.getFromQuantity().toPlainString(), name);
        assertEquals(str(c, "to_quantity"), w.getToQuantity().toPlainString(), name);
        assertEquals(str(c, "cash_in_lieu") != null, p.hasCashInLieu(), name + ": cash_in_lieu presence");
        assertEquals(Optional.ofNullable(str(c, "cash_in_lieu")), w.getCashInLieu().map(BigDecimal::toPlainString), name);
    }

    @Test
    void dividendsRoundTripEveryField() throws InvalidProtocolBufferException {
        for (Map.Entry<String, JsonElement> e : FIXTURE.getAsJsonObject("dividends").entrySet()) {
            DividendProto original = dividend(e.getKey()).toProto();
            DividendProto parsed = DividendProto.parseFrom(original.toByteArray());
            assertEquals(original, parsed, e.getKey());
            assertDividend(parsed, e.getKey());
        }
    }

    @Test
    void splitsRoundTripEveryField() throws InvalidProtocolBufferException {
        for (Map.Entry<String, JsonElement> e : FIXTURE.getAsJsonObject("splits").entrySet()) {
            SplitProto original = split(e.getKey()).toProto();
            SplitProto parsed = SplitProto.parseFrom(original.toByteArray());
            assertEquals(original, parsed, e.getKey());
            assertSplit(parsed, e.getKey());
        }
    }

    @Test
    void specialDividendPayDateUnsetReadsAsEmpty() throws InvalidProtocolBufferException {
        DividendProto parsed = DividendProto.parseFrom(
                dividend("dividend_special_pay_date_unset").toProto().toByteArray());
        assertFalse(parsed.hasPayDate());
        assertEquals(Optional.empty(), Dividend.fromProto(parsed).getPayDate());
        assertEquals(Optional.empty(), Dividend.fromProto(parsed).getRecordDate());
    }

    @Test
    void splitRatioCasesKeepQuantitiesAndCashInLieu() throws InvalidProtocolBufferException {
        for (String name : names(FIXTURE.getAsJsonArray("ratio_cases"))) {
            JsonObject c = FIXTURE.getAsJsonObject("splits").getAsJsonObject(name);
            SplitProto parsed = SplitProto.parseFrom(split(name).toProto().toByteArray());
            Split w = Split.fromProto(parsed);
            // The quantities as sent: never a computed ratio.
            assertEquals(str(c, "from_quantity"), w.getFromQuantity().toPlainString(), name);
            assertEquals(str(c, "to_quantity"), w.getToQuantity().toPlainString(), name);
            if (str(c, "cash_in_lieu") == null) {
                assertFalse(parsed.hasCashInLieu(), name);
                assertEquals(Optional.empty(), w.getCashInLieu(), name);
            } else {
                assertEquals(str(c, "cash_in_lieu"), w.getCashInLieu().orElseThrow().toPlainString(), name);
            }
        }
    }

    @Test
    void decimalScaleSurvives() throws InvalidProtocolBufferException {
        SplitProto parsed = SplitProto.parseFrom(split("split_10_for_1_cash_in_lieu").toProto().toByteArray());
        assertEquals("10.0", Split.fromProto(parsed).getToQuantity().toPlainString());
        assertEquals("12.50", Split.fromProto(parsed).getCashInLieu().orElseThrow().toPlainString());
        assertEquals(1, parsed.getToQuantity().getScale());
        assertEquals(2, parsed.getCashInLieu().getScale());
    }

    @Test
    void createRequestRoundTripsWithBothKnowledgeTimes() throws InvalidProtocolBufferException {
        JsonObject c = FIXTURE.getAsJsonObject("create_request");
        CreateCorporateActionsRequestProto original = createRequest();
        CreateCorporateActionsRequestProto parsed = CreateCorporateActionsRequestProto.parseFrom(original.toByteArray());
        assertEquals(original, parsed);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_REQUEST, ObjectTypes.readType(parsed));
        assertEquals(RequestOperationTypeProto.CREATE, parsed.getOperationType());
        assertAsOf(parsed.getAsOf(), c.getAsJsonObject("as_of"), "request");
        List<String> dividendNames = names(c.getAsJsonArray("dividends"));
        assertEquals(dividendNames.size(), parsed.getDividendsCount());
        for (int i = 0; i < dividendNames.size(); i++) {
            assertDividend(parsed.getDividends(i), dividendNames.get(i));
            assertNotEquals(parsed.getAsOf(), parsed.getDividends(i).getAsOf());
        }
        List<String> splitNames = names(c.getAsJsonArray("splits"));
        assertEquals(splitNames.size(), parsed.getSplitsCount());
        for (int i = 0; i < splitNames.size(); i++) {
            assertSplit(parsed.getSplits(i), splitNames.get(i));
            assertNotEquals(parsed.getAsOf(), parsed.getSplits(i).getAsOf());
        }
    }

    @Test
    void createResponseRoundTrips() throws InvalidProtocolBufferException {
        JsonObject c = FIXTURE.getAsJsonObject("create_response");
        CreateCorporateActionsResponseProto original = createResponse();
        CreateCorporateActionsResponseProto parsed = CreateCorporateActionsResponseProto.parseFrom(original.toByteArray());
        assertEquals(original, parsed);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_RESPONSE, ObjectTypes.readType(parsed));
        assertEquals(createRequest(), parsed.getCorporateActionsRequest());
        assertEquals(dividends(c.getAsJsonArray("dividends")), parsed.getDividendsList());
        assertEquals(splits(c.getAsJsonArray("splits")), parsed.getSplitsList());
        assertEquals(str(c, "warning"), parsed.getErrorsOrWarnings().getWarnings(0).getDetail().getMessageForUser());
    }

    @Test
    void queryRequestRoundTripsEveryPagingField() throws InvalidProtocolBufferException {
        JsonObject c = FIXTURE.getAsJsonObject("query_request");
        QueryCorporateActionsRequestProto original = queryRequest();
        QueryCorporateActionsRequestProto parsed = QueryCorporateActionsRequestProto.parseFrom(original.toByteArray());
        assertEquals(original, parsed);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_REQUEST, ObjectTypes.readType(parsed));
        assertEquals(names(c.getAsJsonArray("security_ids")).stream().map(CorporateActionRoundTripTest::uuidOf).toList(),
                parsed.getSecurityIdsList().stream().map(ProtoSerializationUtil::deserializeUUID).toList());
        assertEquals(date(str(c, "ex_date_from")), parsed.getExDateFrom());
        assertEquals(date(str(c, "ex_date_to")), parsed.getExDateTo());
        assertAsOf(parsed.getAsOf(), c.getAsJsonObject("as_of"), "query");
        assertEquals(c.get("limit").getAsInt(), parsed.getLimit());
        assertEquals(str(c, "page_token"), parsed.getPageToken());
    }

    @Test
    void queryResponseRoundTrips() throws InvalidProtocolBufferException {
        JsonObject c = FIXTURE.getAsJsonObject("query_response");
        QueryCorporateActionsResponseProto original = queryResponse();
        QueryCorporateActionsResponseProto parsed = QueryCorporateActionsResponseProto.parseFrom(original.toByteArray());
        assertEquals(original, parsed);
        assertEquals(ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_RESPONSE, ObjectTypes.readType(parsed));
        assertEquals(queryRequest(), parsed.getQueryRequest());
        assertAsOf(parsed.getQueryRequest().getAsOf(), FIXTURE.getAsJsonObject("query_request").getAsJsonObject("as_of"), "echo");
        List<String> dividendNames = names(c.getAsJsonArray("dividends"));
        for (int i = 0; i < dividendNames.size(); i++) assertDividend(parsed.getDividends(i), dividendNames.get(i));
        List<String> splitNames = names(c.getAsJsonArray("splits"));
        for (int i = 0; i < splitNames.size(); i++) assertSplit(parsed.getSplits(i), splitNames.get(i));
        assertEquals(str(c, "next_page_token"), parsed.getNextPageToken());
    }

    @Test
    void missingAmountIsATypedErrorNamingIt() {
        DividendProto proto = dividend("dividend_regular_with_pay_date").toProto().toBuilder().clearAmount().build();
        InvalidFieldException e = assertThrows(InvalidFieldException.class, () -> Dividend.fromProto(proto).getAmount());
        assertEquals("amount", e.getFieldName());
    }

    @Test
    void emptyUuidBytesReadAsEmpty() {
        DividendProto proto = dividend("dividend_regular_with_pay_date").toProto().toBuilder()
                .setUuid(UUIDProto.newBuilder().setRawUuid(ByteString.EMPTY)).build();
        assertEquals(Optional.empty(), Dividend.fromProto(proto).getUuid());
    }
    // ---------- LM-676: DividendProto.tax_splits = 17 ----------

    private static DividendTaxSplitProto split(DividendTaxTypeProto type, String perShare,
                                               DividendTaxSplitStatusProto status) {
        return DividendTaxSplitProto.newBuilder().setTaxType(type).setAmountPerShare(Decimals.decimal(perShare))
                .setStatus(status).build();
    }

    @Test
    void lm676TaxSplitsRoundTripEveryFieldInOrder() throws InvalidProtocolBufferException {
        DividendProto proto = dividend("dividend_regular_with_pay_date").toProto().toBuilder()
                .addTaxSplits(split(DividendTaxTypeProto.QUALIFIED, "0.30", DividendTaxSplitStatusProto.ESTIMATED))
                .addTaxSplits(split(DividendTaxTypeProto.RETURN_OF_CAPITAL, "0.20", DividendTaxSplitStatusProto.FINAL))
                .addTaxSplits(DividendTaxSplitProto.newBuilder().setTaxType(DividendTaxTypeProto.ORDINARY)
                        .setAmountPerShare(Decimals.decimal("0.00")))
                .build();
        DividendProto parsed = DividendProto.parseFrom(proto.toByteArray());
        assertEquals(proto, parsed);
        assertEquals(3, parsed.getTaxSplitsCount());
        assertEquals(DividendTaxTypeProto.QUALIFIED, parsed.getTaxSplits(0).getTaxType());
        assertEquals("0.30", Decimals.text(parsed.getTaxSplits(0).getAmountPerShare()));
        assertEquals(DividendTaxSplitStatusProto.ESTIMATED, parsed.getTaxSplits(0).getStatus());
        assertEquals(DividendTaxTypeProto.RETURN_OF_CAPITAL, parsed.getTaxSplits(1).getTaxType());
        assertEquals("0.20", Decimals.text(parsed.getTaxSplits(1).getAmountPerShare()));
        assertEquals(DividendTaxSplitStatusProto.FINAL, parsed.getTaxSplits(1).getStatus());
        // Unset status reads as unknown, never ESTIMATED or FINAL.
        assertEquals(DividendTaxTypeProto.ORDINARY, parsed.getTaxSplits(2).getTaxType());
        assertEquals("0.00", Decimals.text(parsed.getTaxSplits(2).getAmountPerShare()));
        assertEquals(DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS, parsed.getTaxSplits(2).getStatus());
    }

    @Test
    void lm676EmptyTaxSplitsDecodeAsUnknown() throws InvalidProtocolBufferException {
        DividendProto proto = dividend("dividend_regular_with_pay_date").toProto();
        DividendProto parsed = DividendProto.parseFrom(proto.toByteArray());
        assertEquals(0, parsed.getTaxSplitsCount());
        assertEquals(DividendTaxTypeProto.UNKNOWN_DIVIDEND_TAX_TYPE, DividendTaxSplitProto.getDefaultInstance().getTaxType());
        assertEquals(DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS,
                DividendTaxSplitProto.getDefaultInstance().getStatus());
    }

    @Test
    void lm676PreChangeDividendDecodesUnchanged() throws IOException {
        JsonObject c = JsonParser.parseString(Files.readString(
                Path.of("..", "ledger-models-protos", "fixtures", "lm676_pre_change_payloads.json")))
                .getAsJsonObject().getAsJsonObject("dividend");
        byte[] bytes = HexFormat.of().parseHex(c.get("hex").getAsString());
        DividendProto parsed = DividendProto.parseFrom(bytes);
        assertEquals(0, parsed.getTaxSplitsCount());
        assertEquals(UUID.fromString(c.get("uuid").getAsString()), ProtoSerializationUtil.deserializeUUID(parsed.getUuid()));
        assertEquals(c.get("amount").getAsString(), Decimals.text(parsed.getAmount()));
        assertEquals(c.get("hex").getAsString(), HexFormat.of().formatHex(parsed.toByteArray()));
    }
}
