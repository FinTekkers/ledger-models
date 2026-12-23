import LinkResolver from './link-resolver';
import Price from '../models/price/Price';
import { UUID } from '../models/utils/uuid';
import * as LinkCacheModuleTop from './link-cache';

import { SecurityProto } from '../../fintekkers/models/security/security_pb';
import type { PortfolioProto } from '../../fintekkers/models/portfolio/portfolio_pb';
import { PriceProto } from '../../fintekkers/models/price/price_pb';
import { DecimalValueProto } from '../../fintekkers/models/util/decimal_value_pb';
import { IdentifierProto } from '../../fintekkers/models/security/identifier/identifier_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { QuerySecurityResponseProto } from '../../fintekkers/requests/security/query_security_response_pb';
import type { QuerySecurityRequestProto } from '../../fintekkers/requests/security/query_security_request_pb';
import { QueryPortfolioResponseProto } from '../../fintekkers/requests/portfolio/query_portfolio_response_pb';
import type { QueryPortfolioRequestProto } from '../../fintekkers/requests/portfolio/query_portfolio_request_pb';

interface CallLog {
  count: number;
  uuids: string[][];
  asOfSeconds: (number | null)[];   // null = unset (latest)
}

function newCallLog(): CallLog {
  return { count: 0, uuids: [], asOfSeconds: [] };
}

// Minimal mock for the security gRPC client. The LinkResolver only calls
// `getByIds`; we node-style invoke the callback with a fake response built
// from a pre-canned UUID → SecurityProto map. The mock also records each
// call's as_of (in seconds since epoch, or null if unset) so tests can
// assert per-bucket RPC behavior.
function mockSecurityClient(store: Map<string, SecurityProto>, callLog: CallLog) {
  return {
    getByIds: (
      request: QuerySecurityRequestProto,
      callback: (err: Error | null, response: QuerySecurityResponseProto) => void,
    ) => {
      const uuidProtos = request.getUuidsList();
      const requestedUuids = uuidProtos.map((u) => UUID.fromU8Array(u.getRawUuid_asU8()).toString());
      callLog.count += 1;
      callLog.uuids.push(requestedUuids);
      const asOf = request.getAsOf();
      callLog.asOfSeconds.push(asOf?.getTimestamp()?.getSeconds() ?? null);

      const response = new QuerySecurityResponseProto();
      const found: SecurityProto[] = [];
      for (const u of requestedUuids) {
        const proto = store.get(u);
        if (proto) found.push(proto);
      }
      response.setSecurityResponseList(found);
      // Schedule async like a real gRPC client would.
      setImmediate(() => callback(null, response));
    },
  } as any;
}

function mockPortfolioClient(store: Map<string, PortfolioProto>, callLog: CallLog) {
  return {
    getByIds: (
      request: QueryPortfolioRequestProto,
      callback: (err: Error | null, response: QueryPortfolioResponseProto) => void,
    ) => {
      const uuidProtos = request.getUuidsList();
      const requestedUuids = uuidProtos.map((u) => UUID.fromU8Array(u.getRawUuid_asU8()).toString());
      callLog.count += 1;
      callLog.uuids.push(requestedUuids);
      const asOf = request.getAsOf();
      callLog.asOfSeconds.push(asOf?.getTimestamp()?.getSeconds() ?? null);

      const response = new QueryPortfolioResponseProto();
      const found: PortfolioProto[] = [];
      for (const u of requestedUuids) {
        const proto = store.get(u);
        if (proto) found.push(proto);
      }
      response.setPortfolioResponseList(found);
      setImmediate(() => callback(null, response));
    },
  } as any;
}

function makeAsOf(epochSeconds: number): LocalTimestampProto {
  const ts = new Timestamp();
  ts.setSeconds(epochSeconds);
  ts.setNanos(0);
  const lt = new LocalTimestampProto();
  lt.setTimestamp(ts);
  lt.setTimeZone('UTC');
  return lt;
}

function fullSecurity(uuid: UUID, issuerName: string): SecurityProto {
  const proto = new SecurityProto();
  proto.setUuid(uuid.toUUIDProto());
  proto.setIsLink(false);
  proto.setIssuerName(issuerName);
  const ident = new IdentifierProto();
  ident.setIdentifierValue(`TICKER-${issuerName}`);
  proto.setIdentifiersList([ident]);
  return proto;
}

