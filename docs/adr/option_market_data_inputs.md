# ADR: Option market data on OptionInput, and what the valuation used

## Status

Accepted (LM-691, filed by Plan VS-257; Option B). Additive and
wire-compatible: three optional fields on LM-686's `OptionInput`, three new
messages, one new response field, three new `MarketDataKind` values and an
optional `accepts` key in `hierarchy.json` (`schema_version` 1.8). No existing
field, number, enum value or `requires` list changes. valuation-service reads
the fields later (VS-262).

## Context

LM-686 gave options one input type, `OptionInput { security = 1; unit_price = 2; }`.
To price an option model (VS-262) and show the LM-689 measures (US-472),
valuation-service also needs the underlier's price, a risk-free rate and the
dividends expected before expiry. valuation-service is stateless: it fetches
no market data, so the caller must send it. Quoted-price callers (LM-683)
send none of it and must see no change.

## Decision

### Request: three optional fields on OptionInput

| Field | Number | Type | Meaning |
| --- | --- | --- | --- |
| `underlier_price` | 3 | `DecimalValueProto` | Spot price of one share of the underlier, in the underlier's currency. Not the option's price (`unit_price`), never per contract. |
| `rate_curve` | 4 | `SecurityBasedCurveInput` | US Treasury benchmark securities and their clean prices (index `US_TREASURY`). Reused as is: its bootstrap, interpolation and error rules apply. |
| `dividends` | 5 | `OptionDividendsInput` | The dividends the caller expects before expiry. |

- They take 3-5 of the numbers LM-686 saved for VS-257; 6-19 stay free and 20
  stays saved for `cost_basis`. **No second option input type**: no new
  `ProductInput.input` case.
- **Presence.** Each is a message field, so unset means "not supplied", never
  0 or an empty list. `dividends` is wrapped in `OptionDividendsInput` for the
  same reason: unset means not supplied, set with no entries means "none
  expected". The two differ.
- **No change for callers who send none.** A request with none of the three
  set decodes and encodes exactly as before LM-691 (the shared
  `test-fixtures/wire/lm691-option-market-data/none-set.hex` was written by
  the bindings before it).

### OptionDividendInput wraps DividendProto, with a projected flag

```proto
message OptionDividendInput {
  DividendProto dividend = 1;
  bool projected = 2;
}
```

- `projected` true: the issuer has not announced the dividend; the caller
  estimates its `ex_date` and `amount`. False (the default): announced.
- **Why a wrapper, not a field on `DividendProto`** (Option A, rejected):
  `DividendProto` is a stored corporate-action record whose comment says
  absent means unknown. A `projected` flag there would be a field the ledger
  never sets, and an unset flag on a stored record would be ambiguous
  (announced, or unknown?). The wrapper keeps the stored record and its
  meaning unchanged, and the flag lives only in valuation requests and
  responses. It wraps `DividendProto`; it does not copy it.
- A valuation reads `dividend.ex_date` and `dividend.amount`; other
  `DividendProto` fields may be unset.

### Response: OptionInputsUsedProto

`ValuationResponseProto.option_inputs_used = 100` holds:

- `dividends` (1): each dividend the valuation used, in ascending `ex_date`
  order, with the `projected` flag as the caller sent it. It reuses the
  request's `OptionDividendInput`, so callers compare like with like.
- `price_date` (2): **the date of the underlier price or quote used** (owner
  ruling, 25 Dec 2026):
  - a caller-supplied `underlier_price`: the request's valuation date, the
    UTC date of `ValuationRequestProto.asof_datetime`. `OptionInput` has no
    field for a caller's own price date yet; if one is added, that date is
    used instead;
  - no caller-supplied price (the LM-683 quoted-price path): the date of the
    quote used;
  - unset when no underlier price or quote was used.
- **Set on every option valuation**, with an empty `dividends` list when the
  request sent none. Always unset for every other input type.
- Tag 100 is the next ten after `psa_speed_used = 90`; 91-99 stay free.
- Option C (one shared inputs-used block for every input type) was rejected:
  it designs fields for input types this item does not touch.

### MarketDataKind and the accepts key

`MarketDataKind` gains `UNDERLIER_PRICE`, `RATE_CURVE` and `DIVIDENDS`,
appended in all four bindings (Java and Python enums, the TS union, the Rust
enum). It is a wrapper vocabulary, not a proto enum, so no wire number is
involved. Every kind map (Java `fieldOf` / `has`, Python `_FIELD_OF` /
`_has`, Rust `field_of` / `has`, JS `FIELD_OF` / `has`) covers them.

The kinds are **optional**. Putting them in the option entry's `requires`
would make `checkProductInput` and `forSecurity` throw `MissingMarketDataError`
for every quoted-price caller. So the entry gets a new optional key:

```json
{ "node": "OPTION", "input_type": "option", "requires": [],
  "accepts": ["UNDERLIER_PRICE", "RATE_CURVE", "DIVIDENDS"] }
```

- `accepts` lists the market data an input type takes but never requires.
  **Only `requires` is enforced**: `checkProductInput` and `forSecurity` are
  unchanged.
- Every loader reads `accepts` through the same closed vocabulary, treats a
  missing key as empty, and fails the load on an unknown kind or a kind
  listed in both `requires` and `accepts`.
- New in every binding: `marketDataFor(security)` (Python and Rust:
  `market_data_for`) returns `requires` then `accepts`, each in file order.
  `requiredMarketData` is unchanged.

### Measures

LM-689's eight option measures already apply to `EQUITY_OPTION`, which the
option input type covers (`EQUITY_VANILLA` resolves to `option`), so no
`applies_to` changes. LM-691 sets `implemented: true` on all eight, in
`catalog/measures.json` and every language copy (owner ruling, 25 Dec 2026).
`measuresForInputType("option")` now returns `MARKET_VALUE` and the eight, in catalog order, and `measure_support`
answers `SUPPORTED` for them on `EQUITY_VANILLA`. No other measure's flag or
`applies_to`, and no other input type's list, changes.

Why now, not after VS-262 (as `call_yields_response.md`, "Why `implemented:
true`"): valuation-service's decoder refuses any measure the catalog marks not
implemented, so VS-262 cannot compute them until a release carries the flag.
So this release reports the eight as supported shortly before valuation-service
computes them. Until VS-262 deploys, a caller that asks for them gets no value
for them. VS-262 must set `option_inputs_used` on every option valuation.

### Stateless valuation-service

Callers supply the rate curve, the dividends and the underlier price in the
request. There is no new feed, lookup RPC or paid service: no service or RPC
definition changes (checked by `test_wire_diff_lm691.py`).

## Consequences

- valuation-service (VS-262) reads the three fields and fills
  `option_inputs_used`; until then the fields are carried but unused.
- `scripts/checks/wire-diff.py` rule `lm691` allows exactly these additions,
  with these types (`test-fixtures/field-changes/lm-691.json`).
- Rollback after release: never reuse the numbers; mark them `reserved` in a
  follow-up.
