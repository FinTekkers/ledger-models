# ADR: What a `LocalTimestampProto` means

## Status

Accepted (LM-707, filed by Plan LM-706). Amended by **LM-713** (filed by Plan
LM-708): the true moment is the only rule. Java's `ProtoSerializationUtil`
always reads and writes it, and the legacy decoder is deprecated in all four
languages. No proto field is added, renamed or renumbered, and the wire format
does not change.

## Context

`LocalTimestampProto` has two fields, `timestamp` (a
`google.protobuf.Timestamp`) and `time_zone` (a string). Its proto held only
two `//TODO` lines, so the languages read it differently:

| Language | Reader | Writer |
| --- | --- | --- |
| Java | `ProtoSerializationUtil.deserializeTimestamp` reads the true moment, shown in `time_zone` (LM-713). | `serializeTimestamp` writes the true moment (LM-713). |
| Python | `ProtoSerializationUtil._deserialize_timestamp` reads the true moment (whole seconds only). | `ProtoSerializationUtil.serialize` writes an aware value's true moment (LM-712). A naive value uses `time.mktime`, which reads the host zone, and is labelled `America/New_York`; its `nanos` are `microsecond * 1000` (LM-713). |
| JS | `ZonedDateTime.toDateTime` reads the true moment. | `ZonedDateTime.from` writes the true moment, always labelled `America/New_York`. |
| Rust | `From<&LocalTimestampWrapper> for DateTime<Tz>` reads the true moment. | `LocalTimestampWrapper::from_datetime` treats a naive time as UTC; `now()` labels it with the host zone. |

Price and ledger conversions (PSR-74, LS-351) and the website end-of-day
change (US-488) need one agreed meaning and shared helpers.

## Decision

### Meaning

The proto comment in
`ledger-models-protos/fintekkers/models/util/local_timestamp.proto` is the
spec:

- `timestamp` is the **true moment, in UTC**. It is never a wall clock.
- `time_zone` is an **IANA zone name**. It is the zone to show the moment in
  and to take its date from. The date of a stamp is the local date of
  `timestamp` in `time_zone`.