function linkPrice(securityUuid: UUID, priceValue: string, asOf?: LocalTimestampProto): Price {
  const linkSec = new SecurityProto();
  linkSec.setUuid(securityUuid.toUUIDProto());
  linkSec.setIsLink(true);
  if (asOf) linkSec.setAsOf(asOf);

  const priceProto = new PriceProto();
  priceProto.setUuid(UUID.random().toUUIDProto());
  priceProto.setSecurity(linkSec);
  const dv = encodeDecimal(parseDecimalString(priceValue));
  priceProto.setPrice(dv);
  return new Price(priceProto);
}

describe('LinkResolver', () => {
  // Process-wide LinkCache singletons survive across tests, so clear them
  // between cases to keep tests independent (post-W4 the resolver no longer
  // owns its own cache).
  beforeEach(() => {
    LinkCacheModuleTop.SECURITY.clear();
    LinkCacheModuleTop.PORTFOLIO.clear();
  });

  test('bulk resolveSecurities dedupes UUIDs (5 prices, 3 unique → 1 RPC, 3 UUIDs)', async () => {
    const uuidA = UUID.random();
    const uuidB = UUID.random();
    const uuidC = UUID.random();

    const store = new Map<string, SecurityProto>([
      [uuidA.toString(), fullSecurity(uuidA, 'AAPL')],
      [uuidB.toString(), fullSecurity(uuidB, 'MSFT')],
      [uuidC.toString(), fullSecurity(uuidC, 'GOOG')],
    ]);
    const callLog = newCallLog();

    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const prices = [
      linkPrice(uuidA, '100'),
      linkPrice(uuidA, '101'),
      linkPrice(uuidB, '200'),
      linkPrice(uuidA, '102'),
      linkPrice(uuidC, '300'),
    ];

    await resolver.resolveSecurities(prices);

    expect(callLog.count).toBe(1);
    expect(callLog.uuids[0].length).toBe(3);
    expect(new Set(callLog.uuids[0])).toEqual(new Set([uuidA.toString(), uuidB.toString(), uuidC.toString()]));

    // Each price's embedded security is now hydrated.
    for (const p of prices) {
      expect(p.proto.getSecurity()!.getIsLink()).toBe(false);
      expect(p.proto.getSecurity()!.getIssuerName().length).toBeGreaterThan(0);
    }
  });

  test('cache hit: second getSecurity call for the same UUID does not re-RPC', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();

    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const sec1 = await resolver.getSecurity(uuid);
    const sec2 = await resolver.getSecurity(uuid);

    expect(callLog.count).toBe(1);
    expect(sec1.getIssuerName()).toBe('AAPL');
    expect(sec2.getIssuerName()).toBe('AAPL');
  });

  test('concurrent same-UUID requests collapse to one RPC', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();

    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    // Fire N parallel calls for the same UUID before any resolves.
    const results = await Promise.all([
      resolver.getSecurity(uuid),
      resolver.getSecurity(uuid),
      resolver.getSecurity(uuid),
      resolver.getSecurity(uuid),
    ]);

    expect(callLog.count).toBe(1);
    for (const r of results) expect(r.getIssuerName()).toBe('AAPL');
  });

  test('LinkCache evict between calls forces refetch', async () => {
    // Post-W4 the resolver no longer owns its cache. Evict the entry from
    // LinkCache.SECURITY between calls to force a refetch — the equivalent
    // of the old `cacheSize=0` semantic.
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();

    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    await resolver.getSecurity(uuid);
    LinkCacheModuleTop.SECURITY.evict(uuid.toString());
    await resolver.getSecurity(uuid);

    expect(callLog.count).toBe(2);
  });

  test('non-link items pass through unchanged (resolveSecurities is a no-op for them)', async () => {
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(new Map(), callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    // Build a Price whose embedded Security is NOT a link (full entity).
    const fullSec = fullSecurity(UUID.random(), 'AAPL');
    const priceProto = new PriceProto();
    priceProto.setUuid(UUID.random().toUUIDProto());
    priceProto.setSecurity(fullSec);
    const dv = encodeDecimal(parseDecimalString('100'));
    priceProto.setPrice(dv);
    const price = new Price(priceProto);

    await resolver.resolveSecurities([price]);

    expect(callLog.count).toBe(0);
    expect(price.proto.getSecurity()!.getIssuerName()).toBe('AAPL');
  });

  test('resolveSecurities skips items missing security', async () => {
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(new Map(), callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const priceProto = new PriceProto();
    priceProto.setUuid(UUID.random().toUUIDProto());
    // No security set on this price.
    const dv = encodeDecimal(parseDecimalString('100'));
    priceProto.setPrice(dv);
    const price = new Price(priceProto);

    await resolver.resolveSecurities([price]);

    expect(callLog.count).toBe(0);
  });

  test('cache cross-call: a second resolveSecurities call reuses the cache from the first', async () => {
    const uuidA = UUID.random();
    const uuidB = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuidA.toString(), fullSecurity(uuidA, 'AAPL')],
      [uuidB.toString(), fullSecurity(uuidB, 'MSFT')],
    ]);
    const callLog = newCallLog();

    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    // First call: 2 unique UUIDs → 1 RPC fetching both.
    await resolver.resolveSecurities([linkPrice(uuidA, '1'), linkPrice(uuidB, '2')]);
    expect(callLog.count).toBe(1);
    expect(callLog.uuids[0].length).toBe(2);

    // Second call: both UUIDs already cached → 0 additional RPCs.
    await resolver.resolveSecurities([linkPrice(uuidA, '3'), linkPrice(uuidB, '4')]);
    expect(callLog.count).toBe(1);
  });

  // ---------- as_of-aware behavior (per is_link_pattern.md addendum) ----------

  test('link without as_of → request omits as_of (server returns latest)', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    await resolver.resolveSecurities([linkPrice(uuid, '1')]);
    expect(callLog.count).toBe(1);
    expect(callLog.asOfSeconds[0]).toBeNull();
  });

  test('link with as_of → request carries that as_of', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const t1 = makeAsOf(1_700_000_000);
    await resolver.resolveSecurities([linkPrice(uuid, '1', t1)]);
    expect(callLog.count).toBe(1);
    expect(callLog.asOfSeconds[0]).toBe(1_700_000_000);
  });

  test('two as_of buckets for the same UUID → 2 separate RPCs (one per bucket)', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const t1 = makeAsOf(1_700_000_000);
    const t2 = makeAsOf(1_800_000_000);

    await resolver.resolveSecurities([
      linkPrice(uuid, '1', t1),
      linkPrice(uuid, '2', t2),
    ]);

    expect(callLog.count).toBe(2);
    expect(new Set(callLog.asOfSeconds)).toEqual(new Set([1_700_000_000, 1_800_000_000]));
  });

  test('same as_of for the same UUID → still 1 RPC (proper bucket dedupe)', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const t1a = makeAsOf(1_700_000_000);
    const t1b = makeAsOf(1_700_000_000); // same moment, different proto instance

    await resolver.resolveSecurities([
      linkPrice(uuid, '1', t1a),
      linkPrice(uuid, '2', t1b),
    ]);

    expect(callLog.count).toBe(1);
    expect(callLog.uuids[0]).toEqual([uuid.toString()]);
  });

  test('cache key includes as_of: latest cached does NOT serve a t1 lookup, and vice versa', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurity(uuid, 'AAPL')],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, callLog),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const t1 = makeAsOf(1_700_000_000);

    // First: latest. RPC fired.
    await resolver.getSecurity(uuid);
    expect(callLog.count).toBe(1);
    expect(callLog.asOfSeconds[0]).toBeNull();

    // Second: as_of=t1. Should NOT be served by the "latest" cache → another RPC.
    await resolver.getSecurity(uuid, t1);
    expect(callLog.count).toBe(2);
    expect(callLog.asOfSeconds[1]).toBe(1_700_000_000);

    // Third: same (uuid, t1) → cache hit, no new RPC.
    await resolver.getSecurity(uuid, makeAsOf(1_700_000_000));
    expect(callLog.count).toBe(2);
  });
});

