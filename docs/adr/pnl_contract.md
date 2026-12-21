# ADR: The P&L contract: realised P&L, the price used and typed position warnings

## Status

Accepted (LM-585; Plan LM-358, Option A), amended 21 Dec 2026: `price_used` removed (see "Amendment, 21 Dec 2026"), and warnings moved onto the position (see "Amendment, 21 Dec 2026 (2)"). As first merged, additive only:

- `MeasureProto.REALIZED_PROFIT_LOSS`, at the next free number when LM-585 merges (35 today; 31 is reserved and 32 is `TAX_PROFIT_LOSS`).
- New message `PriceUsedProto` and `PositionProto.price_used = 23`.
- New message `PositionWarningProto` and `WarningProto.position_warning = 3`.
- `ErrorCode` `STALE_PRICE = 4`, `NO_PRICE = 5`, `ZERO_COST = 6`, `UNSUPPORTED_IN_VIEW = 7` and `TIPS_NO_CPI = 8`.

No value or field is renumbered, renamed or removed, and no existing measure changes meaning. `scripts/checks/wire-diff.py` rule `lm585` allows exactly these additions (`test-fixtures/field-changes/lm-585.json`); it matches `REALIZED_PROFIT_LOSS` by name at any number that was free and not reserved. `scripts/checks/test.sh` runs `wire-diff.py` against the merge base and against the latest `v*` release tag.

## Context

Positions carried unrealised P&L only. A consumer could not see realised gains on sales, which price a P&L used, or why a P&L measure was blank. The `LS-131` rulings settled what ledger-service computes and how. This item writes them into the contract once, for every service and language. ledger-service fills the new fields in a later item; ledger-models only carries them.

## Decision

The `measure.proto`, `position.proto` and `error.proto` comments are the spec. In short:

### `REALIZED_PROFIT_LOSS`

- **Clean FIFO.** Each sale is matched first in, first out against the lots; the measure is the sum of (sale clean price − lot clean price) × matched quantity, with prices per 100 face for bonds and per share for equities.
- **Clean, unlike `PROFIT_LOSS`.** `PROFIT_LOSS` for Bond, TIPS and FRN is full market value − full cost (LM-519): accrued interest is on both sides. Realised P&L leaves accrued interest out on both sides. This difference is deliberate, not a mistake: accrued paid or received on a trade is income, not part of the gain on the sale.
- **TIPS includes accretion.** Each side is scaled by the index ratio at its own settlement date, so the inflation accretion on the matched principal is in the result.
- **No sales: `0`**, a computed value, not absent.
- **Zero position quantity: absent, with no warning.** This applies the `LS-131` ruling as written. The owner was asked (LM-585 flag 1) whether the ruling should cover a fully closed position's realised P&L; until they rule otherwise the comment follows the ruling.
- **`TAX_LOT` view: absent**, with an `UNSUPPORTED_IN_VIEW` warning naming the position and the measure. Realised P&L is defined in the `TRANSACTION` view only.
- Catalog: `display_name` `Realized P&L`, `computed_by: ledger-service`, `implemented: false` until ledger-service computes it. `MeasureSupport` answers `NOT_IMPLEMENTED` wherever `PROFIT_LOSS` applies.

### `UNADJUSTED_COST_BASIS` per view

In the `TAX_LOT` view it is the lot's clean price (`TaxLotProto.price`). In the `TRANSACTION` view it is the quantity-weighted average over the open lots (LM-572's rule, including its +100/−100 case). Units are per product: % of par for bonds, dollar price for equities. The comment keeps one units line.

### Amendment, 21 Dec 2026: no `price_used`

Owner ruling (recorded in Plan LS-131): `PriceUsedProto` and `PositionProto.price_used = 23` are removed before anything wrote them, and tag 23 and the name `price_used` are reserved. They duplicated the price model. The price behind a position's measures is the `FieldProto.PRICE` entry in `PositionProto.fields` (a `PriceProto`: `price`, `price_source`, `as_of`, and `bid`/`ask` when those were used), the way tax lots carry `Field.PRICE`; the position's valuation date is its `FieldProto.AS_OF` field. Both are returned only when the query asks for them in `QueryPositionRequestProto.fields`. `STALE_PRICE` means the `PRICE` field's `as_of` date is before the position's `AS_OF` date; `NO_PRICE` means there is no price, and the position has no `PRICE` field. `wire-diff.py` rule `price_used_removal` allows exactly this removal (`test-fixtures/removed-fields/price-used.json`). The section below is LM-585's original text, kept for the record.

### Amendment, 21 Dec 2026 (2): warnings on the position

