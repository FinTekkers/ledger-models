/**
 * LM-707: the LocalTimestampProto helpers, driven by the shared cases in
 * test-fixtures/golden/lm-707.json (also read by Java LocalTimestampsGoldenTest,
 * Python test_local_timestamp.py and Rust tests/local_timestamp_test.rs). Every
 * case also runs in a child Node process with the host zone set to Asia/Tokyo,
 * so a helper that read the host zone would fail. A missing fixture fails at
 * load; it is never skipped.
 *
 * LM-713: the stamp cases in test-fixtures/golden/lm-713.json, both ways
 * through toInstant and fromInstant. decodeLegacyUtcMidnight is deprecated but
 * still exported.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { DateTime } from 'luxon';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { ModelValidationError } from '../errors';
import { dateIn, decodeLegacyUtcMidnight, endOfDay, fromInstant, toInstant } from './localTimestamp';

const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/golden/lm-707.json');
const CASES = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const LM713_FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/golden/lm-713.json');
const LM713 = JSON.parse(fs.readFileSync(LM713_FIXTURE, 'utf8'));

interface Case {
  id: string;
  time_zone: string;
  timestamp?: string | null;
  [key: string]: any;
}

function proto(c: Case): LocalTimestampProto {
  const p = new LocalTimestampProto();
  p.setTimeZone(c.time_zone);
  if (c.timestamp != null) {
    const millis = Date.parse(c.timestamp);
    const seconds = Math.floor(millis / 1000);
    const ts = new Timestamp();
    ts.setSeconds(seconds);
    ts.setNanos((millis - seconds * 1000) * 1_000_000);
    p.setTimestamp(ts);
  }
  return p;
}

function caught(run: () => unknown): ModelValidationError {
  try {
    run();
  } catch (e) {
    expect(e).toBeInstanceOf(ModelValidationError);
    return e as ModelValidationError;
  }
  throw new Error('expected a ModelValidationError');
}

/**
 * Runs every golden case through the committed JS build in a child Node
 * process started with TZ=Asia/Tokyo (jest sandboxes process.env, so TZ cannot
 * be changed in-process). tsc keeps the build equal to the .ts.
 */
function goldenUnderTokyoHost(): { offset: number; failures: string[] } {
  const helper = path.resolve(__dirname, 'localTimestamp.js');
  const pb = path.resolve(__dirname, '../../../fintekkers/models/util/local_timestamp_pb.js');
  const script = `
    const { Timestamp } = require('google-protobuf/google/protobuf/timestamp_pb');
    const { LocalTimestampProto } = require(${JSON.stringify(pb)});
    const h = require(${JSON.stringify(helper)});
    const cases = JSON.parse(require('fs').readFileSync(${JSON.stringify(FIXTURE)}, 'utf-8'));
    // Not named proto: google-protobuf's generated code reads a global proto.
    const stamp = (c) => {
      const p = new LocalTimestampProto(); p.setTimeZone(c.time_zone);
      const ms = Date.parse(c.timestamp), s = Math.floor(ms / 1000), ts = new Timestamp();
      ts.setSeconds(s); ts.setNanos((ms - s * 1000) * 1e6); p.setTimestamp(ts); return p;
    };
    const failures = [];
    const check = (id, got, want) => { if (got !== want) failures.push(id + ': ' + got + ' != ' + want); };
    for (const c of cases.moments) {
      const p = stamp(c);
      check(c.id, h.toInstant(p).toISO(), c.expected_instant);
      check(c.id, h.dateIn(p), c.expected_date);
      check(c.id, Buffer.from(h.fromInstant(h.toInstant(p), c.time_zone).serializeBinary()).toString('hex'),
        Buffer.from(p.serializeBinary()).toString('hex'));
    }
    for (const c of cases.legacy) check(c.id, h.decodeLegacyUtcMidnight(stamp(c)).toISO(), c.expected_instant);
    for (const c of cases.end_of_day) check(c.id, h.endOfDay(c.date, c.time_zone).toISO(), c.expected);
    process.stdout.write(JSON.stringify({ offset: new Date(0).getTimezoneOffset(), failures }));`;
  const child = spawnSync(process.execPath, ['-e', script], {
    cwd: path.resolve(__dirname, '../../../..'), env: { ...process.env, TZ: 'Asia/Tokyo' }, encoding: 'utf-8',
  });
  if (child.status !== 0) throw new Error(`child under TZ=Asia/Tokyo failed: ${child.stderr}`);
  return JSON.parse(child.stdout);
}

test('every golden case passes with the host zone set to Asia/Tokyo', () => {
  const { offset, failures } = goldenUnderTokyoHost();
  expect(offset).toBe(-540);
  expect(failures).toEqual([]);
});

