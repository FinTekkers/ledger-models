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

import { ValuationService as ValuationServiceDefinition } from '../../fintekkers/services/valuation-service/valuation_service_grpc_pb';
import type { ValuationRequestProto } from '../../fintekkers/requests/valuation/valuation_request_pb';
import { ValuationResponseProto } from '../../fintekkers/requests/valuation/valuation_response_pb';
import type { CurveRequestProto } from '../../fintekkers/requests/valuation/curve_request_pb';
import { CurveResponseProto } from '../../fintekkers/requests/valuation/curve_response_pb';
import type { PriceSeriesInputProto } from '../../fintekkers/requests/valuation/price_series_input_pb';
import { PriceSeriesResponseProto } from '../../fintekkers/requests/price/price_series_response_pb';
import { stampOwn } from '../util/object-types';

export type ValuationRpc = 'RunValuation' | 'RunCurve' | 'RunPriceSeries';

export interface ReceivedCall {
  rpc: ValuationRpc;
  /** The request as received, re-serialized. */
  bytes: Uint8Array;
  metadata: grpc.Metadata;
}

export class FakeValuationServer {
  readonly port: number;
  /** Every call received, in order. */
  readonly calls: ReceivedCall[] = [];
  /** When set, every RPC fails with this status. */
  failWith?: grpc.status;
  private readonly server: grpc.Server;

  private constructor(server: grpc.Server, port: number) {
    this.server = server;
    this.port = port;
  }

  /** Starts a server on 127.0.0.1 with a free port. */
  static async start(): Promise<FakeValuationServer> {
    const server = new grpc.Server();
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
    });
    const fake = new FakeValuationServer(server, port);
    server.addService(ValuationServiceDefinition, {
      runValuation: (call: grpc.ServerUnaryCall<ValuationRequestProto, ValuationResponseProto>,
        callback: grpc.sendUnaryData<ValuationResponseProto>) =>
        fake.answer('RunValuation', call, callback, () => stampOwn(new ValuationResponseProto())),
      runCurve: (call: grpc.ServerUnaryCall<CurveRequestProto, CurveResponseProto>,
        callback: grpc.sendUnaryData<CurveResponseProto>) =>
        fake.answer('RunCurve', call, callback, () => stampOwn(new CurveResponseProto())),
      runPriceSeries: (call: grpc.ServerUnaryCall<PriceSeriesInputProto, PriceSeriesResponseProto>,
        callback: grpc.sendUnaryData<PriceSeriesResponseProto>) =>
        fake.answer('RunPriceSeries', call, callback, () => stampOwn(new PriceSeriesResponseProto())),
    });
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

  private answer<Req extends { serializeBinary(): Uint8Array }, Res>(
    rpc: ValuationRpc,
    call: grpc.ServerUnaryCall<Req, Res>,
    callback: grpc.sendUnaryData<Res>,
    response: () => Res,
  ): void {
    this.calls.push({ rpc, bytes: call.request.serializeBinary(), metadata: call.metadata });
    if (this.failWith !== undefined) {
      callback({ code: this.failWith, details: `fake ${rpc} failure` }, null);
      return;
    }
    callback(null, response());
  }
}