Owner ruling (recorded in ledger-service issue #131, Plan LS-131): a P&L warning is attached to the position it is about, not to the response by index. `WarningProto.position_warning = 3` and `PositionWarningProto` are removed before anything wrote them, and tag 3 and the name `position_warning` are reserved on `WarningProto`. In their place:

```proto
// position.proto
repeated fintekkers.requests.util.errors.WarningProto warnings = 25;   // on PositionProto
// error.proto
fintekkers.models.position.MeasureProto measure = 4;                   // on WarningProto
```

Each warning is a `WarningProto` in the position's `warnings`, with `measure` set to the measure it is about; `measure` is unset when the warning is about the whole position (e.g. `NO_PRICE`), and on warnings not attached to a position. `ErrorCode` `STALE_PRICE` to `TIPS_NO_CPI` (4 to 8) keep their numbers and meanings; they now appear on `PositionProto.warnings`, not in `QueryPositionResponseProto.errors_or_warnings`. A position with no warning has an empty list.

- Why: `position_index` tied a warning to the positions of one streamed message, so a consumer had to resolve it before buffering or re-ordering. On the position, the warning travels with the row.
- `position.proto` now imports `error.proto`. The error types (`ErrorCode`, `WarningProto` and the other messages in `requests/util/errors`) are shared by models and requests and will be moved out of `requests/` later; for now only comments say so. There is no cycle: `error.proto` imports `measure.proto`, which imports nothing.
- `wire-diff.py` rule `position_warnings_on_position` allows exactly this change (`test-fixtures/field-changes/position-warnings-on-position.json`): the two additions, and the removal of `position_warning` only with both reservations, with `PositionWarningProto` and its two fields.
- Rust consumers that build `WarningProto` or `PositionProto` with a full struct literal need `..Default::default()`.

The "Warnings" section below is LM-585's original text, kept for the record.

### `PositionProto.price_used`

```proto
message PriceUsedProto {
  fintekkers.models.util.DecimalValueProto price = 1;          // clean, per product units
  fintekkers.models.util.LocalDateProto business_date = 2;
  fintekkers.models.price.PriceSourceProto source = 3;
}
```

The price the position's P&L measures were valued at, its business date and its source. Unset when no price was found (`NO_PRICE`). `source` reuses `PriceSourceProto`, so there is one vocabulary for where a price came from.

### Warnings

```proto
message PositionWarningProto {
  int32 position_index = 1;
  fintekkers.models.position.MeasureProto measure = 2;
}
// WarningProto.position_warning = 3
```

Warnings reach consumers through the existing `QueryPositionResponseProto.errors_or_warnings` (`SummaryProto.warnings`); that message does not change. There is **one warning per position and measure**: a position with no price gets one `NO_PRICE` warning for `PROFIT_LOSS` and another for `PROFIT_LOSS_PERCENT`.

| Code | Means | The measure |
| --- | --- | --- |
| `STALE_PRICE` | The price is for a business date before the valuation date | **Kept**, computed at `price_used` |
| `NO_PRICE` | No price was found | Absent; `price_used` unset |
| `ZERO_COST` | The cost is zero | `PROFIT_LOSS_PERCENT` absent |
| `UNSUPPORTED_IN_VIEW` | The measure is not defined in the view | Absent (e.g. `REALIZED_PROFIT_LOSS` in `TAX_LOT`) |
| `TIPS_NO_CPI` | A needed CPI-U month is missing | The TIPS measure is absent |

`position_index` indexes `QueryPositionResponseProto.positions` **in the same streamed response message only**. It is not stable across messages: a consumer must resolve each warning against the message it arrived in and must not buffer warnings to apply to another message of the stream.

### Catalog labels and `computed_by`

`PROFIT_LOSS` displays as `Unrealized P&L` and `PROFIT_LOSS_PERCENT` as `P&L %`. Both are now `computed_by: ledger-service`, recording `LS-131`; their formulas and meaning are unchanged. Because `ProductInputs.measuresForInputType` lists only `computed_by: valuation-service` measures, it no longer lists them for any input type (`test-fixtures/catalog/measures-for-input-type.json`). valuation-service leaves a measure that is in no input type's list to its engine, unchanged.

## Consequences

- `error.proto` now imports `measure.proto`. `summary.proto` imports `error.proto`, so every response transitively pulls in `measure.proto`. That is harmless: `measure.proto` is a leaf file with one enum and no imports, so there is no cycle.
- The P&L `ErrorCode` values are shared by every service, but their comments say they apply on position responses.
- Rust consumers that build `WarningProto` or `PositionProto` with a full struct literal need `..Default::default()` (prost adds the new field to the struct). Java, Python and JS builders are unaffected.
- Old messages read the new fields as unset or `0`. Older readers see the new fields as unknown.

## Alternatives considered

- **B: `price_used` as a full `PriceProto`.** Rejected: it would put `PriceProto`'s identity (`uuid`, `is_link`) and lazy hydration on every position, and set a new `business_date` beside `as_of` on a message every price consumer uses. A P&L reading does not need either.
- **C: a `oneof` warning subject with a list of measures.** Rejected: consumers would have to search a list to learn whether a measure is absent, generated `oneof` APIs differ most across the four languages, and no consumer has asked for other subjects.
