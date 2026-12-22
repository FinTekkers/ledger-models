package fintekkers.services;

import com.google.protobuf.Timestamp;
import common.models.postion.Field;
import common.models.postion.PositionFilter;
import common.models.price.PriceSelection;
import common.util.ObjectTypes;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceSourceProto;
import fintekkers.models.util.DateRange.DateRangeProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.requests.price.PriceHorizonProto;
import fintekkers.requests.price.QueryPriceRequestProto;
import fintekkers.requests.price.QueryPriceResponseProto;
import fintekkers.services.price_service.PriceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import protos.serializers.position.PositionFilterSerializer;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Client for the Price service (LM-532): the price of a security at a time,
 * and its close on a day. Mirrors the shape of {@link SecurityMetricService}.
 *
 * <p>The default endpoint comes from {@link ServiceAddress} for the price
 * service: the broker when {@code BROKER_HOST} is set, else
 * {@code PRICE_SERVICE_HOST/_PORT}, else {@code API_URL}, else
 * {@code localhost}, on the price port.
 *
 * <p>Until PSR-60 the server ignores price_sources and price_kinds, so this
 * client sends them and also filters the rows itself with
 * {@link PriceSelection}: with no sources named, TRADE_REPORT prices are left
 * out. Every Search is paged to the end, except a {@link #search} request
 * that sets {@code limit} (LM-661). A gRPC failure throws a
 * {@link PriceServiceException} naming {@code host:port}; it is never read as
 * "no price".
 */
public class PriceService {

    /** Deadline of each Search call (one page). */
    static final Duration DEFAULT_DEADLINE = Duration.ofSeconds(30);
    /** The page size asked for. */
    static final int PAGE_LIMIT = 1000;
    /** The window of {@link #getPrice}, matching PRICE_HORIZON_1_WEEK: as_of - 7 x 24h to as_of. */
    static final Duration PRICE_WINDOW = Duration.ofDays(7);

    private static final ZoneId UTC = ZoneId.of("UTC");

    private static volatile PriceService defaultInstance;

    private final Endpoint endpoint;
    private final ManagedChannel channel;
    private final PriceGrpc.PriceBlockingStub stub;

    public PriceService(String url, int port, boolean isHttp) {
        ManagedChannelBuilder<?> builder = ManagedChannelBuilder.forAddress(url, port);
        if (isHttp) builder.usePlaintext();
        this.channel = builder.build();
        this.endpoint = new Endpoint(url, port, isHttp);
        this.stub = PriceGrpc.newBlockingStub(channel);
    }

    static PriceService fromEnv(Function<String, String> env) {
        Endpoint e = ServiceAddress.resolve(ServiceAddress.Service.PRICE, env);
        return new PriceService(e.url(), e.port(), e.isHttp());
    }

    /**
     * Built on first call, not at class load, so a bad environment value
     * fails every call with the message naming the variable.
     */
    public static PriceService getInstance() {
        PriceService instance = defaultInstance;
        if (instance == null) {
            synchronized (PriceService.class) {
                instance = defaultInstance;
                if (instance == null) {
                    instance = fromEnv(System::getenv);
                    defaultInstance = instance;
                }
            }
        }
        return instance;
    }

    public Endpoint getEndpoint() {
        return endpoint;
    }

    void shutdown() {
        channel.shutdownNow();
    }

    /**
     * Every price the Search matches, following next_page_token to the last
     * page. With {@code limit} set (above 0), which caps the total items
     * across the Search stream, the request is sent once and next_page_token
     * is not followed (LM-661), as the JS and Python wrappers read one stream.
     * With {@code request.price_sources} empty, TRADE_REPORT prices are
     * dropped; else only prices with a named source are kept. Build the
     * request with {@link common.models.price.PriceSearchRequests#build}.
     */
    public List<PriceProto> search(QueryPriceRequestProto request) {
        List<Integer> sources = request.getPriceSourcesValueList();
        List<PriceProto> rows = request.getLimit() > 0 ? searchOnePage(request) : searchAllPages(request);
        return rows.stream()
                .filter(p -> PriceSelection.matchesSourceValues(p, sources))
                .toList();
    }

    /** {@link #getPrice(UUID, ZonedDateTime, Collection)} with no sources: any source but TRADE_REPORT. */
    public Optional<PriceProto> getPrice(UUID securityId, ZonedDateTime asOf) {
        return getPrice(securityId, asOf, List.of());
    }

    /**
     * The latest price of the security in the week up to {@code asOf}
     * ({@code asOf} - 7 x 24h to {@code asOf}, both inclusive) from
     * {@code sources}, or from every source but TRADE_REPORT when none are
     * named. Empty when there is none.
     */
    public Optional<PriceProto> getPrice(UUID securityId, ZonedDateTime asOf, Collection<PriceSourceProto> sources) {
        Instant end = asOf.toInstant();
        Instant start = end.minus(PRICE_WINDOW);
        QueryPriceRequestProto request = baseRequest(securityId)
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(asOf.withZoneSameInstant(UTC)))
                .setHorizon(PriceHorizonProto.PRICE_HORIZON_1_WEEK)
                .addAllPriceSources(sources)
                .build();
        List<PriceProto> rows = searchAllPages(request).stream()
                .filter(within(start, end, true))
                .filter(p -> PriceSelection.matchesSources(p, sources))
                .toList();
        return PriceSelection.latest(rows);
    }

    /**
     * The close of the security on the UTC day {@code date}: its latest CLOSE
     * price that day, else its latest price that day with a warning, else none.
     * TRADE_REPORT prices are never the close, and an earlier day is never
     * returned. See {@link PriceSelection#selectClose}.
     */
    public PriceSelection.ClosePrice getClosePrice(UUID securityId, LocalDate date) {
        ZonedDateTime start = date.atStartOfDay(UTC);
        ZonedDateTime end = date.atTime(LocalTime.MAX).atZone(UTC);
        QueryPriceRequestProto request = baseRequest(securityId)
                .setAsOf(ProtoSerializationUtil.serializeTimestamp(ZonedDateTime.now(UTC)))
                .setDateRange(ObjectTypes.stamp(DateRangeProto.newBuilder(), ObjectTypeProto.OBJECT_TYPE_DATE_RANGE)
                        .setStart(ProtoSerializationUtil.serializeTimestamp(start))
                        .setEnd(ProtoSerializationUtil.serializeTimestamp(end)))
                .build();
        List<PriceProto> sameDay = searchAllPages(request).stream()
                .filter(within(start.toInstant(), date.plusDays(1).atStartOfDay(UTC).toInstant(), false))
                .toList();
        return PriceSelection.selectClose(sameDay, date);
    }

    /** A Search for one security's prices, a page at a time, with no frequency. */
    private static QueryPriceRequestProto.Builder baseRequest(UUID securityId) {
        PositionFilter filter = PositionFilter.from(Field.SECURITY_ID, PositionFilter.Operator.EQUALS, securityId);
        return ObjectTypes.stamp(QueryPriceRequestProto.newBuilder(), ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_REQUEST)
                .setSearchPriceInput(PositionFilterSerializer.getInstance().serialize(filter))
                .setLimit(PAGE_LIMIT);
    }

    /** as_of from {@code start} (inclusive) to {@code end}, inclusive or exclusive. */
    private static Predicate<PriceProto> within(Instant start, Instant end, boolean endInclusive) {
        return p -> {
            Timestamp ts = p.getAsOf().getTimestamp();
            Instant asOf = Instant.ofEpochSecond(ts.getSeconds(), ts.getNanos());
            int toEnd = asOf.compareTo(end);
            return !asOf.isBefore(start) && (endInclusive ? toEnd <= 0 : toEnd < 0);
        };
    }

    /**
     * Every row of every page, unfiltered. The same request is re-sent with
     * page_token set to the final message's next_page_token until it is empty.
     */
    private List<PriceProto> searchAllPages(QueryPriceRequestProto request) {
        List<PriceProto> rows = new ArrayList<>();
        String token = request.getPageToken();
        while (true) {
            String next = "";
            for (QueryPriceResponseProto page : searchOnce(request.toBuilder().setPageToken(token).build())) {
                rows.addAll(page.getPriceResponseList());
                next = page.getNextPageToken();
            }
            if (next.isEmpty()) return rows;
            if (next.equals(token)) {
                throw new PriceServiceException("Price Search at " + address()
                        + " returned the page_token it was sent (" + next + ")", null, null);
            }
            token = next;
        }
    }

    /** Every row of one Search call, unfiltered; next_page_token is not followed. */
    private List<PriceProto> searchOnePage(QueryPriceRequestProto request) {
        List<PriceProto> rows = new ArrayList<>();
        for (QueryPriceResponseProto page : searchOnce(request)) {
            rows.addAll(page.getPriceResponseList());
        }
        return rows;
    }

    /** One Search call, the whole stream read inside the deadline so a failure mid-stream is mapped too. */
    private List<QueryPriceResponseProto> searchOnce(QueryPriceRequestProto request) {
        try {
            List<QueryPriceResponseProto> messages = new ArrayList<>();
            stub.withDeadlineAfter(DEFAULT_DEADLINE.toMillis(), TimeUnit.MILLISECONDS)
                    .search(request)
                    .forEachRemaining(messages::add);
            return messages;
        } catch (StatusRuntimeException e) {
            Status status = e.getStatus();
            String details = status.getDescription() == null ? "" : " (" + status.getDescription() + ")";
            if (status.getCode() == Status.Code.UNAVAILABLE) {
                throw new PriceServiceException.ServiceUnavailable(
                        "Price service unreachable at " + address() + details, e);
            }
            throw new PriceServiceException("Price Search failed at " + address() + ": " + status.getCode() + details,
                    status.getCode().name(), e);
        }
    }

    private String address() {
        return endpoint.url() + ":" + endpoint.port();
    }

    /**
     * The Price service failed or answered with something unusable. The
     * message names the address ({@code host:port}) and the gRPC status code.
     */
    public static class PriceServiceException extends RuntimeException {

        /** gRPC status code name, e.g. {@code NOT_FOUND}; {@code null} when the failure was not a gRPC status. */
        private final String statusCode;

        public PriceServiceException(String message, String statusCode, Throwable cause) {
            super(message, cause);
            this.statusCode = statusCode;
        }

        public String getStatusCode() {
            return statusCode;
        }

        /** The service could not be reached (gRPC UNAVAILABLE). */
        public static class ServiceUnavailable extends PriceServiceException {
            public ServiceUnavailable(String message, Throwable cause) {
                super(message, "UNAVAILABLE", cause);
            }
        }
    }
}
