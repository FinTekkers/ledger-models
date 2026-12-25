# ADR: Option measures and the reasons they are absent

## Status

Accepted (LM-689, filed by Plan VS-257). Proto values, comments, catalog
entries, the Java `Measure` constants and tests only. valuation-service
computes the values; it picks this release up later.

## Context

Option positions are coming under VS-257. The shared contract had no measure
for an option's model price, implied volatility or Greeks, and no rule for
their units or for "can't be calculated". Each service would guess, and a 0
shown for a value that could not be computed (a 0 delta on a short call reads
as "no risk") is wrong and dangerous.

## Decision

### Measures

`MeasureProto` gains eight values after `DIVIDEND_INCOME = 42`. The proto
comments are the spec.

| Measure | Number | Unit | Sign |
| --- | --- | --- | --- |
| `MODEL_PRICE` | 43 | Price per share, in the option's currency | >= 0 |
| `IMPLIED_VOLATILITY` | 44 | Annualised decimal fraction; 0.25 is 25% | >= 0 |
| `DELTA` | 45 | Option price per share per 1 unit of underlying price | Call 0 to 1, put -1 to 0 |
| `GAMMA` | 46 | `DELTA` per 1 unit of underlying price, per share | >= 0 |
| `VEGA` | 47 | Option price per share per 1 vol point (+0.01) | >= 0 |
| `THETA` | 48 | Option price per share per calendar day | Usually negative |
| `RHO` | 49 | Option price per share per 1 percentage point (+0.01) | Call positive, put negative |
| `DELTA_SHARES` | 50 | Shares of the underlying: `DELTA` × signed contracts × multiplier | Short call negative, short put positive |

- **Per share.** Every measure but `DELTA_SHARES` is for one long option on
  one share: not scaled by the multiplier, not signed by the position.
  `DELTA_SHARES` is the one position-level measure. Contracts are negative
  for a short, so short 2 calls × 100 × `DELTA` 0.5 = -100 shares.
- **The vol.** The model uses a vol supplied on the valuation request, else
  the vol solved from the option's market price. `IMPLIED_VOLATILITY` reports
  the vol used. No request field is named: no option input type exists yet
  (`product_inputs.proto` and `valuation_input_types` have none).
- **Contract terms** come from `OptionDetailsProto` (LM-685): `strike`,
  `expiry_date` and `multiplier`.

### Reasons

`ErrorCode` gains `EXPIRED = 12`, `MISSING_INPUT = 13`,
`PRICE_BELOW_EXERCISE_VALUE = 14` and `NO_IMPLIED_VOLATILITY = 15`, each
defined once in `error.proto`. An absent option measure has exactly one
`WarningProto` on the existing `PositionProto.warnings`, with `code` = the
reason and `measure` = that measure, as `LOT_INCOMPLETE` and
`SECURITY_TERMS_INCOMPLETE` do. No field or message is added.

Absent means "can't be calculated", never 0. One reason per absent measure:
the first that applies, in the order `EXPIRED`, `MISSING_INPUT`,
`PRICE_BELOW_EXERCISE_VALUE`, `NO_IMPLIED_VOLATILITY`.

- `EXPIRED`: the valuation date is at or after expiry. **All eight** are
  absent, `MODEL_PRICE` included (owner ruling, 25 Dec 2026). This is
  stricter than the options draft, which named only the Greeks and
  `IMPLIED_VOLATILITY`.
- `MISSING_INPUT`: an input the measure itself needs is missing: underlying
  price, rate, expiry or strike; for `DELTA_SHARES` also the multiplier or
  the position quantity; for `IMPLIED_VOLATILITY` with no supplied vol, the
  option's market price.
- `PRICE_BELOW_EXERCISE_VALUE`: `IMPLIED_VOLATILITY` only, when no vol was
  supplied and the market price is below exercise (intrinsic) value.
- `NO_IMPLIED_VOLATILITY`: `IMPLIED_VOLATILITY` when none could be solved for
  another reason; and every other measure when `IMPLIED_VOLATILITY` is
  absent.

**The vol-reason interplay** (owner ruling, 25 Dec 2026): if
`IMPLIED_VOLATILITY` is absent for any reason, `MODEL_PRICE` and every Greek
are absent too. Each takes `EXPIRED`, or `MISSING_INPUT` for an input of its
own, and otherwise `NO_IMPLIED_VOLATILITY`. A market price below exercise
value with no supplied vol therefore gives `IMPLIED_VOLATILITY`
`PRICE_BELOW_EXERCISE_VALUE` and the other seven `NO_IMPLIED_VOLATILITY`. The
reason table is in `measure.proto`, above `MODEL_PRICE`.

### Catalog

Eight entries in `catalog/measures.json`, each `applies_to: ["EQUITY_OPTION"]`,
`implemented: false`, `computed_by: valuation-service`. `category` is
`valuation` for `MODEL_PRICE` and `risk` for the other seven. `_doc` is
unchanged and no existing entry changes.

`EQUITY_OPTION` is the abstract `hierarchy.json` node over `EQUITY_VANILLA`
(active since LM-685), not `OPTION`: per-share units fit equity options, and
`OPTION` would pull in FX, commodity and bond options, which have no shares.
With `implemented: false`, `measure_support` answers `NOT_IMPLEMENTED` for
`EQUITY_VANILLA` and `NOT_APPLICABLE` elsewhere.
LM-691 sets `implemented: true` on all eight (for VS-262), so `measure_support`
now answers `SUPPORTED` for `EQUITY_VANILLA`; see `option_market_data_inputs.md`.

## Alternatives rejected

- **Reasons as text in `WarningProto.detail`** (with a `catalog/reasons.json`):
  clients would parse strings, and it breaks the typed-code pattern of the
  P&L warnings.
- **Machine-readable absence rules in the catalog** (`sign`,
  `absent_reasons`): a catalog schema change that repeats the proto comments.

## Known gaps

- No service computes these values yet (valuation-service will), and there
  is no option valuation input type to carry a supplied vol or an option
  market price.
- `depends_on` has no tokens for the underlying price or the option's market
  price (`MODEL_PRICE` depends on `IMPLIED_VOLATILITY`, which has no
  option-price token). Adding them is a later `_doc` change.

## Consequences

Additive and wire-compatible: new enum values only; every existing number and
meaning is unchanged. `scripts/checks/wire-diff.py` rule `lm689` allows
exactly these twelve values.
