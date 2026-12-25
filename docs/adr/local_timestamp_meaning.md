# ADR: What a `LocalTimestampProto` means

## Status

Accepted (LM-707, filed by Plan LM-706). This item adds proto comments, new
helpers in four languages and one Java switch that is off by default. No proto
field is added, renamed or renumbered. No existing function changes its output
by default, and nothing calls the new helpers by default. A service that picks
up this release sees no change in meaning.

Follow-ups: **LS-350** (ledger-service turns the Java switch on and labels
stamps with true moments), **VS-271** (valuation-service takes the valuation
date in `asof_datetime.time_zone`), **LM-708** (removes the switch and the
00:00:00 UTC exception once old rows are migrated).

## Context

`LocalTimestampProto` has two fields, `timestamp` (a
`google.protobuf.Timestamp`) and `time_zone` (a string). Its proto held only
two `//TODO` lines, so the languages read it differently:

| Language | Reader | Writer |
| --- | --- | --- |
| Java | `ProtoSerializationUtil.deserializeTimestamp` reads the UTC wall clock of `timestamp` and relabels it in `time_zone` (legacy meaning). | `serializeTimestamp` writes the local wall clock as if it were UTC (legacy meaning). |
| Python | `ProtoSerializationUtil._deserialize_timestamp` reads the true moment (whole seconds only). | `ProtoSerializationUtil.serialize` uses `time.mktime`, which reads the host zone, and labels a naive value `America/New_York`. |
| JS | `ZonedDateTime.toDateTime` reads the true moment. | `ZonedDateTime.from` writes the true moment, always labelled `America/New_York`. |
| Rust | `From<&LocalTimestampWrapper> for DateTime<Tz>` reads the true moment. | `LocalTimestampWrapper::from_datetime` treats a naive time as UTC; `now()` labels it with the host zone. |

Old rows used 00:00 UTC to stand for midnight in the labelled zone. Price and
ledger conversions (PSR-74, LS-351) and the website end-of-day change (US-488)
need one agreed meaning and shared helpers.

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

### Legacy rows

A row written under the old Java rule stored the local wall clock as if it
were UTC. `2026-12-24T00:00:00Z` labelled `America/New_York` meant midnight on
24 Dec in New York, the moment `2026-12-24T05:00:00Z`. The **legacy decoder**
(`decodeLegacyUtcMidnight` / `decode_legacy_utc_midnight`) reads the UTC wall
clock of `timestamp` and places it in `time_zone`:

- **Overlap** (a wall clock that happens twice, e.g. 01:30 on 1 Nov in New
  York): the earlier offset, as Java's `ZonedDateTime.of` does. Python uses
  `fold=0`; Rust takes `.earliest()`; JS luxon picks the same offset.
- **Gap** (a wall clock that never happens): moved forward by the length of
  the gap, as `ZonedDateTime.of` does.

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

Until LM-708, a stamp of exactly 00:00:00 UTC keeps its UTC date, because it
may be a legacy row. VS-271 and LS-350 implement this. Price search buckets
(`query_price_request.proto`) stay in UTC; this item does not change them.

### New helpers

One new file per language, with the same five functions. Nothing existing
calls them.

| | Java `LocalTimestamps` | Python `fintekkers.wrappers.models.util.local_timestamp` | JS `node/wrappers/models/utils/localTimestamp` | Rust `wrappers::models::utils::local_timestamp` |
| --- | --- | --- | --- | --- |
| proto → moment | `toInstant` → `Instant` | `to_instant` → aware UTC `datetime` | `toInstant` → `DateTime` in `UTC` | `to_instant` → `DateTime<Utc>` |
| moment → proto | `fromInstant(Instant, zone)` | `from_instant(datetime, zone=None)` | `fromInstant(DateTime \| Date, zone)` | `from_instant(DateTime<Utc>, zone)` |
| local date | `dateIn` → `LocalDate` | `date_in` → `date` | `dateIn` → `YYYY-MM-DD` | `date_in` → `NaiveDate` |
| end of day | `endOfDay(LocalDate, zone)` | `end_of_day(date, zone)` | `endOfDay(YYYY-MM-DD, zone)` | `end_of_day(NaiveDate, zone)` |
| legacy rows | `decodeLegacyUtcMidnight` | `decode_legacy_utc_midnight` | `decodeLegacyUtcMidnight` | `decode_legacy_utc_midnight` |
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

### Java switch: true moments in `ProtoSerializationUtil`

The Java wrappers (`Transaction`, `Security`, `Portfolio`, `Price`) call
`ProtoSerializationUtil.serializeTimestamp` and `deserializeTimestamp`
themselves, so a service cannot swap in the new helpers from outside.
`ProtoSerializationUtil.setTrueMomentTimestamps(boolean)` is one process-wide
switch, **off by default**:

- Off: both methods keep the legacy wall-clock rule, byte for byte.
- On: `deserializeTimestamp` reads `timestamp` as the true moment shown in
  `time_zone`, and `serializeTimestamp` writes the true moment. So
  `2026-12-24T15:00:00Z` labelled `America/New_York` reads as 10:00 in New
  York and is written back unchanged.

LS-350 turns it on at ledger-service start-up. LM-708 removes it. Tests that
turn it on must turn it off afterwards.

## Which to use

- New code: the new helpers.
- Rows that may predate the meaning: the legacy decoder, until LM-708 migrates
  them.
- Existing callers: the old functions stay, unchanged, for now. Java services
  that need true moments through the wrappers turn the switch on.

## Not done here (follow-ups)

- The Java writer's legacy rule as the default (LM-708 removes the switch).
- Python `ProtoSerializationUtil.serialize`'s `time.mktime` and its
  `America/New_York` default.
- Rust `LocalTimestampWrapper::now()`'s host zone and `from_datetime`'s naive
  UTC reading.
- Migrating old rows.

## Tests

`test-fixtures/golden/lm-707.json` holds the shared cases: summer and winter
in `America/New_York` and `Europe/London`, New York's 2026 clock-change days
(8 Mar, 1 Nov), `UTC` and `Z`, the legacy cases, end of day and the typed
errors. Expected values are typed in by hand. It is read by Java
`LocalTimestampsGoldenTest`, Python `test_local_timestamp.py`, JS
`localTimestamp.test.ts` and Rust `tests/local_timestamp_test.rs`. Java and
JS run with the host zone set to `Asia/Tokyo`; Python runs each case as an
aware `datetime` in `Asia/Tokyo` with `TZ=Asia/Tokyo`. Java
`TrueMomentTimestampsTest` covers the switch, through `Transaction` too.
