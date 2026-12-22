/**
 * LM-636: SecurityService.getPriceSeries through the real gRPC client, with
 * an API key, against an in-memory Security server on 127.0.0.1 (the fake
 * below). Never the live broker or ledger. The fake lives in this file so
 * that only SecurityService.getPriceSeries names price series outside tests
 * (LM-592 guard, test_no_wrapper_code_names_price_series).
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import * as grpc from '@grpc/grpc-js';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { PriceSeriesBasisProto, PriceSeriesPointProto, PriceSeriesProto } from '../../fintekkers/models/price/price_series_pb';
import { DecimalValueProto } from '../../fintekkers/models/util/decimal_value_pb';
import { LocalDateProto } from '../../fintekkers/models/util/local_date_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import { ObjectTypeProto } from '../../fintekkers/models/util/object_type_pb';
import type { PriceSeriesRequestProto } from '../../fintekkers/requests/price/price_series_request_pb';
import { PriceSeriesResponseProto } from '../../fintekkers/requests/price/price_series_response_pb';
import { SecurityService as SecurityServiceDefinition } from '../../fintekkers/services/security-service/security_service_grpc_pb';
import { ModelValidationError } from '../models/errors';
import { ZonedDateTime } from '../models/utils/datetime';
import { UUID } from '../models/utils/uuid';
import { stampOwn } from '../util/object-types';
import { SecurityService } from './security-service/SecurityService';

const KEY = 'test-key';
const SECURITY_UUID = '5f0c2a1e-7b3d-4c8e-9a10-2b3c4d5e6f70';
const AS_OF_SECONDS = Date.UTC(2026, 11, 1, 21, 0, 0) / 1000;

/**
 * In-memory Security server on 127.0.0.1. GetPriceSeries records the request
 * and its metadata, then answers with `response`, or with `failWith` when it
 * is set. grpc-js answers UNIMPLEMENTED for every other RPC.
 */
class FakeSecurityServer {
  readonly requests: PriceSeriesRequestProto[] = [];
  readonly metadata: grpc.Metadata[] = [];
  response: PriceSeriesResponseProto = stampOwn(new PriceSeriesResponseProto());
  failWith?: grpc.status;

  private constructor(private readonly server: grpc.Server, readonly port: number) {}

  static async start(): Promise<FakeSecurityServer> {
    const server = new grpc.Server();
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, p) => (err ? reject(err) : resolve(p)));
    });
    const fake = new FakeSecurityServer(server, port);
    server.addService(SecurityServiceDefinition, {
      getPriceSeries: (call: grpc.ServerUnaryCall<PriceSeriesRequestProto, PriceSeriesResponseProto>,
        callback: grpc.sendUnaryData<PriceSeriesResponseProto>) => {
        fake.requests.push(call.request);
        fake.metadata.push(call.metadata);
        if (fake.failWith !== undefined) callback({ code: fake.failWith, details: 'fake failure' }, null);
        else callback(null, fake.response);
      },
    });
    // grpc-js 1.8 (this package's lockfile) serves only after start().
    server.start();
    return fake;
  }

  stop(): Promise<void> {
    return new Promise(resolve => {
      this.server.tryShutdown(() => resolve());
      this.server.forceShutdown();
    });
  }
}

// Every variable the SECURITY address lookup reads; each test sets only the fake's.
const LOOKUP_VARS = ['BROKER_HOST', 'API_URL', 'LEDGER_SERVICE_HOST', 'LEDGER_SERVICE_PORT'];
let saved: Array<string | undefined>;
let fake: FakeSecurityServer;

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function iso(d: LocalDateProto | undefined): string {
  return `${d!.getYear()}-${String(d!.getMonth()).padStart(2, '0')}-${String(d!.getDay()).padStart(2, '0')}`;
}

function asOf(): ZonedDateTime {
  return new ZonedDateTime(new LocalTimestampProto()
    .setTimestamp(new Timestamp().setSeconds(AS_OF_SECONDS).setNanos(0)).setTimeZone('UTC'));
}

beforeEach(async () => {
  saved = LOOKUP_VARS.map(k => process.env[k]);
  LOOKUP_VARS.forEach(k => setEnv(k, undefined));
  fake = await FakeSecurityServer.start();
  setEnv('LEDGER_SERVICE_HOST', '127.0.0.1');
  setEnv('LEDGER_SERVICE_PORT', String(fake.port));
});

afterEach(async () => {
  await fake.stop();
  LOOKUP_VARS.forEach((k, i) => setEnv(k, saved[i]));
  jest.restoreAllMocks();
});

