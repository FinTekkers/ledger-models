package fintekkers.services;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.protobuf.Timestamp;
import common.models.price.PriceSelection;
import fintekkers.models.price.PriceKindProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.requests.price.PriceFrequencyProto;
import fintekkers.requests.price.PriceHorizonProto;
import fintekkers.requests.price.QueryPriceRequestProto;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * LM-532: PriceService.getPrice and getClosePrice through the real gRPC stack
 * against {@link FakePriceServer}, driven by
 * test-fixtures/price/lm-532-cases.json, which the Python, JS and Rust tests
 * share. Each case gets its own stub; its calls run in order on it.
 */
class PriceServiceCloseTest {
    private static final Path FIXTURE = Path.of("..", "test-fixtures", "price", "lm-532-cases.json");
    private static final ZoneId UTC = ZoneId.of("UTC");

    /** Every case id this test knows. A fixture id missing here fails {@link #fixtureIdsAreAllKnown}. */
    private static final Set<String> KNOWN_CASES = Set.of(
            "close_exists",
            "close_latest_of_two",
            "no_price_that_day_earlier_day_exists",
            "no_close_fallback",
            "trade_report_close_never_returned",
            "legacy_unset_fallback",
            "getprice_default_vs_trade_report",
            "two_pages",
            "market_filter_matches_unset",
            "unknown_filter_matches_market");

    private FakePriceServer server;
    private PriceService client;

    @AfterEach
    void tearDown() throws InterruptedException {
        if (client != null) client.shutdown();
        if (server != null) server.close();
    }

    private static JsonObject fixture() throws IOException {
        return JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject();
    }

    private static List<JsonObject> cases() throws IOException {
        List<JsonObject> out = new ArrayList<>();
        for (JsonElement c : fixture().getAsJsonArray("cases")) out.add(c.getAsJsonObject());
        return out;
    }

    static List<String> caseIds() throws IOException {
        return cases().stream().map(c -> c.get("id").getAsString()).toList();
    }

