/**
 * LM-636: the SecurityMetric gRPC fetcher's apiKey option. With a key, every
 * call (GetLatest, Search, CreateOrUpdate) carries exactly one `x-api-key`;
 * without one, the metadata is what it was before the option existed. Runs
 * against the in-memory SecurityMetric server on 127.0.0.1
 * (security_metric_fake_server.ts), never the live price-service or broker.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import * as grpc from '@grpc/grpc-js';
import { SecurityMetricTypeProto } from '../../fintekkers/models/security/security_metric_type_pb';
import { CreateSecurityMetricRequestProto } from '../../fintekkers/requests/security_metric/create_security_metric_request_pb';
import { SecurityMetricServiceError } from '../models/security/security_metric';
import { Service, resolve } from '../util/serviceaddress';
import {
  GrpcSecurityMetricFetcher,
  SecurityMetricService,
  type GrpcFetcherOptions,
} from './security-metric-service/SecurityMetricService';
import { FakeSecurityMetricServer, SPY_UUID } from './security_metric_fake_server';

const KEY = 'test-key';
const SHARES = SecurityMetricTypeProto.SHARES_OUTSTANDING;

let fake: FakeSecurityMetricServer;
let fetchers: GrpcSecurityMetricFetcher[];
let services: SecurityMetricService[];

function env(port: number): Record<string, string> {
  return { PRICE_SERVICE_HOST: '127.0.0.1', PRICE_SERVICE_PORT: String(port) };
}

function fetcher(options: GrpcFetcherOptions = {}): GrpcSecurityMetricFetcher {
  const f = new GrpcSecurityMetricFetcher(resolve(Service.SECURITY_METRIC, env(fake.port)), options);
  fetchers.push(f);
  return f;
}

function service(s: SecurityMetricService): SecurityMetricService {
  services.push(s);
  return s;
}

/** One GetLatest, one Search and one CreateOrUpdate through `s`. */
async function callAllThree(s: SecurityMetricService): Promise<void> {
  await s.get(SHARES, [SPY_UUID], '2026-11-23');
  await s.getHistory(SHARES, SPY_UUID, '2026-11-01', '2026-11-30');
  await s.record(SHARES, SPY_UUID, { '2026-11-21': '15210000000' });
}

function keysOf(metadata: grpc.Metadata): string[] {
  return Object.keys(metadata.getMap()).sort();
}

beforeEach(async () => {
  fake = await FakeSecurityMetricServer.start();
  fetchers = [];
  services = [];
});

afterEach(async () => {
  services.forEach(s => s.close());
  fetchers.forEach(f => f.close());
  await fake.stop();
  jest.restoreAllMocks();
});

describe('GrpcSecurityMetricFetcher apiKey', () => {
  test('with a key, GetLatest, Search and CreateOrUpdate each send x-api-key once', async () => {
    await callAllThree(service(new SecurityMetricService({ fetcher: fetcher({ apiKey: KEY }) })));

    expect(fake.received.map(r => r.rpc)).toEqual(['GetLatest', 'Search', 'CreateOrUpdate']);
    for (const { metadata } of fake.received) expect(metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('two calls on one fetcher each carry exactly one x-api-key', async () => {
    const s = service(new SecurityMetricService({ fetcher: fetcher({ apiKey: KEY }) }));
    await callAllThree(s);
    await callAllThree(s);

    expect(fake.received).toHaveLength(6);
    for (const { metadata } of fake.received) expect(metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('without a key, no x-api-key and no other custom key on any call', async () => {
    await callAllThree(service(new SecurityMetricService({ fetcher: fetcher({ apiKey: KEY }) })));
    const keyed = fake.received.splice(0).map(r => keysOf(r.metadata));
    await callAllThree(service(new SecurityMetricService({ fetcher: fetcher() })));

    expect(fake.received.map(r => r.rpc)).toEqual(['GetLatest', 'Search', 'CreateOrUpdate']);
    fake.received.forEach(({ metadata }, i) => {
      expect(metadata.get('x-api-key')).toEqual([]);
      expect(keysOf(metadata)).toEqual(keyed[i].filter(k => k !== 'x-api-key'));
    });
  });

  test('new SecurityMetricService({ apiKey }) passes the key to its default fetcher', async () => {
    await service(new SecurityMetricService({ env: env(fake.port), apiKey: KEY })).get(SHARES, [SPY_UUID], '2026-11-23');

    expect(fake.received).toHaveLength(1);
    expect(fake.received[0].metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('SecurityMetricService.fromEnv(env, { apiKey }) passes the key to its default fetcher', async () => {
    await service(SecurityMetricService.fromEnv(env(fake.port), { apiKey: KEY }))
      .getHistory(SHARES, SPY_UUID, '2026-11-01', '2026-11-30');

    expect(fake.received).toHaveLength(1);
    expect(fake.received[0].metadata.get('x-api-key')).toEqual([KEY]);
  });

  test('a failed call never puts the key in the error or the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const)
      .map(level => jest.spyOn(console, level).mockImplementation(() => undefined));

    // The fake rejects a CreateOrUpdate with no series as INVALID_ARGUMENT.
    const err = await fetcher({ apiKey: KEY }).createOrUpdate(new CreateSecurityMetricRequestProto())
      .then(() => { throw new Error('expected a failure'); }, (e: SecurityMetricServiceError) => e);

    expect(err).toBeInstanceOf(SecurityMetricServiceError);
    expect(err.codeName).toBe('INVALID_ARGUMENT');
    expect(fake.received[0].metadata.get('x-api-key')).toEqual([KEY]);
    expect(err.message).not.toContain(KEY);
    expect(JSON.stringify(err)).not.toContain(KEY);
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
  });
});