test('the fixture has every case and required id', () => {
  expect(CASES.moments).toHaveLength(CASES.moment_case_count);
  expect(CASES.legacy).toHaveLength(CASES.legacy_case_count);
  expect(CASES.end_of_day).toHaveLength(CASES.end_of_day_case_count);
  expect(CASES.errors).toHaveLength(CASES.error_case_count);
  const ids = CASES.moments.map((c: Case) => c.id);
  for (const id of CASES.required_moment_ids) expect(ids).toContain(id);
});

describe.each(CASES.moments as Case[])('moment $id', (c) => {
  test('instant, date and round trip', () => {
    const p = proto(c);
    const moment = toInstant(p);
    expect(moment.toISO()).toBe(DateTime.fromISO(c.expected_instant, { zone: 'utc' }).toISO());
    expect(moment.toMillis()).toBe(Date.parse(c.expected_instant));
    expect(moment.zoneName).toBe('UTC');
    expect(dateIn(p)).toBe(c.expected_date);
    const back = fromInstant(moment, p.getTimeZone());
    expect(back.getTimestamp()!.getSeconds()).toBe(p.getTimestamp()!.getSeconds());
    expect(back.getTimestamp()!.getNanos()).toBe(p.getTimestamp()!.getNanos());
    expect(back.getTimeZone()).toBe(p.getTimeZone());
    expect(back.serializeBinary()).toEqual(p.serializeBinary());
    expect(fromInstant(new Date(Date.parse(c.expected_instant)), c.time_zone).serializeBinary())
      .toEqual(p.serializeBinary());
  });
});

describe.each(CASES.legacy as Case[])('legacy $id', (c) => {
  test('reads the UTC wall clock in the zone', () => {
    const got = decodeLegacyUtcMidnight(proto(c));
    expect(got.toMillis()).toBe(Date.parse(c.expected_instant));
    expect(got.zoneName).toBe('UTC');
  });
});

describe.each(CASES.end_of_day as Case[])('end of day $id', (c) => {
  test('is the next local midnight minus 1 ms', () => {
    const got = endOfDay(c.date, c.time_zone);
    expect(got.zoneName).toBe('UTC');
    expect(got.toISO()).toBe(c.expected);
    expect(got.toMillis()).toBe(Date.parse(c.expected));
  });
});

describe.each(CASES.errors as Case[])('error $id', (c) => {
  test('raises the typed error naming the field', () => {
    const p = proto(c);
    const calls: Record<string, () => unknown> = {
      toInstant: () => toInstant(p),
      fromInstant: () => fromInstant(new Date(Date.parse('2026-12-24T15:00:00Z')), c.time_zone),
      dateIn: () => dateIn(p),
      endOfDay: () => endOfDay('2026-12-24', c.time_zone),
      decodeLegacyUtcMidnight: () => decodeLegacyUtcMidnight(p),
    };
    expect(c.calls.length).toBeGreaterThan(0);
    for (const name of c.calls as string[]) {
      expect(calls[name]).toBeDefined();
      expect(caught(calls[name]).field).toBe(c.field);
    }
  });
});

test('the helper never reads the host zone', () => {
  const source = fs.readFileSync(path.resolve(__dirname, 'localTimestamp.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  for (const banned of ['DateTime.local', 'DateTime.now', 'Settings.defaultZone', 'getTimezoneOffset',
    'SystemZone', "'local'", '"local"', 'new Date()', 'Date.now', 'getHours', 'getDate()']) {
    expect(source).not.toContain(banned);
  }
});

test('the LM-713 fixture has every stamp case', () => {
  expect(LM713.stamps).toHaveLength(LM713.stamp_case_count);
});

describe.each(LM713.stamps as Case[])('LM-713 stamp $id', (c) => {
  test('reads as its local wall clock and writes back unchanged', () => {
    const p = new LocalTimestampProto();
    const ts = new Timestamp();
    ts.setSeconds(c.seconds);
    ts.setNanos(c.nanos);
    p.setTimestamp(ts);
    p.setTimeZone(c.time_zone);
    expect(p.serializeBinary()).toEqual(proto(c).serializeBinary());
    const zone = c.time_zone === 'Z' ? 'UTC' : c.time_zone;

    const local = toInstant(p).setZone(zone);
    expect(local.toFormat("yyyy-MM-dd'T'HH:mm:ss")).toBe(c.local);
    expect(local.toFormat('ZZ')).toBe(c.offset);
    expect(dateIn(p)).toBe(c.expected_date);

    const wall = DateTime.fromISO(c.local, { zone });
    expect(fromInstant(wall, c.time_zone).serializeBinary()).toEqual(p.serializeBinary());
  });
});
