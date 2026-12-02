import type { PriceProto } from '../../fintekkers/models/price/price_pb';
import type { QueryPriceRequestProto } from '../../fintekkers/requests/price/query_price_request_pb';
export declare class FakePriceServer {
    readonly port: number;
    /** Every Search request received, in order. */
    readonly requests: QueryPriceRequestProto[];
    private readonly rows;
    private readonly pageSize;
    private readonly server;
    private constructor();
    /** Starts a server on 127.0.0.1 with a free port. `pageSize` defaults to every row in one page. */
    static start(rows: PriceProto[], pageSize?: number): Promise<FakePriceServer>;
    /** `host:port` of the server. */
    get address(): string;
    /** Stops the server and drops open calls. */
    stop(): Promise<void>;
    private search;
}
