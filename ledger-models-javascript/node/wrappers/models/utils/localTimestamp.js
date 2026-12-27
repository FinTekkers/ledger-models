"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodeLegacyUtcMidnight = exports.endOfDay = exports.dateIn = exports.fromInstant = exports.toInstant = void 0;
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const luxon_1 = require("luxon");
const errors_1 = require("../errors");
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
function toInstant(proto) {
    zoneOf(proto);
    return luxon_1.DateTime.fromMillis(millisOf(proto), { zone: 'utc' });
}
exports.toInstant = toInstant;
/** A stamp for `moment`, labelled `timeZone` as given. */
function fromInstant(moment, timeZone) {
    zone(timeZone);
    const millis = moment instanceof Date ? moment.getTime() : moment.isValid ? moment.toMillis() : NaN;
    if (!Number.isFinite(millis)) {
        throw error(TIMESTAMP_FIELD, `${TIMESTAMP_FIELD} needs a valid moment, got ${String(moment)}`);
    }
    const seconds = Math.floor(millis / 1000);
    const timestamp = new timestamp_pb_1.Timestamp();
    timestamp.setSeconds(seconds);
    timestamp.setNanos((millis - seconds * 1000) * 1000000);
    const proto = new local_timestamp_pb_1.LocalTimestampProto();
    proto.setTimestamp(timestamp);
    proto.setTimeZone(timeZone);
    return proto;
}
exports.fromInstant = fromInstant;
/** The local date (YYYY-MM-DD) of the moment in `proto.time_zone`. */
function dateIn(proto) {
    const z = zoneOf(proto);
    return luxon_1.DateTime.fromMillis(millisOf(proto), { zone: z }).toISODate();
}
exports.dateIn = dateIn;
/**
 * The last millisecond of `date` (YYYY-MM-DD) in `timeZone`, as a DateTime in
 * UTC: the start of the next local day minus 1 ms. If local midnight falls in
 * a gap, the day starts at the first valid instant after it.
 */
function endOfDay(date, timeZone) {
    const z = zone(timeZone);
    const day = DATE_PATTERN.test(date) ? luxon_1.DateTime.fromISO(date, { zone: z }) : luxon_1.DateTime.invalid('not YYYY-MM-DD');
    if (!day.isValid) {
        throw error('date', `date needs YYYY-MM-DD, got ${date}`);
    }
    return day.plus({ days: 1 }).startOf('day').minus({ milliseconds: 1 }).setZone('utc');
}
exports.endOfDay = endOfDay;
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
function decodeLegacyUtcMidnight(proto) {
    const z = zoneOf(proto);
    const wallClock = millisOf(proto);
    const offsetBefore = z.offset(wallClock - DAY_MS);
    const offsets = new Set([offsetBefore, z.offset(wallClock), z.offset(wallClock + DAY_MS)]);
    const valid = [...offsets]
        .map(minutes => wallClock - minutes * 60000)
        .filter(instant => wallClock - z.offset(instant) * 60000 === instant);
    const instant = valid.length > 0 ? Math.min(...valid) : wallClock - offsetBefore * 60000;
    return luxon_1.DateTime.fromMillis(instant, { zone: 'utc' });
}
exports.decodeLegacyUtcMidnight = decodeLegacyUtcMidnight;
function zone(timeZone) {
    if (typeof timeZone !== 'string' || timeZone.trim().length === 0) {
        throw error(TIME_ZONE_FIELD, `${TIME_ZONE_FIELD} is required but was empty. `
            + 'Use an IANA zone name, e.g. "UTC" or "America/New_York".');
    }
    const name = timeZone === 'Z' ? 'UTC' : timeZone;
    if (/^[+-]/.test(name) || !luxon_1.IANAZone.isValidZone(name) || wrongCase(name)) {
        throw error(TIME_ZONE_FIELD, `${TIME_ZONE_FIELD} "${timeZone}" is not an IANA zone name `
            + '(fixed offsets other than Z are not accepted)');
    }
    return luxon_1.IANAZone.create(name);
}
/** True when Intl knows the name only in another case, e.g. "utc". */
function wrongCase(name) {
    const resolved = new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;
    return resolved !== name && resolved.toLowerCase() === name.toLowerCase();
}
function zoneOf(proto) {
    if (!proto) {
        throw error(TIMESTAMP_FIELD, `${TIMESTAMP_FIELD} is required but the stamp was unset`);
    }
    return zone(proto.getTimeZone());
}
function millisOf(proto) {
    const timestamp = proto.getTimestamp();
    if (!timestamp) {
        throw error(TIMESTAMP_FIELD, `${TIMESTAMP_FIELD} is required but unset`);
    }
    return timestamp.getSeconds() * 1000 + Math.floor(timestamp.getNanos() / 1000000);
}
function error(field, message) {
    return new errors_1.ModelValidationError([(0, errors_1.violation)(field, undefined, message)]);
}
//# sourceMappingURL=localTimestamp.js.map