describe('SecurityService.getPriceSeries', () => {
  test('sends the security, both bases in order, the dates, as_of and x-api-key', async () => {
    const response = await new SecurityService(KEY).getPriceSeries(
      SECURITY_UUID,
      [PriceSeriesBasisProto.TOTAL_RETURN, PriceSeriesBasisProto.RAW],
      '2026-01-02',
      '2026-11-30',
      asOf(),
    );

    expect(response.getObjectType()).toBe(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_RESPONSE);
    expect(fake.requests).toHaveLength(1);
    const request = fake.requests[0];
    expect(request.getObjectType()).toBe(ObjectTypeProto.OBJECT_TYPE_PRICE_SERIES_REQUEST);
    expect(UUID.fromUUIDProto(request.getSecurityId())!.toString()).toBe(SECURITY_UUID);
    expect(request.getBasesList()).toEqual([PriceSeriesBasisProto.TOTAL_RETURN, PriceSeriesBasisProto.RAW]);
    expect(iso(request.getStartDate())).toBe('2026-01-02');
    expect(iso(request.getEndDate())).toBe('2026-11-30');
    expect(request.hasAsOf()).toBe(true);
    expect(request.getAsOf()!.getTimestamp()!.getSeconds()).toBe(AS_OF_SECONDS);
    expect(request.getAsOf()!.getTimeZone()).toBe('UTC');
    expect(fake.metadata[0].get('x-api-key')).toEqual([KEY]);
  });

  test('leaves as_of unset when asOf is omitted', async () => {
    await new SecurityService(KEY).getPriceSeries(
      new UUID(UUID.fromString(SECURITY_UUID)), [PriceSeriesBasisProto.PRICE_RETURN], '2026-01-02', '2026-01-31');

    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0].hasAsOf()).toBe(false);
    expect(fake.requests[0].getBasesList()).toEqual([PriceSeriesBasisProto.PRICE_RETURN]);
    expect(fake.metadata[0].get('x-api-key')).toEqual([KEY]);
  });

  test('returns the GetPriceSeries response unchanged', async () => {
    const point = new PriceSeriesPointProto()
      .setDate(new LocalDateProto().setYear(2026).setMonth(1).setDay(2))
      // 50.50: unscaled 5050 (0x13ba), scale 2.
      .setValue(new DecimalValueProto().setUnscaledValue(Uint8Array.of(0x13, 0xba)).setScale(2));
    fake.response = stampOwn(new PriceSeriesResponseProto())
      .setSecurityId(new UUID(UUID.fromString(SECURITY_UUID)).toUUIDProto())
      .setSeriesList([new PriceSeriesProto().setBasis(PriceSeriesBasisProto.TOTAL_RETURN).setPointsList([point])]);

    const response = await new SecurityService(KEY).getPriceSeries(
      SECURITY_UUID, [PriceSeriesBasisProto.TOTAL_RETURN], '2026-01-02', '2026-01-02');

    expect(Buffer.from(response.serializeBinary()).toString('hex'))
      .toBe(Buffer.from(fake.response.serializeBinary()).toString('hex'));
    expect(response.getSeriesList()[0].getPointsList()[0].getValue()!.getScale()).toBe(2);
  });

  test('empty bases: ModelValidationError on bases and no call', async () => {
    const call = new SecurityService(KEY).getPriceSeries(SECURITY_UUID, [], '2026-01-02', '2026-01-31');

    await expect(call).rejects.toBeInstanceOf(ModelValidationError);
    await call.catch((e: ModelValidationError) => expect(e.violations.map(v => v.getField())).toEqual(['bases']));
    expect(fake.requests).toHaveLength(0);
  });

  test('a failed call never puts the key in the error or the console', async () => {
    fake.failWith = grpc.status.UNAVAILABLE;
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const)
      .map(level => jest.spyOn(console, level).mockImplementation(() => undefined));

    const err = await new SecurityService(KEY)
      .getPriceSeries(SECURITY_UUID, [PriceSeriesBasisProto.RAW], '2026-01-02', '2026-01-31')
      .then(() => { throw new Error('expected a failure'); }, (e: grpc.ServiceError) => e);

    expect(err.code).toBe(grpc.status.UNAVAILABLE);
    expect(fake.metadata[0].get('x-api-key')).toEqual([KEY]);
    expect(err.message).not.toContain(KEY);
    expect(JSON.stringify(err)).not.toContain(KEY);
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
  });
});
