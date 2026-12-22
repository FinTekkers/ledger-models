/**
 * LM-661: PriceService.search's optional limit, dateRange and horizon,
 * checked on the request the in-memory Price server (price_fake_server.ts)
 * receives. With no options, search sends the request recorded from the
 * wrapper before LM-661 in test-fixtures/wire/lm-661-search-no-options.hex,
 * which the Java, Python and Rust suites share.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import * as fs from 'fs';
import * as path from 'path';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { PriceProto } from '../../fintekkers/models/price/price_pb';
import { DateRangeProto } from '../../fintekkers/models/util/date_range_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import { ObjectTypeProto } from '../../fintekkers/models/util/object_type_pb';
import { FieldProto } from '../../fintekkers/models/position/field_pb';
import { PriceHorizonProto, QueryPriceRequestProto } from '../../fintekkers/requests/price/query_price_request_pb';
import { PositionFilter } from '../models/position/positionfilter';
import { UUID } from '../models/utils/uuid';
import { Service, resolve } from '../util/serviceaddress';
import { PriceSearchError, PriceService, type PriceSearchOptions } from './price-service/PriceService';
import { FakePriceServer } from './price_fake_server';

const FIXTURE = path.resolve(__dirname, '../../../../test-fixtures/wire/lm-661-search-no-options.hex');
const NO_OPTIONS = QueryPriceRequestProto.deserializeBinary(
  Uint8Array.from(Buffer.from(fs.readFileSync(FIXTURE, 'utf8').trim(), 'hex')),
);

const TimeRangeCase = QueryPriceRequestProto.TimeRangeCase;

function utc(iso: string): LocalTimestampProto {
  return new LocalTimestampProto().setTimestamp(new Timestamp().setSeconds(Date.parse(iso) / 1000).setNanos(0)).setTimeZone('UTC');
}

/** The fixture's inputs. */
const AS_OF = utc('2026-01-02T15:04:05Z');
const filter = (): PositionFilter =>
  new PositionFilter().addEqualsFilter(FieldProto.SECURITY_ID, new UUID(UUID.fromString('00000000-0000-0000-0000-000000000661')));

/** An open-start range: end set, start unset. */
function openStart(): DateRangeProto {
  return new DateRangeProto().setEnd(utc('2026-12-01T00:00:00Z'));
}

function rows(n: number): PriceProto[] {
  return Array.from({ length: n }, (_, i) => new PriceProto().setUuid(UUID.random().toUUIDProto()).setAsOf(utc(`2026-12-0${i + 1}T17:00:00Z`)));
}

describe('PriceService.search options (LM-661)', () => {
  let fake: FakePriceServer;
  let service: PriceService;

  async function start(seeded: PriceProto[] = [], pageSize?: number): Promise<void> {
    fake = await FakePriceServer.start(seeded, pageSize);
    service = new PriceService(undefined, resolve(Service.PRICE, { PRICE_SERVICE_HOST: '127.0.0.1', PRICE_SERVICE_PORT: String(fake.port) }));
  }

  afterEach(async () => {
    service?.close();
    await fake?.stop();
  });

  test.each([
    ['no options argument', undefined, false],
    ['undefined', undefined, true],
    ['{}', {}, true],
  ] as Array<[string, PriceSearchOptions | undefined, boolean]>)('%s sends the recorded request', async (_name, options, pass) => {
    await start();
    if (pass) await service.search(AS_OF, filter(), [], options);
    else await service.search(AS_OF, filter(), []);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0].toObject()).toEqual(NO_OPTIONS.toObject());
  });

  test('limit only sets limit and no time range', async () => {
    await start();
    await service.search(AS_OF, filter(), [], { limit: 10 });
    const request = fake.requests[0];
    expect(request.getLimit()).toBe(10);
    expect(request.getTimeRangeCase()).toBe(TimeRangeCase.TIME_RANGE_NOT_SET);
    expect(request.hasDateRange()).toBe(false);
    expect(request.hasHorizon()).toBe(false);
    // Everything else is the recorded request.
    expect(request.cloneMessage().setLimit(0).toObject()).toEqual(NO_OPTIONS.toObject());
  });

  test('an open-start dateRange only sets date_range with no start, and no limit', async () => {
    await start();
    const range = openStart();
    const before = range.toObject();
    await service.search(AS_OF, filter(), [], { dateRange: range });
    const request = fake.requests[0];
    expect(request.getTimeRangeCase()).toBe(TimeRangeCase.DATE_RANGE);
    expect(request.getLimit()).toBe(0);
    const sent = request.getDateRange()!;
    expect(sent.hasStart()).toBe(false);
    expect(sent.getEnd()!.toObject()).toEqual(range.getEnd()!.toObject());
    expect(sent.getObjectType()).toBe(ObjectTypeProto.OBJECT_TYPE_DATE_RANGE);
    // The caller's range is copied, not stamped in place.
    expect(range.toObject()).toEqual(before);
    const rest = request.cloneMessage();
    rest.clearDateRange();
    expect(rest.toObject()).toEqual(NO_OPTIONS.toObject());
  });

  test('horizon PRICE_HORIZON_MAX only sets horizon, no date_range and no limit', async () => {
    await start();
    await service.search(AS_OF, filter(), [], { horizon: PriceHorizonProto.PRICE_HORIZON_MAX });
    const request = fake.requests[0];
    expect(request.getTimeRangeCase()).toBe(TimeRangeCase.HORIZON);
    expect(request.getHorizon()).toBe(PriceHorizonProto.PRICE_HORIZON_MAX);
    expect(request.hasDateRange()).toBe(false);
    expect(request.getLimit()).toBe(0);
    const rest = request.cloneMessage();
    rest.clearHorizon();
    expect(rest.toObject()).toEqual(NO_OPTIONS.toObject());
  });

  test.each([
    ['with limit', { limit: 2 } as PriceSearchOptions],
    ['without limit', undefined],
  ])('%s: one request, next_page_token not followed, no row trimmed', async (_name, options) => {
    await start(rows(5), 3);
    const prices = await service.search(AS_OF, filter(), [], options);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0].getPageToken()).toBe('');
    // The stub ignores limit and sends 3 rows: all 3 come back.
    expect(prices).toHaveLength(3);
  });

  test.each([
    ['dateRange and horizon', { dateRange: openStart(), horizon: PriceHorizonProto.PRICE_HORIZON_MAX }],
    ['limit 0', { limit: 0 }],
    ['limit -1', { limit: -1 }],
    ['limit 1.5', { limit: 1.5 }],
  ] as Array<[string, PriceSearchOptions]>)('%s rejects with INVALID_ARGUMENT and sends nothing', async (_name, options) => {
    await start();
    const failure = service.search(AS_OF, filter(), [], options);
    await expect(failure).rejects.toBeInstanceOf(PriceSearchError);
    await expect(failure).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(fake.requests).toHaveLength(0);
  });
});
