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

import { SecurityService as SecurityServiceDefinition } from '../../fintekkers/services/security-service/security_service_grpc_pb';
import type { PriceSeriesRequestProto } from '../../fintekkers/requests/price/price_series_request_pb';
import { PriceSeriesResponseProto } from '../../fintekkers/requests/price/price_series_response_pb';
import { stampOwn } from '../util/object-types';

export class FakeSecurityPriceSeriesServer {
  readonly port: number;
  /** Every GetPriceSeries request received, in order. */
  readonly requests: PriceSeriesRequestProto[] = [];
  /** The metadata of each request in `requests`. */
  readonly metadata: grpc.Metadata[] = [];
  /** When set, GetPriceSeries fails with this status. */
  failWith?: grpc.status;
  private readonly server: grpc.Server;

  private constructor(server: grpc.Server, port: number) {
    this.server = server;
    this.port = port;
  }

  /** Starts a server on 127.0.0.1 with a free port. */
  static async start(): Promise<FakeSecurityPriceSeriesServer> {
    const server = new grpc.Server();
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
    });
    const fake = new FakeSecurityPriceSeriesServer(server, port);
    // grpc-js answers UNIMPLEMENTED for every RPC left out here.
    server.addService(SecurityServiceDefinition, { getPriceSeries: fake.getPriceSeries.bind(fake) });
    // grpc-js 1.8 (this package's lockfile) serves only after start().
    server.start();
    return fake;
  }

  /** Stops the server and drops open calls. */
  stop(): Promise<void> {
    return new Promise(resolve => {
      this.server.tryShutdown(() => resolve());
      this.server.forceShutdown();
    });
  }

  private getPriceSeries(
    call: grpc.ServerUnaryCall<PriceSeriesRequestProto, PriceSeriesResponseProto>,
    callback: grpc.sendUnaryData<PriceSeriesResponseProto>,
  ): void {
    this.requests.push(call.request);
    this.metadata.push(call.metadata);
    if (this.failWith !== undefined) {
      callback({ code: this.failWith, details: 'fake GetPriceSeries failure' }, null);
      return;
    }
    callback(null, stampOwn(new PriceSeriesResponseProto()));
  }
}
