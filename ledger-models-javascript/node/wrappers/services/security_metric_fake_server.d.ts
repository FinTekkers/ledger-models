/**
 * Test helper, not part of the library API (LM-485): an in-memory
 * SecurityMetric gRPC server on 127.0.0.1 for the SecurityMetricService
 * tests. It counts calls per RPC and keeps every request.
 *
 * - GetLatest: walks the requested securities in reverse order; omits a
 *   security with no data for any metric; else returns its latest point on
 *   or before `date` (a zero-point series when there is none).
 * - Search: streams the range in messages of 2 points; one zero-point
 *   message when there are none.
 * - CreateOrUpdate: stores the points and returns the series header with a
 *   distinct as_of per call (2026-11-23T21:00:00Z plus the call count in seconds).
 */
import * as grpc from '@grpc/grpc-js';
import { SecurityMetricTypeProto } from '../../fintekkers/models/security/security_metric_type_pb';
import { type CreateSecurityMetricRequestProto } from '../../fintekkers/requests/security_metric/create_security_metric_request_pb';
import { type GetLatestSecurityMetricRequestProto } from '../../fintekkers/requests/security_metric/get_latest_security_metric_request_pb';
import { type SearchSecurityMetricRequestProto } from '../../fintekkers/requests/security_metric/search_security_metric_request_pb';
/** The seeded SPY security: SHARES_OUTSTANDING 2026-11-19 → 15204137000, 2026-11-20 → 15210000000. */
export declare const SPY_UUID = "5f0c2a1e-7b3d-4c8e-9a10-2b3c4d5e6f70";
export declare class FakeSecurityMetricServer {
    readonly port: number;
    readonly calls: {
        getLatest: number;
        search: number;
        createOrUpdate: number;
    };
    readonly getLatestRequests: GetLatestSecurityMetricRequestProto[];
    readonly searchRequests: SearchSecurityMetricRequestProto[];
    readonly createRequests: CreateSecurityMetricRequestProto[];
    /** The RPC name and metadata of every call, in order (LM-636). */
    readonly received: Array<{
        rpc: 'GetLatest' | 'Search' | 'CreateOrUpdate';
        metadata: grpc.Metadata;
    }>;
    /** `${uuid}|${metric}` → ISO date → canonical decimal string. */
    private readonly store;
    private readonly server;
    private constructor();
    /** Starts a server on 127.0.0.1 with a free port, seeded with SPY. */
    static start(): Promise<FakeSecurityMetricServer>;
    /** `host:port` of the server. */
    get address(): string;
    /** Adds points for (uuid, metric). */
    seed(uuid: string, metric: SecurityMetricTypeProto, points: Array<[string, string]>): void;
    /** Stops the server and drops open calls. */
    stop(): Promise<void>;
    private knows;
    private sorted;
    private series;
    private getLatest;
    private search;
    private createOrUpdate;
}
