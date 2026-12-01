package fintekkers.services;

import common.util.ObjectTypes;
import fintekkers.models.price.PriceProto;
import fintekkers.models.util.ObjectTypeProto;
import fintekkers.requests.price.QueryPriceRequestProto;
import fintekkers.requests.price.QueryPriceResponseProto;
import fintekkers.services.price_service.PriceGrpc;
import io.grpc.Server;
import io.grpc.netty.NettyServerBuilder;
import io.grpc.stub.StreamObserver;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;

/**
 * Tests only (LM-532): an in-memory Price gRPC service on 127.0.0.1, a free
 * port, one per test. Like today's server it ignores every request filter
 * (price_sources, price_kinds, date_range, horizon, as_of, frequency,
 * search_price_input) and returns every seeded row.
 *
 * <p>Search streams one message per request: the page at the offset the
 * page_token names ("" is 0, else the "page-&lt;offset&gt;" token it handed
 * out), with next_page_token set while rows remain. Every request is kept,
 * in order. The other RPCs answer UNIMPLEMENTED.
 */
final class FakePriceServer implements AutoCloseable {

    private static final String TOKEN_PREFIX = "page-";

    final List<QueryPriceRequestProto> searchRequests = new CopyOnWriteArrayList<>();

    private final List<PriceProto> rows;
    private final int pageSize;
    private final Server server;

    /** Serves {@code rows} in one page. */
    FakePriceServer(List<PriceProto> rows) throws IOException {
        this(rows, Math.max(rows.size(), 1));
    }

    FakePriceServer(List<PriceProto> rows, int pageSize) throws IOException {
        if (pageSize < 1) throw new IllegalArgumentException("pageSize must be at least 1: " + pageSize);
        this.rows = List.copyOf(rows);
        this.pageSize = pageSize;
        this.server = NettyServerBuilder.forAddress(new InetSocketAddress("127.0.0.1", 0))
                .addService(new Service())
                .build()
                .start();
    }

    int port() {
        return server.getPort();
    }

    /** A client of this server over plaintext. */
    PriceService client() {
        return new PriceService("127.0.0.1", port(), true);
    }

    @Override
    public void close() throws InterruptedException {
        server.shutdownNow();
        server.awaitTermination(5, TimeUnit.SECONDS);
    }

    private final class Service extends PriceGrpc.PriceImplBase {

        @Override
        public void search(QueryPriceRequestProto request, StreamObserver<QueryPriceResponseProto> out) {
            searchRequests.add(request);
            String token = request.getPageToken();
            int offset = token.isEmpty() ? 0 : Integer.parseInt(token.substring(TOKEN_PREFIX.length()));
            int end = Math.min(offset + pageSize, rows.size());
            QueryPriceResponseProto.Builder page = ObjectTypes.stamp(QueryPriceResponseProto.newBuilder(),
                            ObjectTypeProto.OBJECT_TYPE_QUERY_PRICE_RESPONSE)
                    .setQueryPriceRequest(request)
                    .addAllPriceResponse(rows.subList(Math.min(offset, end), end));
            if (end < rows.size()) page.setNextPageToken(TOKEN_PREFIX + end);
            out.onNext(page.build());
            out.onCompleted();
        }
    }
}
