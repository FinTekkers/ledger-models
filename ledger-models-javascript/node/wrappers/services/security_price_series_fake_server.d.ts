/**
 * Test helper, not part of the library API (LM-636): an in-memory Security
 * gRPC server on 127.0.0.1 for the SecurityService.getPriceSeries tests.
 * Each test starts its own instance; nothing is shared.
 *
 * - GetPriceSeries: records the request and its metadata, then answers with
 *   an empty PriceSeriesResponseProto, or with `failWith` when it is set.
 * - Every other RPC answers UNIMPLEMENTED.
 */
import * as grpc from '@grpc/grpc-js';
import type { PriceSeriesRequestProto } from '../../fintekkers/requests/price/price_series_request_pb';
export declare class FakeSecurityPriceSeriesServer {
    readonly port: number;
    /** Every GetPriceSeries request received, in order. */
    readonly requests: PriceSeriesRequestProto[];
    /** The metadata of each request in `requests`. */
    readonly metadata: grpc.Metadata[];
    /** When set, GetPriceSeries fails with this status. */
    failWith?: grpc.status;
    private readonly server;
    private constructor();
    /** Starts a server on 127.0.0.1 with a free port. */
    static start(): Promise<FakeSecurityPriceSeriesServer>;
    /** Stops the server and drops open calls. */
    stop(): Promise<void>;
    private getPriceSeries;
}
