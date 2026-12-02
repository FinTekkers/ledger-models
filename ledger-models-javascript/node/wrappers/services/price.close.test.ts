/**
 * LM-532: PriceService.getPrice and getClosePrice through the real gRPC
 * client against an in-memory Price server on 127.0.0.1
 * (price_fake_server.ts), driven by test-fixtures/price/lm-532-cases.json,
 * which the Java, Python and Rust suites share.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import * as fs from 'fs';
import * as path from 'path';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { PriceProto } from '../../fintekkers/models/price/price_pb';
import { PriceKindProto } from '../../fintekkers/models/price/price_kind_pb';
import { PriceSourceProto } from '../../fintekkers/models/price/price_source_pb';
import { PriceTypeProto } from '../../fintekkers/models/price/price_type_pb';
import { SecurityProto } from '../../fintekkers/models/security/security_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import { FieldProto } from '../../fintekkers/models/position/field_pb';
import { PriceFrequencyProto, PriceHorizonProto } from '../../fintekkers/requests/price/query_price_request_pb';
import type { QueryPriceRequestProto } from '../../fintekkers/requests/price/query_price_request_pb';
import { PositionFilter } from '../models/position/positionfilter';
import { encodeDecimal, parseDecimalString } from '../models/utils/decimal';
import { UUID } from '../models/utils/uuid';
import { Service, resolve } from '../util/serviceaddress';
import { PriceService } from './price-service/PriceService';
import { FakePriceServer } from './price_fake_server';

type SourceName = keyof typeof PriceSourceProto;
type KindName = keyof typeof PriceKindProto;

interface Row { uuid: string; as_of: string; source?: SourceName; kind?: KindName; price: string }
interface Filler { count: number; uuid_prefix: string; as_of: string; source?: SourceName; kind?: KindName; price: string }
interface ExpectedRequest {
  price_sources: SourceName[];
  price_kinds: KindName[];
  date_range?: { start: string; start_nanos: number; end: string; end_nanos: number };
  horizon?: keyof typeof PriceHorizonProto;
  as_of?: string;
}
interface Call {
  call: string;
  date?: string;
  as_of?: string;
  sources?: SourceName[];
  expect: { uuid: string | null; warning?: string | null; pages?: number; request: ExpectedRequest };
}
interface Case { id: string; note: string; page_size?: number; filler?: Filler; rows: Row[]; calls: Call[] }

const FIXTURE = path.resolve(__dirname, '../../../../test-fixtures/price/lm-532-cases.json');
const CASES = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const SECURITY_UUID: string = CASES.security_uuid;
const ALL: Case[] = CASES.cases;

/** Every case id this suite handles; a new id in the fixture must be added here. */
const KNOWN_IDS = [
  'close_exists',
  'close_latest_of_two',
  'no_price_that_day_earlier_day_exists',
  'no_close_fallback',
  'trade_report_close_never_returned',
  'legacy_unset_fallback',
  'getprice_default_vs_trade_report',
  'two_pages',
  'market_filter_matches_unset',
  'unknown_filter_matches_market',
];

function seconds(iso: string): number {
  return Date.parse(iso) / 1000;
}

function utc(iso: string): LocalTimestampProto {
  return new LocalTimestampProto().setTimestamp(new Timestamp().setSeconds(seconds(iso)).setNanos(0)).setTimeZone('UTC');
}

function priceRow(uuid: string, r: Omit<Row, 'uuid'>): PriceProto {
  const p = new PriceProto()
    .setUuid(new UUID(UUID.fromString(uuid)).toUUIDProto())
    .setSecurity(new SecurityProto().setUuid(new UUID(UUID.fromString(SECURITY_UUID)).toUUIDProto()).setIsLink(true))
    .setAsOf(utc(r.as_of))
    .setPriceType(PriceTypeProto.PERCENTAGE)
    .setPrice(encodeDecimal(parseDecimalString(r.price)));
  if (r.source !== undefined) p.setPriceSource(PriceSourceProto[r.source]);
  if (r.kind !== undefined) p.setPriceKind(PriceKindProto[r.kind]);
  return p;
}

function rowsOf(c: Case): PriceProto[] {
  const rows: PriceProto[] = [];
  if (c.filler) {
    for (let i = 0; i < c.filler.count; i++) {
      rows.push(priceRow(c.filler.uuid_prefix + String(i).padStart(12, '0'), c.filler));
    }
  }
  for (const r of c.rows) rows.push(priceRow(r.uuid, r));
  return rows;
}

function clientFor(fake: FakePriceServer): PriceService {
  return new PriceService(undefined, resolve(Service.PRICE, { PRICE_SERVICE_HOST: '127.0.0.1', PRICE_SERVICE_PORT: String(fake.port) }));
}

function uuidOf(p: PriceProto | undefined): string | null {
  return p ? UUID.fromU8Array(p.getUuid()!.getRawUuid_asU8()).toString() : null;
}

