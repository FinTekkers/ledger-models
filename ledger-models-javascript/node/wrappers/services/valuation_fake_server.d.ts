/**
 * Test helper, not part of the library API (LM-636): an in-memory Valuation
 * gRPC server on 127.0.0.1 for the ValuationService tests. Each test starts
 * its own instance; nothing is shared.
 *
 * - RunValuation, RunCurve, RunPriceSeries: each records the RPC name, the
 *   request bytes as received and the metadata, then answers with an empty
 *   response, or with `failWith` when it is set.
 */
import * as grpc from '@grpc/grpc-js';
export type ValuationRpc = 'RunValuation' | 'RunCurve' | 'RunPriceSeries';
export interface ReceivedCall {
    rpc: ValuationRpc;
    /** The request as received, re-serialized. */
    bytes: Uint8Array;
    metadata: grpc.Metadata;
}
export declare class FakeValuationServer {
    readonly port: number;
    /** Every call received, in order. */
    readonly calls: ReceivedCall[];
    /** When set, every RPC fails with this status. */
    failWith?: grpc.status;
    private readonly server;
    private constructor();
    /** Starts a server on 127.0.0.1 with a free port. */
    static start(): Promise<FakeValuationServer>;
    /** Stops the server and drops open calls. */
    stop(): Promise<void>;
    private answer;
}