- `Z` as a `time_zone` means `UTC`, in every language. ledger-service labels
  stamps `Z` today (Java's id for `ZoneOffset.UTC`). Any other fixed offset
  (`+05:00`, `UTC+5`) and any abbreviation (`EST`) is rejected.

So `2026-12-24T00:00:00Z` labelled `America/New_York` is 19:00 on 23 Dec in
New York, whoever reads or writes it.

### Legacy decoder (deprecated)

The legacy decoder (`decodeLegacyUtcMidnight` in Java and JS,
`decode_legacy_utc_midnight` in Python and Rust) is **deprecated** since
LM-713 and stays public. Java marks it `@Deprecated`, Rust `#[deprecated]`, JS
`@deprecated`, and Python warns with `DeprecationWarning` on every call. It
exists only for rows written before this meaning was stated; no ledger-models
code calls it. Use `toInstant` for every stamp.

### Valuation date

A valuation's date is the date of `ValuationRequestProto.asof_datetime` in
`asof_datetime.time_zone`, UTC when `time_zone` is empty. The comments in
`measure.proto` (INDEX_RATIO, REFERENCE_CPI, INFLATION_COMPENSATION),
`product_inputs.proto` (`TipsInput.cpi`, `InflationIndexInput`,
`MonthlyIndexReadings`, FRN fixings) and `valuation_response.proto` (the
caller-supplied underlier price date) now say so. They used to say "the UTC
date of `asof_datetime`". The default settlement date in
`valuation_request.proto` keeps its LM-509 wording, which LM-509's comment
test pins; VS-271 follows the meaning above for it too.

Price search buckets (`query_price_request.proto`) stay in UTC; this item
does not change them.

### New helpers

One new file per language, with the same five functions. The fifth, the
legacy decoder, is deprecated (above).

| | Java `LocalTimestamps` | Python `fintekkers.wrappers.models.util.local_timestamp` | JS `node/wrappers/models/utils/localTimestamp` | Rust `wrappers::models::utils::local_timestamp` |
| --- | --- | --- | --- | --- |
| proto → moment | `toInstant` → `Instant` | `to_instant` → aware UTC `datetime` | `toInstant` → `DateTime` in `UTC` | `to_instant` → `DateTime<Utc>` |
| moment → proto | `fromInstant(Instant, zone)` | `from_instant(datetime, zone=None)` | `fromInstant(DateTime \| Date, zone)` | `from_instant(DateTime<Utc>, zone)` |
| local date | `dateIn` → `LocalDate` | `date_in` → `date` | `dateIn` → `YYYY-MM-DD` | `date_in` → `NaiveDate` |
| end of day | `endOfDay(LocalDate, zone)` | `end_of_day(date, zone)` | `endOfDay(YYYY-MM-DD, zone)` | `end_of_day(NaiveDate, zone)` |
| legacy decoder (deprecated) | `decodeLegacyUtcMidnight` | `decode_legacy_utc_midnight` | `decodeLegacyUtcMidnight` | `decode_legacy_utc_midnight` |
| typed error | `ModelValidationException` | `ModelValidationError` | `ModelValidationError` | `Error::Validation` |

Rules every helper follows:

- A missing `timestamp` raises the typed error naming
  `local_timestamp.timestamp`. A blank `time_zone`, or one that is not an IANA
  name (`Z` aside), raises it naming `local_timestamp.time_zone`. Every helper
  checks the zone, including `toInstant`, which does not otherwise use it.
- `fromInstant` writes the moment's epoch `seconds` and `nanos` and the zone
  label it was given (`Z` stays `Z`), so a round trip returns the same proto.
- `endOfDay(date, zone)` is the start of the next local day minus 1 ms. A
  23-hour day (8 Mar 2026 in New York) and a 25-hour day (1 Nov) come out
  right. If local midnight falls in a gap, the day starts at the first valid
  instant after it.
- Zones come only from the IANA name in `time_zone` or a passed Python
  `tzinfo`. No helper reads the host's zone.
- Python's `from_instant` takes the moment from any aware `datetime`, whatever
  its `tzinfo`. The label is `zone` when given; otherwise it comes from the
  `tzinfo` (`.key` for `zoneinfo`, `.zone` for `pytz`, `UTC` for
  `timezone.utc`). A naive `datetime`, or a fixed-offset `tzinfo` with no IANA
  name and no `zone`, raises. Neither is guessed.

Precision: Java and Rust keep nanoseconds. Python keeps microseconds and JS
keeps milliseconds; finer `nanos` are truncated by `toInstant` and do not
round-trip field by field. Every shared case is at millisecond precision.

Python: the module uses stdlib `zoneinfo`, so it needs Python 3.9 or later
(CI runs 3.11). Importing it on an older Python fails; nothing else imports
it. `zoneinfo` reads the system tz database (or the `tzdata` package where
there is none).

### Java: `ProtoSerializationUtil`

The Java wrappers (`Transaction`, `Security`, `Portfolio`, `Price`) call
`ProtoSerializationUtil.serializeTimestamp` and `deserializeTimestamp`. Since
LM-713 both always use the true moment: `2026-12-24T00:00:00Z` labelled
`America/New_York` reads as 19:00 on 23 Dec in New York and is written back
unchanged. `setTrueMomentTimestamps(boolean)` is a deprecated no-op and
`isTrueMomentTimestamps()` is deprecated and always returns `true`. Both stay
public so existing callers compile. A blank `time_zone` still raises
`ModelValidationException` naming the caller's field, and any zone
`ZoneId.of` accepts is still read.

## Which to use

- New code: the new helpers, or the Java wrappers, which give the same result.
- Existing callers: the old functions stay. Java callers of
  `setTrueMomentTimestamps` can drop the call; it does nothing.

## Not done here (follow-ups)

- Removing the deprecated legacy decoder and the Java switch methods.
- Python `ProtoSerializationUtil.serialize`'s `time.mktime` and its
  `America/New_York` default for naive values.
- Rust `LocalTimestampWrapper::now()`'s host zone and `from_datetime`'s naive
  UTC reading.

## Tests

`test-fixtures/golden/lm-707.json` holds the shared cases: summer and winter
in `America/New_York` and `Europe/London`, New York's 2026 clock-change days
(8 Mar, 1 Nov), `UTC` and `Z`, the legacy cases, end of day and the typed
errors. Expected values are typed in by hand. It is read by Java
`LocalTimestampsGoldenTest`, Python `test_local_timestamp.py`, JS
`localTimestamp.test.ts` and Rust `tests/local_timestamp_test.rs`. Java and
JS run with the host zone set to `Asia/Tokyo`; Python runs each case as an
aware `datetime` in `Asia/Tokyo` with `TZ=Asia/Tokyo`.

`test-fixtures/golden/lm-713.json` (LM-713) holds the 23/24 Dec New York pair,
New York's 8 Mar clock change and a `Z` stamp, each read and written both
ways, plus Python's naive `serialize` nanos case. Java
`TrueMomentTimestampsTest` runs its stamps through `ProtoSerializationUtil`
and checks the same result whether `setTrueMomentTimestamps` was called with
`true`, with `false` or not at all, through `Transaction` too. Python, JS and
Rust read it in the same files as `lm-707.json`.