import * as LinkCacheModule from './link-cache';
import { ZonedDateTime } from '../models/utils/datetime';
import { encodeDecimal, parseDecimalString } from '../models/utils/decimal';

describe('LinkResolver write-through to LinkCache', () => {
  beforeEach(() => {
    LinkCacheModule.SECURITY.clear();
    LinkCacheModule.PORTFOLIO.clear();
  });

  function fullSecurityWithAsOf(uuid: UUID, issuer: string, asOf: LocalTimestampProto): SecurityProto {
    const proto = fullSecurity(uuid, issuer);
    proto.setAsOf(asOf);
    return proto;
  }

  test('getSecurity populates LinkCache.SECURITY', async () => {
    const uuid = UUID.random();
    const asOf = makeAsOf(1_700_000_010);
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurityWithAsOf(uuid, 'ACME', asOf)],
    ]);
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, newCallLog()),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const out = await resolver.getSecurity(uuid, asOf);
    expect(out.getIssuerName()).toBe('ACME');

    const cached = LinkCacheModule.SECURITY.get(uuid.toString(), new ZonedDateTime(asOf));
    expect(cached).toBeDefined();
    expect(cached!.getIssuerName()).toBe('ACME');
  });

  test('resolveSecurities populates LinkCache.SECURITY', async () => {
    const uuid = UUID.random();
    const asOf = makeAsOf(1_700_000_011);
    const store = new Map<string, SecurityProto>([
      [uuid.toString(), fullSecurityWithAsOf(uuid, 'BULK', asOf)],
    ]);
    const resolver = new LinkResolver({
      securityClient: mockSecurityClient(store, newCallLog()),
      portfolioClient: mockPortfolioClient(new Map(), newCallLog()),
    });

    const linkSec = new SecurityProto();
    linkSec.setUuid(uuid.toUUIDProto());
    linkSec.setIsLink(true);
    linkSec.setAsOf(asOf);
    const priceProto = new PriceProto();
    priceProto.setUuid(UUID.random().toUUIDProto());
    priceProto.setSecurity(linkSec);
    const price = new Price(priceProto);

    await resolver.resolveSecurities([price]);

    const cached = LinkCacheModule.SECURITY.get(uuid.toString(), new ZonedDateTime(asOf));
    expect(cached).toBeDefined();
    expect(cached!.getIssuerName()).toBe('BULK');
  });
});

