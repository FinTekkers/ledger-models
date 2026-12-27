import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { DateTime } from 'luxon';
/** The true moment `proto.timestamp` stands for, as a DateTime in UTC. */
export declare function toInstant(proto: LocalTimestampProto): DateTime;
/** A stamp for `moment`, labelled `timeZone` as given. */
export declare function fromInstant(moment: DateTime | Date, timeZone: string): LocalTimestampProto;
/** The local date (YYYY-MM-DD) of the moment in `proto.time_zone`. */
export declare function dateIn(proto: LocalTimestampProto): string;
/**
 * The last millisecond of `date` (YYYY-MM-DD) in `timeZone`, as a DateTime in
 * UTC: the start of the next local day minus 1 ms. If local midnight falls in
 * a gap, the day starts at the first valid instant after it.
 */
export declare function endOfDay(date: string, timeZone: string): DateTime;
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
export declare function decodeLegacyUtcMidnight(proto: LocalTimestampProto): DateTime;
