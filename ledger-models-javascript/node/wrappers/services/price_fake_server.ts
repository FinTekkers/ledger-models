/**
 * Test helper, not part of the library API (LM-532): an in-memory Price gRPC
 * server on 127.0.0.1 for the PriceService.getPrice / getClosePrice tests.
 * Each test starts its own instance; nothing is shared.
 *
 * - Search: ignores every request filter (price_sources, price_kinds,
 *   date_range, horizon, as_of, frequency, search_price_input), like today's
 *   server, and pages the seeded rows `pageSize` at a time. page_token "" is
 *   offset 0, else the opaque "page-<offset>" this server handed out. Each
 *   request streams one message with that page's rows and next_page_token
 *   set when more rows remain.
 * - Every other RPC answers UNIMPLEMENTED.
 */
import * as grpc from '@grpc/grpc-js';

import { PriceService as PriceServiceDefinition } from '../../fintekkers/services/price-service/price_service_grpc_pb';
import type { PriceProto } from '../../fintekkers/models/price/price_pb';
import type { QueryPriceRequestProto } from '../../fintekkers/requests/price/query_price_request_pb';
import { QueryPriceResponseProto } from '../../fintekkers/requests/price/query_price_response_pb';
import { stampOwn } from '../util/object-types';

const PAGE_TOKEN = /^page-(\d+)$/;

export class FakePriceServer {
  readonly port: number;
  /** Every Search request received, in order. */
  readonly requests: QueryPriceRequestProto[] = [];
  private readonly rows: PriceProto[];
  private readonly pageSize: number;
  private readonly server: grpc.Server;

  private constructor(server: grpc.Server, port: number, rows: PriceProto[], pageSize: number) {
    this.server = server;
    this.port = port;
    this.rows = rows;
    this.pageSize = pageSize;
  }

  /** Starts a server on 127.0.0.1 with a free port. `pageSize` defaults to every row in one page. */
  static async start(rows: PriceProto[], pageSize?: number): Promise<FakePriceServer> {
    const server = new grpc.Server();
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
    });
    const fake = new FakePriceServer(server, port, [...rows], Math.max(1, pageSize ?? rows.length));
    // grpc-js answers UNIMPLEMENTED for every RPC left out here.
    server.addService(PriceServiceDefinition, { search: fake.search.bind(fake) });
    // grpc-js 1.8 (this package's lockfile) serves only after start().
    server.start();
    return fake;
  }

  /** `host:port` of the server. */
  get address(): string {
    return `127.0.0.1:${this.port}`;
  }

  /** Stops the server and drops open calls. */
  stop(): Promise<void> {
    return new Promise(resolve => {
      this.server.tryShutdown(() => resolve());
      this.server.forceShutdown();
    });
  }

  private search(call: grpc.ServerWritableStream<QueryPriceRequestProto, QueryPriceResponseProto>): void {
    const request = call.request;
    this.requests.push(request);
    const token = request.getPageToken();
    const match = PAGE_TOKEN.exec(token);
    if (token !== '' && !match) {
      call.emit('error', { code: grpc.status.INVALID_ARGUMENT, details: `unknown page_token '${token}'` });
      return;
    }
    const offset = match ? Number(match[1]) : 0;
    const end = offset + this.pageSize;
    call.write(stampOwn(new QueryPriceResponseProto())
      .setPriceResponseList(this.rows.slice(offset, end))
      .setNextPageToken(end < this.rows.length ? `page-${end}` : ''));
    call.end();
  }
}