function expectRequest(request: QueryPriceRequestProto, expected: ExpectedRequest): void {
  expect(request.getPriceSourcesList()).toEqual(expected.price_sources.map(s => PriceSourceProto[s]));
  expect(request.getPriceKindsList()).toEqual(expected.price_kinds.map(k => PriceKindProto[k]));
  expect(request.getFrequency()).toBe(PriceFrequencyProto.PRICE_FREQUENCY_UNSPECIFIED);
  expect(request.getLimit()).toBe(1000);
  expect(request.getPageToken()).toBe('');
  expect(request.getSearchPriceInput()!.getFiltersList().map(f => f.getField())).toEqual([FieldProto.SECURITY_ID]);
  if (expected.date_range) {
    const range = request.getDateRange()!;
    const start = range.getStart()!;
    const end = range.getEnd()!;
    expect([start.getTimestamp()!.getSeconds(), start.getTimestamp()!.getNanos(), start.getTimeZone()])
      .toEqual([seconds(expected.date_range.start), expected.date_range.start_nanos, 'UTC']);
    expect([end.getTimestamp()!.getSeconds(), end.getTimestamp()!.getNanos(), end.getTimeZone()])
      .toEqual([seconds(expected.date_range.end), expected.date_range.end_nanos, 'UTC']);
  }
  if (expected.horizon) {
    expect(request.hasHorizon()).toBe(true);
    expect(request.getHorizon()).toBe(PriceHorizonProto[expected.horizon]);
  }
  if (expected.as_of) {
    expect(request.getAsOf()!.getTimestamp()!.getSeconds()).toBe(seconds(expected.as_of));
  }
}

test('the fixture holds exactly the case ids this suite knows', () => {
  expect(new Set(ALL.map(c => c.id))).toEqual(new Set(KNOWN_IDS));
  expect(ALL).toHaveLength(KNOWN_IDS.length);
});

describe('lm-532-cases.json through PriceService and the gRPC stub', () => {
  let fake: FakePriceServer | undefined;
  let service: PriceService | undefined;

  afterEach(async () => {
    service?.close();
    await fake?.stop();
    fake = undefined;
    service = undefined;
  });

  test.each(ALL.map(c => [c.id, c] as [string, Case]))('%s', async (_id, c) => {
    fake = await FakePriceServer.start(rowsOf(c), c.page_size);
    service = clientFor(fake);

    for (const call of c.calls) {
      const before = fake.requests.length;
      let uuid: string | null;
      if (call.call === 'close') {
        const result = await service.getClosePrice(SECURITY_UUID, call.date!);
        uuid = uuidOf(result.price?.proto);
        expect(result.warning ?? null).toBe(call.expect.warning ?? null);
      } else if (call.call === 'price') {
        const sources = (call.sources ?? []).map(s => PriceSourceProto[s]);
        const price = await service.getPrice(SECURITY_UUID, utc(call.as_of!), sources);
        uuid = uuidOf(price?.proto);
      } else {
        throw new Error(`unknown call '${call.call}' in case ${c.id}`);
      }
      expect(uuid).toBe(call.expect.uuid);
      expect(fake.requests.length).toBeGreaterThan(before);
      expectRequest(fake.requests[before], call.expect.request);
      if (call.expect.pages !== undefined) {
        expect(fake.requests.length - before).toBe(call.expect.pages);
        // Later pages re-send the same request with the stub's page_token.
        const first = fake.requests[before];
        for (const page of fake.requests.slice(before + 1)) {
          expect(page.getPageToken()).not.toBe('');
          expect(page.cloneMessage().setPageToken('').serializeBinary()).toEqual(first.serializeBinary());
        }
      }
    }
  });
});

describe('PriceService over the gRPC stub (LM-532)', () => {
  test('search keeps a TRADE_REPORT only when it is named', async () => {
    const c = ALL.find(x => x.id === 'getprice_default_vs_trade_report')!;
    const fake = await FakePriceServer.start(rowsOf(c));
    const service = clientFor(fake);
    try {
      const filter = new PositionFilter().addEqualsFilter(FieldProto.SECURITY_ID, new UUID(UUID.fromString(SECURITY_UUID)));
      const asOf = utc('2026-12-01T17:00:00Z');

      const byDefault = await service.search(asOf, filter);
      expect(byDefault.map(p => uuidOf(p.proto))).toEqual([c.rows[0].uuid, c.rows[2].uuid]);
      expect(fake.requests[0].getPriceSourcesList()).toEqual([]);

      const named = await service.search(asOf, filter, [PriceSourceProto.TRADE_REPORT]);
      expect(named.map(p => uuidOf(p.proto))).toEqual([c.rows[1].uuid]);
      expect(fake.requests[1].getPriceSourcesList()).toEqual([PriceSourceProto.TRADE_REPORT]);
    } finally {
      service.close();
      await fake.stop();
    }
  });

  test('a gRPC error rejects getPrice and getClosePrice instead of returning no price', async () => {
    const fake = await FakePriceServer.start([]);
    const service = clientFor(fake);
    await fake.stop();
    try {
      await expect(service.getPrice(SECURITY_UUID, utc('2026-12-01T17:00:00Z'))).rejects.toMatchObject({ code: expect.any(Number) });
      await expect(service.getClosePrice(SECURITY_UUID, '2026-12-01')).rejects.toMatchObject({ code: expect.any(Number) });
    } finally {
      service.close();
    }
  });

  test('getClosePrice rejects a date that is not YYYY-MM-DD before any request', async () => {
    const fake = await FakePriceServer.start([]);
    const service = clientFor(fake);
    try {
      await expect(service.getClosePrice(SECURITY_UUID, '2026-02-30')).rejects.toThrow('YYYY-MM-DD');
      await expect(service.getClosePrice(SECURITY_UUID, '1 Dec 2026')).rejects.toThrow('YYYY-MM-DD');
      expect(fake.requests).toHaveLength(0);
    } finally {
      service.close();
      await fake.stop();
    }
  });
});
