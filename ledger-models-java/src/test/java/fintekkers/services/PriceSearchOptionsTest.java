package fintekkers.services;

import com.google.protobuf.Timestamp;
import common.models.postion.Field;
import common.models.postion.PositionFilter;
import common.models.price.PriceSearchOptions;
import common.models.price.PriceSearchRequests;
import fintekkers.models.price.PriceProto;
import fintekkers.models.util.DateRange.DateRangeProto;
import fintekkers.models.util.LocalTimestamp.LocalTimestampProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.requests.price.PriceHorizonProto;
import fintekkers.requests.price.QueryPriceRequestProto;
import fintekkers.requests.price.QueryPriceRequestProto.TimeRangeCase;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * LM-661: {@link PriceSearchRequests#build} with the optional limit,
 * dateRange and horizon, and what {@link PriceService#search} sends for it
 * against {@link FakePriceServer}. With no options the request is the one
 * recorded from the wrapper before LM-661 in
 * test-fixtures/wire/lm-661-search-no-options.hex, which the Python, Rust and
 * JS tests share.
 */
class PriceSearchOptionsTest {
    private static final Path FIXTURE = Path.of("..", "test-fixtures", "wire", "lm-661-search-no-options.hex");

    /** The fixture's inputs. */
    private static final ZonedDateTime AS_OF = ZonedDateTime.of(2026, 1, 2, 15, 4, 5, 0, ZoneId.of("UTC"));
    private static final UUID SECURITY_ID = UUID.fromString("00000000-0000-0000-0000-000000000661");

    private FakePriceServer server;
    private PriceService client;

    @AfterEach
    void tearDown() throws InterruptedException {
        if (client != null) client.shutdown();
        if (server != null) server.close();
    }

    private static QueryPriceRequestProto noOptions() throws IOException {
        return QueryPriceRequestProto.parseFrom(HexFormat.of().parseHex(Files.readString(FIXTURE).trim()));
    }

    private static PositionFilter filter() {
        return PositionFilter.from(Field.SECURITY_ID, PositionFilter.Operator.EQUALS, SECURITY_ID);
    }

    private static QueryPriceRequestProto build(PriceSearchOptions options) {
        return PriceSearchRequests.build(AS_OF, filter(), List.of(), options);
    }

    /** End set, start unset. */
    private static DateRangeProto openStart() {
        return DateRangeProto.newBuilder()
                .setEnd(ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.of(2026, 12, 1, 0, 0, 0, 0, ZoneId.of("UTC"))))
                .build();
    }

    private void start(int rows, int pageSize) throws IOException {
        List<PriceProto> seeded = new ArrayList<>();
        for (int i = 0; i < rows; i++) {
            seeded.add(PriceProto.newBuilder()
                    .setUuid(ProtoSerializationUtil.serializeUUID(new UUID(0, i + 1)))
                    .setAsOf(LocalTimestampProto.newBuilder()
                            .setTimestamp(Timestamp.newBuilder().setSeconds(1_796_000_000L + i))
                            .setTimeZone("UTC"))
                    .build());
        }
        server = new FakePriceServer(seeded, pageSize);
        client = server.client();
    }

    @Test
    void noOptionsIsTheRecordedRequest() throws IOException {
        assertEquals(noOptions(), build(PriceSearchOptions.NONE));
        assertEquals(noOptions(), build(null));
    }

    @Test
    void searchSendsTheBuiltRequestUnchanged() throws IOException {
        start(0, 1);
        QueryPriceRequestProto request = build(PriceSearchOptions.NONE);
        client.search(request);
        assertEquals(List.of(noOptions()), server.searchRequests);
    }

    @Test
    void limitOnlySetsLimitAndNoTimeRange() throws IOException {
        QueryPriceRequestProto request = build(PriceSearchOptions.builder().limit(10).build());
        assertEquals(10, request.getLimit());
        assertEquals(TimeRangeCase.TIMERANGE_NOT_SET, request.getTimeRangeCase());
        assertFalse(request.hasDateRange());
        assertEquals(noOptions(), request.toBuilder().clearLimit().build());
    }

    @Test
    void openStartDateRangeOnlySetsDateRangeAndNoLimit() throws IOException {
        DateRangeProto range = openStart();
        QueryPriceRequestProto request = build(PriceSearchOptions.builder().dateRange(range).build());
        assertEquals(TimeRangeCase.DATE_RANGE, request.getTimeRangeCase());
        assertEquals(0, request.getLimit());
        assertFalse(request.getDateRange().hasStart());
        assertEquals(range.getEnd(), request.getDateRange().getEnd());
        assertEquals(ObjectTypeProto.OBJECT_TYPE_DATE_RANGE, request.getDateRange().getObjectType());
        assertEquals(noOptions(), request.toBuilder().clearDateRange().build());
    }

    @Test
    void horizonMaxOnlySetsHorizonAndNoDateRangeOrLimit() throws IOException {
        QueryPriceRequestProto request = build(PriceSearchOptions.builder().horizon(PriceHorizonProto.PRICE_HORIZON_MAX).build());
        assertEquals(TimeRangeCase.HORIZON, request.getTimeRangeCase());
        assertEquals(PriceHorizonProto.PRICE_HORIZON_MAX, request.getHorizon());
        assertFalse(request.hasDateRange());
        assertEquals(0, request.getLimit());
        assertEquals(noOptions(), request.toBuilder().clearHorizon().build());
    }

    @Test
    void withLimitSearchSendsOneRequestAndTrimsNothing() throws IOException {
        start(5, 3);
        List<PriceProto> prices = client.search(build(PriceSearchOptions.builder().limit(2).build()));
        assertEquals(1, server.searchRequests.size());
        // The stub ignores limit and sends 3 rows with a next_page_token: all 3 come back.
        assertEquals(3, prices.size());
    }

    @Test
    void withoutLimitSearchStillFollowsNextPageToken() throws IOException {
        start(5, 3);
        List<PriceProto> prices = client.search(build(PriceSearchOptions.NONE));
        assertEquals(2, server.searchRequests.size());
        assertTrue(server.searchRequests.get(1).getPageToken().length() > 0);
        assertEquals(5, prices.size());
    }

    @Test
    void badOptionsAreAnInputError() {
        assertThrows(IllegalArgumentException.class, () -> PriceSearchOptions.builder().limit(0).build());
        assertThrows(IllegalArgumentException.class, () -> PriceSearchOptions.builder().limit(-1).build());
        assertThrows(IllegalArgumentException.class, () -> PriceSearchOptions.builder()
                .dateRange(openStart()).horizon(PriceHorizonProto.PRICE_HORIZON_MAX).build());
    }
}