import { PortfolioProto as PortfolioProtoValue } from '../../fintekkers/models/portfolio/portfolio_pb';
import { TransactionProto } from '../../fintekkers/models/transaction/transaction_pb';

describe('LinkResolver: one id linked at two as_of dates (LM-680)', () => {
  const T1 = 1_700_000_000;
  const T2 = 1_800_000_000;

  beforeEach(() => {
    LinkCacheModule.SECURITY.clear();
    LinkCacheModule.PORTFOLIO.clear();
  });
  afterEach(() => {
    LinkCacheModule.SECURITY.clear();
    LinkCacheModule.PORTFOLIO.clear();
  });

  // Answers per (uuid, as_of seconds); a missing key is left out of the
  // reply. `slowAsOf` replies after the other buckets, to flip reply order.
  function vintageKey(uuid: string, secs: number | null): string {
    return `${uuid}|${secs}`;
  }

  function vintageClient<P>(
    store: Map<string, P>,
    callLog: CallLog,
    makeResponse: (found: P[]) => unknown,
    slowAsOf?: number,
  ) {
    return {
      getByIds: (request: any, callback: (err: Error | null, response: any) => void) => {
        const requested: string[] = request.getUuidsList().map((u: any) => UUID.fromU8Array(u.getRawUuid_asU8()).toString());
        const secs: number | null = request.getAsOf()?.getTimestamp()?.getSeconds() ?? null;
        callLog.count += 1;
        callLog.uuids.push(requested);
        callLog.asOfSeconds.push(secs);
        const found: P[] = [];
        for (const u of requested) {
          const proto = store.get(vintageKey(u, secs));
          if (proto) found.push(proto);
        }
        const response = makeResponse(found);
        if (secs === slowAsOf) {
          setTimeout(() => callback(null, response), 5);
        } else {
          setImmediate(() => callback(null, response));
        }
      },
    } as any;
  }

  function securityResponse(found: SecurityProto[]) {
    const r = new QuerySecurityResponseProto();
    r.setSecurityResponseList(found);
    return r;
  }

  function portfolioResponse(found: PortfolioProto[]) {
    const r = new QueryPortfolioResponseProto();
    r.setPortfolioResponseList(found);
    return r;
  }

  function secAt(uuid: UUID, issuer: string, secs: number): SecurityProto {
    const p = fullSecurity(uuid, issuer);
    p.setAsOf(makeAsOf(secs));
    return p;
  }

  function portAt(uuid: UUID, name: string, secs: number): PortfolioProto {
    const p = new PortfolioProtoValue();
    p.setUuid(uuid.toUUIDProto());
    p.setIsLink(false);
    p.setPortfolioName(name);
    p.setAsOf(makeAsOf(secs));
    return p;
  }

  function secLinkTxn(uuid: UUID, secs: number | null): { proto: TransactionProto } {
    const link = new SecurityProto();
    link.setUuid(uuid.toUUIDProto());
    link.setIsLink(true);
    if (secs !== null) link.setAsOf(makeAsOf(secs));
    const txn = new TransactionProto();
    txn.setUuid(UUID.random().toUUIDProto());
    txn.setSecurity(link);
    return { proto: txn };
  }

  function portLinkTxn(uuid: UUID, secs: number | null): { proto: TransactionProto } {
    const link = new PortfolioProtoValue();
    link.setUuid(uuid.toUUIDProto());
    link.setIsLink(true);
    if (secs !== null) link.setAsOf(makeAsOf(secs));
    const txn = new TransactionProto();
    txn.setUuid(UUID.random().toUUIDProto());
    txn.setPortfolio(link);
    return { proto: txn };
  }

  function failClient() {
    return { getByIds: () => { throw new Error('client should not be called in this test'); } } as any;
  }

  const orders: [string, number[], number | undefined][] = [
    ['T1 first, T1 reply first', [T1, T2], T2],
    ['T1 first, T2 reply first', [T1, T2], T1],
    ['T2 first, T2 reply first', [T2, T1], T1],
    ['T2 first, T1 reply first', [T2, T1], T2],
  ];

  test.each(orders)('security at two dates resolves both (%s)', async (_label, order, slowAsOf) => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [vintageKey(uuid.toString(), T1), secAt(uuid, 'OLD', T1)],
      [vintageKey(uuid.toString(), T2), secAt(uuid, 'NEW', T2)],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: vintageClient(store, callLog, securityResponse, slowAsOf),
      portfolioClient: failClient(),
    });

    const items = order.map((secs) => secLinkTxn(uuid, secs));
    await resolver.resolveSecurities(items);

    const expected: Record<number, string> = { [T1]: 'OLD', [T2]: 'NEW' };
    items.forEach((item, i) => {
      const sec = item.proto.getSecurity()!;
      expect(sec.getIsLink()).toBe(false);
      expect(sec.getIssuerName()).toBe(expected[order[i]]);
      expect(sec.getAsOf()!.getTimestamp()!.getSeconds()).toBe(order[i]);
    });
    expect(callLog.count).toBe(2);
  });

  test.each(orders)('portfolio at two dates resolves both (%s)', async (_label, order, slowAsOf) => {
    const uuid = UUID.random();
    const store = new Map<string, PortfolioProto>([
      [vintageKey(uuid.toString(), T1), portAt(uuid, 'OLD', T1)],
      [vintageKey(uuid.toString(), T2), portAt(uuid, 'NEW', T2)],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: failClient(),
      portfolioClient: vintageClient(store, callLog, portfolioResponse, slowAsOf),
    });

    const items = order.map((secs) => portLinkTxn(uuid, secs));
    await resolver.resolvePortfolios(items);

    const expected: Record<number, string> = { [T1]: 'OLD', [T2]: 'NEW' };
    items.forEach((item, i) => {
      const port = item.proto.getPortfolio()!;
      expect(port.getIsLink()).toBe(false);
      expect(port.getPortfolioName()).toBe(expected[order[i]]);
      expect(port.getAsOf()!.getTimestamp()!.getSeconds()).toBe(order[i]);
    });
    expect(callLog.count).toBe(2);
  });

  test('a security the server leaves out comes back as the original link', async () => {
    const a = UUID.random();
    const b = UUID.random();
    const store = new Map<string, SecurityProto>([
      [vintageKey(a.toString(), T1), secAt(a, 'A1', T1)],
      [vintageKey(a.toString(), T2), secAt(a, 'A2', T2)],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: vintageClient(store, callLog, securityResponse),
      portfolioClient: failClient(),
    });

    const items = [secLinkTxn(a, T1), secLinkTxn(b, T1), secLinkTxn(a, T2)];
    const originals = items.map((i) => i.proto.cloneMessage().toObject());

    const out = await resolver.resolveSecurities(items);

    expect(out).toHaveLength(3);
    expect(out).toBe(items);
    expect(out[1].proto.toObject()).toEqual(originals[1]);
    expect(out[1].proto.getSecurity()!.getIsLink()).toBe(true);
    expect(out[0].proto.getSecurity()!.getIssuerName()).toBe('A1');
    expect(out[2].proto.getSecurity()!.getIssuerName()).toBe('A2');
    expect(out.map((i) => i.proto.getUuid()!.toObject())).toEqual(originals.map((o) => o.uuid));
    expect(callLog.count).toBe(2);
  });

  test('a portfolio the server leaves out comes back as the original link', async () => {
    const a = UUID.random();
    const b = UUID.random();
    const store = new Map<string, PortfolioProto>([
      [vintageKey(a.toString(), T1), portAt(a, 'A1', T1)],
      [vintageKey(a.toString(), T2), portAt(a, 'A2', T2)],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: failClient(),
      portfolioClient: vintageClient(store, callLog, portfolioResponse),
    });

    const items = [portLinkTxn(a, T1), portLinkTxn(b, T1), portLinkTxn(a, T2)];
    const originalB = items[1].proto.cloneMessage().toObject();

    const out = await resolver.resolvePortfolios(items);

    expect(out).toHaveLength(3);
    expect(out[1].proto.toObject()).toEqual(originalB);
    expect(out[0].proto.getPortfolio()!.getPortfolioName()).toBe('A1');
    expect(out[2].proto.getPortfolio()!.getPortfolioName()).toBe('A2');
    expect(callLog.count).toBe(2);
  });

  test('warm cache at another date never serves that date', async () => {
    const uuid = UUID.random();
    const store = new Map<string, SecurityProto>([
      [vintageKey(uuid.toString(), T1), secAt(uuid, 'OLD', T1)],
      [vintageKey(uuid.toString(), T2), secAt(uuid, 'NEW', T2)],
    ]);
    LinkCacheModule.SECURITY.put(uuid.toString(), store.get(vintageKey(uuid.toString(), T2))!, new ZonedDateTime(makeAsOf(T2)));
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: vintageClient(store, callLog, securityResponse),
      portfolioClient: failClient(),
    });

    const items = [secLinkTxn(uuid, T1), secLinkTxn(uuid, T2)];
    await resolver.resolveSecurities(items);

    expect(items[0].proto.getSecurity()!.getIssuerName()).toBe('OLD');
    expect(items[1].proto.getSecurity()!.getIssuerName()).toBe('NEW');
    expect(callLog.count).toBe(1);
    expect(callLog.asOfSeconds).toEqual([T1]);
  });

  test('a dateless link is not served from a dated cache entry', async () => {
    const uuid = UUID.random();
    LinkCacheModule.SECURITY.put(uuid.toString(), secAt(uuid, 'DATED', T2), new ZonedDateTime(makeAsOf(T2)));
    const store = new Map<string, SecurityProto>([
      [vintageKey(uuid.toString(), null), fullSecurity(uuid, 'LATEST')],
    ]);
    const callLog = newCallLog();
    const resolver = new LinkResolver({
      securityClient: vintageClient(store, callLog, securityResponse),
      portfolioClient: failClient(),
    });

    const items = [secLinkTxn(uuid, null)];
    await resolver.resolveSecurities(items);

    expect(items[0].proto.getSecurity()!.getIssuerName()).toBe('LATEST');
    expect(callLog.asOfSeconds).toEqual([null]);
  });
});
