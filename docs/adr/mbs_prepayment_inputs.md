# ADR: MBS prepayment speed override, model yield and the speed used

## Status

Accepted (LM-597; plan option A, approved on the owner's delegation, 20 Dec). Additive only:

- `MbsInput` gains `DecimalValueProto psa_speed_override = 10` and `DecimalValueProto model_yield = 11`.
- `ValuationResponseProto` gains `DecimalValueProto psa_speed_used = 90`.
- No new measure: WAL is LM-595's `WEIGHTED_AVERAGE_LIFE`, in years, with its formula unchanged.
- No wrapper logic. The `mbs` builders (`forSecurity` / `for_security`) still set only `security` and `clean_price`; they never set a speed or a yield.

The `lm597` rule in `scripts/checks/wire-diff.py` allows exactly these wire additions (`test-fixtures/field-changes/lm-597.json`). `scripts/checks/lm597-proto-comments.sh` checks the comments below and this ADR.

## Context

To value an agency MBS with a prepayment model, a client must choose the prepayment speed and may price at a yield instead of a price. `MbsInput` had no field for either, and the response never said which speed produced a model price, so model prices arrived unlabelled.

`MbsInput` kept fields 10-19 free for prepayment and curve inputs (LM-408). LM-596 also adds fields there. The engine work (an MBS model in valuation-service) is VS-71; until it ships the bond engine ignores the new inputs (G8).

## Decision

### Field allocation in 10-19

| Number | Owner | Field |
| --- | --- | --- |
| `10` | LM-597 | `psa_speed_override` |
| `11` | LM-597 | `model_yield` |
| `12`-`19` | free | kept for LM-596 and later curve inputs |

LM-597 takes `10` and `11` only; LM-596 takes `12` upward. The `MbsInput` header comment records the same split.

### Units

- **`psa_speed_override` and `psa_speed_used` are a percent** of the PSA benchmark: `150` = 150% PSA, `100` = 100% PSA. Not a decimal fraction and not a multiplier: `1.5` means 1.5% PSA.
- **`model_yield` is a decimal fraction** (`0.045` = 4.5%), a bond-equivalent yield: semi-annual compounding of the monthly cash flows projected at the speed. It shares only its decimal-fraction unit with `CurvePoint.rate`, which is a continuously compounded zero rate.

**The percent-vs-fraction difference from `MbsExtensionProto.wac`.** `MbsExtensionProto.wac` is a decimal fraction (`0.045` = 4.5%), like `model_yield`. The PSA speed is a percent (`150`), not a fraction (`1.5`). A reader moving a speed into a fraction field, or a fraction into the speed, multiplies or divides by 100. `wac` keeps its meaning and units: changing it would redefine an existing field.

### Precedence and the mbs_extension.psa_speed fallback

`psa_speed_override` is the only speed the model reads. It takes precedence over `MbsExtensionProto.psa_speed`, which is **never read as a fallback**: its comment says "PSA model multiplier", so it may hold `1.5` rather than `150`. Reading it would let `psa_speed_used` report two units on one field, and a client labels a price with that field. A missing `psa_speed_override` is therefore `INVALID_ARGUMENT`. Pinning the unit of `MbsExtensionProto.psa_speed` is a follow-up item; this item does not change it.

### clean_price and model_yield both set

Allowed. `model_yield` drives the model price and `clean_price` stays the market price; neither overrides the other and the request is not rejected. The `mbs` builder always sets `clean_price` from the market price, so a client adds `model_yield` on top of it. With neither set, the request is `INVALID_ARGUMENT`.

### Errors: never a default, never bullet pricing

A model price needs a speed, a factor, a term and a price:

- speed: `psa_speed_override`;
- factor: `mbs_extension.current_factor`;
- term: `mbs_extension.wam` and `bond_details.maturity_date`;
- price: `clean_price` or `model_yield`.

A missing speed, factor, term or price is `INVALID_ARGUMENT`, naming the field. There is never a default speed and never a fallback to bullet pricing. valuation-service enforces this under VS-71.

### psa_speed_used

Set whenever the MBS model runs, including on a `clean_price`-only request: the model price and every model measure in `measure_results` (for example `WEIGHTED_AVERAGE_LIFE`) are at this speed. It equals `psa_speed_override`. Unset when no model price was produced, and always unset for products other than MBS. It sits on the shared `ValuationResponseProto` at `90`, the next free decade after `lot_cost_basis = 80`.

### WAL

WAL is reported with LM-595's `WEIGHTED_AVERAGE_LIFE` measure, in years, with LM-595's formula. This item adds no second WAL or average-life measure; the four language tests assert `MeasureProto` has exactly one value whose name contains `AVERAGE_LIFE` or `WAL`, and that it is `WEIGHTED_AVERAGE_LIFE`.

## Options considered

- **A (chosen): two flat fields on `MbsInput` and one on the response.** Matches `clean_price` and `cost_basis`, uses two of the ten reserved numbers, and needs no wrapper messages.
- **B: a nested prepayment message** on `MbsInput` and a result message on the response. Rejected: two new message types in every language, and the field numbers a client sees are no longer `MbsInput`'s.
- **C: the speed used as a new `PSA_SPEED_USED` measure.** Rejected: an assumption is not a measure, and it would add a catalog entry and measure-support row.

## Consequences

- Wire-compatible: an older reader sees fields 10, 11 and 90 as unknown.
- Rust callers that build `MbsInput` or `ValuationResponseProto` with a struct literal and no `..Default::default()` stop compiling when they upgrade (see `docs/release-notes/lm-597.md`).
- Rollback after release: never delete the fields. Deprecate them, then reserve `10`, `11` and `90` with their names.
- VS-71 owns the runtime: one `INVALID_ARGUMENT` test per missing input, a happy path where `psa_speed_used` equals the override, and the model itself.
