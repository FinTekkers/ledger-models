package common.models.price;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import fintekkers.models.price.PriceKindProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.price.TradeSizeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.requests.price.PriceFrequencyProto;
import fintekkers.requests.price.QueryPriceRequestProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;
import testutil.Decimals;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZonedDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-532: price_kind, the trade fields and the query's price_sources /
 * price_kinds survive a round trip, and bytes written before LM-532 (the
 * fixture's {@code pre}) read with every new field unset.
 */
class PriceKindRoundTripTest {
    private static final Path FIXTURE = Path.of("..", "test-fixtures", "price", "lm-532-cases.json");
    private static final LocalTimestampProto TRADE_TIME =
            ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.parse("2026-12-01T15:30:12.5Z[UTC]"));

    private static JsonObject pre() throws IOException {
        return JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject().getAsJsonObject("pre");
    }

    @Test
    void preLm532PriceBytes_readWithNewFieldsUnset() throws IOException {
        JsonObject pre = pre();
        JsonObject want = pre.getAsJsonObject("price");
        PriceProto p = PriceProto.parseFrom(HexFormat.of().parseHex(pre.get("price_hex").getAsString()));

        assertEquals(PriceSourceProto.UNKNOWN_PRICE_SOURCE_VALUE, p.getPriceSourceValue());
        assertTrue(PriceRules.isMarketPrice(p), "an unset source reads as MARKET");
        assertEquals(PriceKindProto.UNKNOWN_PRICE_KIND, p.getPriceKind());
        assertFalse(p.hasTradeSize());
        assertFalse(p.hasTradeTime());

        assertEquals(UUID.fromString(want.get("uuid").getAsString()), ProtoSerializationUtil.deserializeUUID(p.getUuid()));
        assertEquals(UUID.fromString(want.get("security_uuid").getAsString()),
                ProtoSerializationUtil.deserializeUUID(p.getSecurity().getUuid()));
        assertEquals(want.get("as_of_seconds").getAsLong(), p.getAsOf().getTimestamp().getSeconds());
        assertEquals(want.get("time_zone").getAsString(), p.getAsOf().getTimeZone());
        assertEquals(PriceTypeProto.valueOf(want.get("price_type").getAsString()), p.getPriceType());
        assertEquals(want.get("price").getAsString(), Decimals.text(p.getPrice()));
        assertEquals(want.get("bid").getAsString(), Decimals.text(p.getBid()));
        assertEquals(want.get("ask").getAsString(), Decimals.text(p.getAsk()));

        assertEquals(List.of(), PriceRules.validate(p));
    }

    @Test
    void preLm532QueryBytes_readWithNoSourcesOrKinds() throws IOException {
        JsonObject pre = pre();
        JsonObject want = pre.getAsJsonObject("query");
        QueryPriceRequestProto q = QueryPriceRequestProto.parseFrom(HexFormat.of().parseHex(pre.get("query_hex").getAsString()));

        assertEquals(List.of(), q.getPriceSourcesList());
        assertEquals(List.of(), q.getPriceKindsList());

        assertEquals(want.get("as_of_seconds").getAsLong(), q.getAsOf().getTimestamp().getSeconds());
        assertEquals(PriceFrequencyProto.valueOf(want.get("frequency").getAsString()), q.getFrequency());
        assertEquals(QueryPriceRequestProto.TimeRangeCase.DATE_RANGE, q.getTimeRangeCase());
        assertEquals(want.get("date_range_start_seconds").getAsLong(), q.getDateRange().getStart().getTimestamp().getSeconds());
        assertEquals(0, q.getDateRange().getStart().getTimestamp().getNanos());
        assertEquals(want.get("date_range_end_seconds").getAsLong(), q.getDateRange().getEnd().getTimestamp().getSeconds());
        assertEquals(want.get("date_range_end_nanos").getAsInt(), q.getDateRange().getEnd().getTimestamp().getNanos());
        assertEquals(want.get("limit").getAsInt(), q.getLimit());
        assertEquals(want.get("page_token").getAsString(), q.getPageToken());
    }

    @Test
    void everyNewSourceAndKind_roundTrips() throws IOException {
        List<PriceSourceProto> sources = List.of(PriceSourceProto.QUOTE, PriceSourceProto.TRADE_REPORT, PriceSourceProto.EVALUATED);
        List<PriceKindProto> kinds = List.of(PriceKindProto.OPEN, PriceKindProto.CLOSE, PriceKindProto.INTRADAY);
        for (PriceSourceProto source : sources) {
            for (PriceKindProto kind : kinds) {
                PriceProto sent = PriceProto.newBuilder()
                        .setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID()))
                        .setSecurity(SecurityProto.newBuilder().setUuid(ProtoSerializationUtil.serializeUUID(UUID.randomUUID())))
                        .setPriceType(PriceTypeProto.PERCENTAGE)
                        .setPrice(Decimals.decimal("99.5"))
                        .setPriceSource(source)
                        .setPriceKind(kind)
                        .setTradeSize(TradeSizeProto.newBuilder().setQuantity(Decimals.decimal("1000000")).setIsCapped(true))
                        .setTradeTime(TRADE_TIME)
                        .build();
                PriceProto read = PriceProto.parseFrom(sent.toByteArray());
                String what = source + "/" + kind;
                assertEquals(sent, read, what);
                assertEquals(source, read.getPriceSource(), what);
                assertEquals(kind, read.getPriceKind(), what);
                assertEquals("1000000", Decimals.text(read.getTradeSize().getQuantity()), what);
                assertTrue(read.getTradeSize().getIsCapped(), what);
                assertEquals(TRADE_TIME, read.getTradeTime(), what);
            }
        }

        QueryPriceRequestProto query = QueryPriceRequestProto.newBuilder()
                .addAllPriceSources(sources)
                .addAllPriceKinds(kinds)
                .build();
        QueryPriceRequestProto readQuery = QueryPriceRequestProto.parseFrom(query.toByteArray());
        assertEquals(sources, readQuery.getPriceSourcesList());
        assertEquals(kinds, readQuery.getPriceKindsList());
    }

    /** LM-667: PLACEHOLDER and NYFED_OPERATION are added without renumbering, and neither is a market price. */
    @Test
    void lm667Sources_roundTripAndAreNotMarket() throws IOException {
        assertEquals(6, PriceSourceProto.PLACEHOLDER_VALUE);
        assertEquals(7, PriceSourceProto.NYFED_OPERATION_VALUE);
        for (PriceSourceProto source : List.of(PriceSourceProto.PLACEHOLDER, PriceSourceProto.NYFED_OPERATION)) {
            PriceProto read = PriceProto.parseFrom(PriceProto.newBuilder().setPriceSource(source).build().toByteArray());
            assertEquals(source, read.getPriceSource());
            assertFalse(PriceRules.isMarketPrice(read), source + " is not a market price");
        }

        PriceProto unset = PriceProto.parseFrom(PriceProto.newBuilder().build().toByteArray());
        assertEquals(PriceSourceProto.UNKNOWN_PRICE_SOURCE_VALUE, unset.getPriceSourceValue());
        assertTrue(PriceRules.isMarketPrice(unset), "an unset source still reads as MARKET");
    }
}
