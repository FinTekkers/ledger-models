import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { DateTime, IANAZone } from 'luxon';
import { ModelValidationError, violation } from '../errors';

/**
 * Helpers for the meaning of LocalTimestampProto (LM-707,
 * docs/adr/local_timestamp_meaning.md): `timestamp` is the true moment in UTC
 * and `time_zone` is the IANA zone to show it in and take its date from. "Z"
 * is read as "UTC"; any other fixed offset is rejected.
 *
 * Nothing in ledger-models calls these by default. Errors are
 * ModelValidationError naming `local_timestamp.timestamp` or
 * `local_timestamp.time_zone`. Precision is milliseconds: finer nanos are
 * truncated.
 */

const TIMESTAMP_FIELD = 'local_timestamp.timestamp';
const TIME_ZONE_FIELD = 'local_timestamp.time_zone';
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The true moment `proto.timestamp` stands for, as a DateTime in UTC. */
export function toInstant(proto: LocalTimestampProto): DateTime {
  zoneOf(proto);
  return DateTime.fromMillis(millisOf(proto), { zone: 'utc' });
}

/** A stamp for `moment`, labelled `timeZone` as given. */
export function fromInstant(moment: DateTime | Date, timeZone: string): LocalTimestampProto {
  zone(timeZone);
  const millis = moment instanceof Date ? moment.getTime() : moment.isValid ? moment.toMillis() : NaN;
  if (!Number.isFinite(millis)) {
    throw error(TIMESTAMP_FIELD, `${TIMESTAMP_FIELD} needs a valid moment, got ${String(moment)}`);
  }
  const seconds = Math.floor(millis / 1000);
  const timestamp = new Timestamp();
  timestamp.setSeconds(seconds);
  timestamp.setNanos((millis - seconds * 1000) * 1_000_000);
  const proto = new LocalTimestampProto();
  proto.setTimestamp(timestamp);
  proto.setTimeZone(timeZone);
  return proto;
}

/** The local date (YYYY-MM-DD) of the moment in `proto.time_zone`. */
export function dateIn(proto: LocalTimestampProto): string {
  const z = zoneOf(proto);
  return DateTime.fromMillis(millisOf(proto), { zone: z }).toISODate() as string;
}

/**
 * The last millisecond of `date` (YYYY-MM-DD) in `timeZone`, as a DateTime in
 * UTC: the start of the next local day minus 1 ms. If local midnight falls in
 * a gap, the day starts at the first valid instant after it.
 */
export function endOfDay(date: string, timeZone: string): DateTime {
  const z = zone(timeZone);
  const day = DATE_PATTERN.test(date) ? DateTime.fromISO(date, { zone: z }) : DateTime.invalid('not YYYY-MM-DD');
  if (!day.isValid) {
    throw error('date', `date needs YYYY-MM-DD, got ${date}`);
  }
  return day.plus({ days: 1 }).startOf('day').minus({ milliseconds: 1 }).setZone('utc');
}

/**
 * Reads a legacy row, where the UTC wall clock of `timestamp` stood for the
 * same wall clock in `time_zone`: 2026-12-24T00:00:00Z labelled
 * America/New_York is 2026-12-24T05:00:00Z. In an overlap the earlier offset
 * is used; in a gap the wall clock moves forward by the gap, as Java's
 * ZonedDateTime.of does.
 *
 * @deprecated Since LM-713: kept only to read rows written before the
 * true-moment rule. Use toInstant for every other stamp.
 */
export function decodeLegacyUtcMidnight(proto: LocalTimestampProto): DateTime {
  const z = zoneOf(proto);
  const wallClock = millisOf(proto);
  const offsetBefore = z.offset(wallClock - DAY_MS);
  const offsets = new Set([offsetBefore, z.offset(wallClock), z.offset(wallClock + DAY_MS)]);
  const valid = [...offsets]
    .map(minutes => wallClock - minutes * 60_000)
    .filter(instant => wallClock - z.offset(instant) * 60_000 === instant);
  const instant = valid.length > 0 ? Math.min(...valid) : wallClock - offsetBefore * 60_000;
  return DateTime.fromMillis(instant, { zone: 'utc' });
}

function zone(timeZone: string): IANAZone {
  if (typeof timeZone !== 'string' || timeZone.trim().length === 0) {
    throw error(TIME_ZONE_FIELD, `${TIME_ZONE_FIELD} is required but was empty. `
      + 'Use an IANA zone name, e.g. "UTC" or "America/New_York".');
  }
  const name = timeZone === 'Z' ? 'UTC' : timeZone;
  if (/^[+-]/.test(name) || !IANAZone.isValidZone(name) || wrongCase(name)) {
    throw error(TIME_ZONE_FIELD, `${TIME_ZONE_FIELD} "${timeZone}" is not an IANA zone name `
      + '(fixed offsets other than Z are not accepted)');
  }
  return IANAZone.create(name);
}

/** True when Intl knows the name only in another case, e.g. "utc". */
function wrongCase(name: string): boolean {
  const resolved = new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;
  return resolved !== name && resolved.toLowerCase() === name.toLowerCase();
}

function zoneOf(proto: LocalTimestampProto): IANAZone {
  if (!proto) {
    throw error(TIMESTAMP_FIELD, `${TIMESTAMP_FIELD} is required but the stamp was unset`);
  }
  return zone(proto.getTimeZone());
}

function millisOf(proto: LocalTimestampProto): number {
  const timestamp = proto.getTimestamp();
  if (!timestamp) {
    throw error(TIMESTAMP_FIELD, `${TIMESTAMP_FIELD} is required but unset`);
  }
  return timestamp.getSeconds() * 1000 + Math.floor(timestamp.getNanos() / 1_000_000);
}

function error(field: string, message: string): ModelValidationError {
  return new ModelValidationError([violation(field, undefined, message)]);
}