    @Test
    void fixtureIdsAreAllKnown() throws IOException {
        assertEquals(new TreeSet<>(KNOWN_CASES), new TreeSet<>(caseIds()));
        assertEquals(caseIds().size(), new HashSet<>(caseIds()).size(), "duplicate case id");
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("caseIds")
    void fixtureCase(String id) throws IOException {
        JsonObject root = fixture();
        JsonObject c = cases().stream().filter(x -> x.get("id").getAsString().equals(id)).findFirst().orElseThrow();
        UUID security = UUID.fromString(root.get("security_uuid").getAsString());

        List<PriceProto> rows = new ArrayList<>();
        if (c.has("filler")) {
            JsonObject filler = c.getAsJsonObject("filler");
            String prefix = filler.get("uuid_prefix").getAsString();
            for (int i = 0; i < filler.get("count").getAsInt(); i++) {
                rows.add(row(security, filler, UUID.fromString(prefix + String.format("%012d", i))));
            }
        }
        for (JsonElement r : c.getAsJsonArray("rows")) {
            JsonObject row = r.getAsJsonObject();
            rows.add(row(security, row, UUID.fromString(row.get("uuid").getAsString())));
        }
        server = c.has("page_size") ? new FakePriceServer(rows, c.get("page_size").getAsInt()) : new FakePriceServer(rows);
        client = server.client();

        for (JsonElement e : c.getAsJsonArray("calls")) {
            JsonObject call = e.getAsJsonObject();
            JsonObject expect = call.getAsJsonObject("expect");
            int before = server.searchRequests.size();
            Optional<PriceProto> price;
            switch (call.get("call").getAsString()) {
                case "close" -> {
                    LocalDate date = LocalDate.parse(call.get("date").getAsString());
                    PriceSelection.ClosePrice close = client.getClosePrice(security, date);
                    price = close.price();
                    JsonElement warning = expect.get("warning");
                    assertEquals(warning == null || warning.isJsonNull() ? Optional.empty() : Optional.of(warning.getAsString()),
                            close.warning(), id + ": warning");
                }
                case "price" -> {
                    ZonedDateTime asOf = utc(call.get("as_of").getAsString());
                    List<PriceSourceProto> sources = enums(call.getAsJsonArray("sources"), PriceSourceProto::valueOf);
                    price = client.getPrice(security, asOf, sources);
                }
                default -> throw new AssertionError(id + ": unknown call " + call.get("call"));
            }

            JsonElement uuid = expect.get("uuid");
            assertEquals(uuid.isJsonNull() ? Optional.empty() : Optional.of(UUID.fromString(uuid.getAsString())),
                    price.map(p -> ProtoSerializationUtil.deserializeUUID(p.getUuid())), id + ": uuid");

            List<QueryPriceRequestProto> sent = server.searchRequests.subList(before, server.searchRequests.size());
            assertFalse(sent.isEmpty(), id + ": no request made");
            if (expect.has("pages")) assertEquals(expect.get("pages").getAsInt(), sent.size(), id + ": pages");
            assertRequest(id, expect.getAsJsonObject("request"), sent.get(0), security);
            for (int i = 1; i < sent.size(); i++) {
                assertEquals(sent.get(0).toBuilder().setPageToken(sent.get(i).getPageToken()).build(), sent.get(i),
                        id + ": page " + i + " must re-send the same request");
                assertFalse(sent.get(i).getPageToken().isEmpty(), id + ": page " + i + " token");
            }
        }
    }

    @Test
    void grpcErrorThrows_neverNoPrice() throws Exception {
        server = new FakePriceServer(List.of());
        client = server.client();
        server.close();
        UUID security = UUID.randomUUID();
        assertThrows(PriceService.PriceServiceException.ServiceUnavailable.class,
                () -> client.getPrice(security, utc("2026-12-01T17:00:00Z")));
        assertThrows(PriceService.PriceServiceException.ServiceUnavailable.class,
                () -> client.getClosePrice(security, LocalDate.of(2026, 12, 1)));
    }

    @Test
    void searchAppliesTheDefaultSourceRule() throws Exception {
        UUID security = UUID.randomUUID();
        JsonObject quote = JsonParser.parseString(
                "{\"as_of\":\"2026-12-01T10:00:00Z\",\"source\":\"QUOTE\",\"price\":\"99.5\"}").getAsJsonObject();
        JsonObject trade = JsonParser.parseString(
                "{\"as_of\":\"2026-12-01T11:00:00Z\",\"source\":\"TRADE_REPORT\",\"price\":\"98\"}").getAsJsonObject();
        PriceProto q = row(security, quote, UUID.randomUUID());
        PriceProto t = row(security, trade, UUID.randomUUID());
        server = new FakePriceServer(List.of(q, t), 1);
        client = server.client();

        assertEquals(List.of(q), client.search(QueryPriceRequestProto.getDefaultInstance()));
        assertEquals(List.of(t), client.search(QueryPriceRequestProto.newBuilder()
                .addPriceSources(PriceSourceProto.TRADE_REPORT).build()));
        assertEquals(4, server.searchRequests.size(), "two pages per search");
    }

    private static void assertRequest(String id, JsonObject want, QueryPriceRequestProto got, UUID security) {
        assertEquals(enums(want.getAsJsonArray("price_sources"), PriceSourceProto::valueOf), got.getPriceSourcesList(),
                id + ": price_sources");
        assertEquals(enums(want.getAsJsonArray("price_kinds"), PriceKindProto::valueOf), got.getPriceKindsList(),
                id + ": price_kinds");
        assertEquals(PriceFrequencyProto.PRICE_FREQUENCY_UNSPECIFIED, got.getFrequency(), id + ": frequency");
        assertEquals(PriceService.PAGE_LIMIT, got.getLimit(), id + ": limit");
        assertEquals("", got.getPageToken(), id + ": first page_token");
        assertTrue(got.hasAsOf(), id + ": as_of");
        assertEquals(1, got.getSearchPriceInput().getFiltersCount(), id + ": one filter");
        assertEquals(security, ProtoSerializationUtil.deserialize(
                got.getSearchPriceInput().getFilters(0).getFieldValuePacked()), id + ": SECURITY_ID filter");
        if (want.has("date_range")) {
            JsonObject range = want.getAsJsonObject("date_range");
            assertEquals(QueryPriceRequestProto.TimeRangeCase.DATE_RANGE, got.getTimeRangeCase(), id + ": time_range");
            assertTimestamp(id + ": date_range.start", range.get("start").getAsString(), range.get("start_nanos").getAsInt(),
                    got.getDateRange().getStart().getTimestamp());
            assertTimestamp(id + ": date_range.end", range.get("end").getAsString(), range.get("end_nanos").getAsInt(),
                    got.getDateRange().getEnd().getTimestamp());
            assertEquals("UTC", got.getDateRange().getStart().getTimeZone(), id + ": start time_zone");
            assertEquals("UTC", got.getDateRange().getEnd().getTimeZone(), id + ": end time_zone");
        }
        if (want.has("horizon")) {
            assertEquals(QueryPriceRequestProto.TimeRangeCase.HORIZON, got.getTimeRangeCase(), id + ": time_range");
            assertEquals(PriceHorizonProto.valueOf(want.get("horizon").getAsString()), got.getHorizon(), id + ": horizon");
        }
        if (want.has("as_of")) {
            assertTimestamp(id + ": as_of", want.get("as_of").getAsString(), 0, got.getAsOf().getTimestamp());
        }
    }

    private static void assertTimestamp(String what, String utc, int nanos, Timestamp got) {
        assertEquals(Instant.parse(utc).getEpochSecond(), got.getSeconds(), what + " seconds");
        assertEquals(nanos, got.getNanos(), what + " nanos");
    }

    /** A fixture row: security link, PERCENTAGE, price; source and kind only when the key is present. */
    private static PriceProto row(UUID security, JsonObject r, UUID uuid) {
        PriceProto.Builder b = PriceProto.newBuilder()
                .setUuid(ProtoSerializationUtil.serializeUUID(uuid))
                .setSecurity(SecurityProto.newBuilder().setUuid(ProtoSerializationUtil.serializeUUID(security)))
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(utc(r.get("as_of").getAsString())))
                .setPriceType(PriceTypeProto.PERCENTAGE)
                .setPrice(Decimals.decimal(r.get("price").getAsString()));
        if (r.has("source")) b.setPriceSource(PriceSourceProto.valueOf(r.get("source").getAsString()));
        if (r.has("kind")) b.setPriceKind(PriceKindProto.valueOf(r.get("kind").getAsString()));
        return b.build();
    }

    private static ZonedDateTime utc(String instant) {
        return Instant.parse(instant).atZone(UTC);
    }

    private static <E> List<E> enums(JsonArray names, Function<String, E> valueOf) {
        List<E> out = new ArrayList<>();
        for (JsonElement n : names) out.add(valueOf.apply(n.getAsString()));
        return out;
    }
}
