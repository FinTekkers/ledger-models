# ADR: Listed equity option contract (OptionDetailsProto, EQUITY_VANILLA)

## Status

Accepted (LM-685). Step 1 of listed options: listed US single-name and ETF options only.

Amended (LM-686): the contract multiplier helper, the option valuation input, the option default price type and `PriceProto.source_reference`. See "LM-686: contract multiplier, OptionInput and price source_reference" below; it supersedes the LM-685 sentence that `OPTION` stays unpriced.

## Context

The shared models could not describe an option. `EQUITY_VANILLA` existed in `hierarchy.json` as `planned` with no `ProductTypeProto` value and no contract fields, so every downstream option item (ledger-service holding options, valuation, exercise and assignment) was blocked. Services also need the option rules once, in the models, so they return the same field-level violations instead of copying them.

## Decision

### The contract: `OptionDetailsProto`, a `non_bond_details` case

`SecurityProto.option_details = 208` is a new case of the `non_bond_details` oneof. `OptionDetailsProto` holds the contract terms:

| Field | Tag | Type | Meaning |
|---|---|---|---|
| `option_type` | 1 | nested `OptionType` | `CALL` or `PUT` |
| `strike` | 2 | `DecimalValueProto` | Price **per share** of the underlier, in the settlement currency. Never per contract: the AMZN 265 call has strike 265. |
| `expiry_date` | 3 | `LocalDateProto` | Last day the option can be exercised. |
| `exercise_style` | 4 | nested `ExerciseStyle` | `AMERICAN` (listed US equity options) or `EUROPEAN`. |
| `multiplier` | 5 | `DecimalValueProto` | **Shares per contract**: shares of the underlier one contract delivers. 100 for a standard listed option. Contract value = strike × multiplier. |
| `settlement_type` | 6 | nested `SettlementType` | `PHYSICAL` (listed US equity options) or `CASH_SETTLED`. |
| `underlier` | 7 | `SecurityProto` | A link: `is_link = true`, `uuid` and `as_of` only. |
| `root_symbol` | 8 | `string` | OCC option root, e.g. `AMZN`. |
| `underlier_product_type` | 9 | `ProductTypeProto` | The writer-declared product type of the underlier. |

The proto comments are the spec for these units; this table repeats them.

**Why a `non_bond_details` case.** An option has no bond shape: no coupon, face value or maturity schedule, so it is not `bond_details` and cannot share its 8 fields. The other `non_bond_details` cases (index, equity, cash, FX spot) are mutually exclusive with it: a security is an option *or* a stock *or* a cash balance, never two at once. The `oneof` makes the wire enforce that, so a reader switches on `getNonBondDetailsCase()` once and never meets a security that is both an equity and an option. The extension fields beside the oneof (`tips_extension`, `frn_extension`, `mbs_extension`) are the other pattern: they **co-exist** with `bond_details` and add to it. An option adds to nothing, so it is not an extension.

The three enums are nested in `OptionDetailsProto` on purpose. Proto3 enum values share their parent's scope, and top-level names such as `CASH` are already taken (`InstrumentTypeProto`, `IdentifierTypeProto`). Nesting keeps `CALL`, `PUT`, `PHYSICAL` and `CASH_SETTLED` local to the option.

`strike` and `multiplier` are `DecimalValueProto`, never floats, so the OSI strike digits are exact. Every binding computes strike × 1000 with integer maths on the unscaled value (BigDecimal, Python `int`, `BigInt`, `num_bigint`).

### Why `root_symbol` is stored, not derived

The OCC root is usually the underlier's ticker, but it belongs to the contract: after a corporate action (a special dividend, a merger) the OCC issues adjusted contracts with a new root such as `AMZN1`, while the stock's ticker stays `AMZN`. The underlier is a bare link with no ticker, and the validators make no calls, so they could not derive the root anyway. `root_symbol` is therefore a field of `OptionDetailsProto`.

### How the underlier type is read

`validate` is pure: it never resolves links or calls a service. The rules need the underlier's product type (to refuse index and FX options), but `docs/adr/is_link_pattern.md` says a link carries only `uuid`, `as_of` and `is_link`, and consumers MUST NOT read any other field. So the type is **not** read from the `underlier` link. The writer declares it in `underlier_product_type` (field 9), next to the link. `underlier` stays a pure link and the `is_link` contract is unchanged.

- No link, or a link with no 16-byte `uuid`: `OPTION_UNDERLIER_MISSING` on `option_details.underlier`.
- `underlier_product_type` unset (`PRODUCT_TYPE_UNKNOWN`): `OPTION_UNDERLIER_TYPE_MISSING` on `option_details.underlier_product_type`. The check never depends on link-cache state.

A service that holds the resolved underlier may check that the declared type matches it; that needs service state, so it stays in the service.

### `EQUITY_VANILLA` is active; out-of-scope options are refused by rules

`ProductTypeProto.EQUITY_VANILLA = 70` (a new `Derivatives (70-79)` block) and `hierarchy.json` marks `EQUITY_VANILLA` `active`. Step 1 supports one kind of option: a listed US option on a `COMMON_STOCK`, `ADR` or `ETF` with a standard 100-share multiplier and an unadjusted root. Everything else is refused **by a named rule with a clear message**, never by leaving the product type inactive:

- SPX and other index options (underlier type an `INDEX` descendant): `OPTION_UNDERLIER_INDEX`.
- FX options (underlier `CURRENCY` or `FX_SPOT`): `OPTION_UNDERLIER_FX`.
- Any other underlier type (preferred stock, bonds, crypto, another option): `OPTION_UNDERLIER_UNSUPPORTED`.
- Adjusted contracts (a root ending in a digit, e.g. `AMZN1`): `OPTION_ROOT_ADJUSTED`.
- A multiplier other than 100 shares per contract: `OPTION_MULTIPLIER_NOT_100`.

`OPTION` stays in `valuation_input_types.unpriced` and `EQUITY_VANILLA` has no `default_price_types` or `default_day_count` entry: pricing options is out of scope here, so valuation still refuses them with its typed error. (Superseded by LM-686: `OPTION` is priced and defaults to `ABSOLUTE`; `EQUITY_VANILLA` still has no `default_day_count`.) `catalog/fields.json` maps `EQUITY_VANILLA` to the generic `Security` product class, which is what the Java wrapper returns for it.

### The rules

Every binding has one option rule module, called once from its security validator (Java `OptionRules.violations` from `SecurityRules.validate`, Python `option_rules.violations` from `security_rules.validate`, JS `optionViolations` from security_rules `validate`, Rust `option_violations` from `validate_security`). The rules run only when `option_details` is set or the explicit `product_type` is a descendant of `OPTION`; no other security gets a new rule, and links are skipped like every other security rule. They run in this order, and the same option gives the same codes and fields in all four languages:

| Code | `field` | Fires when |
|---|---|---|
| `OPTION_DETAILS_MISSING` | `option_details` | `product_type` is under `OPTION` but `option_details` is unset (no other option rule runs) |
| `OPTION_PRODUCT_TYPE_MISMATCH` | `product_type` | `option_details` is set and `product_type` is set but not under `OPTION`; an unset `product_type` passes (Java `inferProductType` reads it as `EQUITY_VANILLA`) |
| `OPTION_TYPE_MISSING` | `option_details.option_type` | not `CALL` or `PUT` |
| `OPTION_STRIKE_INVALID` | `option_details.strike` | unset, not a valid decimal, ≤ 0, more than 3 decimal places of value (`265.1250` is fine, `265.1255` is not) or ≥ 100000 |
| `OPTION_EXPIRY_MISSING` | `option_details.expiry_date` | unset or not a real date |
| `OPTION_MULTIPLIER_MISSING` | `option_details.multiplier` | unset |
| `OPTION_MULTIPLIER_NOT_100` | `option_details.multiplier` | not 100 by value (`100.00` is fine) |
| `OPTION_ROOT_INVALID` | `option_details.root_symbol` | empty, longer than 6, or not A-Z letters then optional digits |
| `OPTION_ROOT_ADJUSTED` | `option_details.root_symbol` | ends in a digit |
| `OPTION_UNDERLIER_MISSING` | `option_details.underlier` | no link, or no 16-byte `uuid` |
| `OPTION_UNDERLIER_TYPE_MISSING` | `option_details.underlier_product_type` | `PRODUCT_TYPE_UNKNOWN` |
| `OPTION_UNDERLIER_INDEX` | `option_details.underlier_product_type` | an `INDEX` descendant |
| `OPTION_UNDERLIER_FX` | `option_details.underlier_product_type` | `CURRENCY` or `FX_SPOT` |
| `OPTION_UNDERLIER_UNSUPPORTED` | `option_details.underlier_product_type` | anything else but `COMMON_STOCK`, `ADR`, `ETF` |
| `OPTION_OSI_MISMATCH` | `identifiers[i].identifier_value` | an `OSI` identifier differs from the built symbol |

The `OSI` check runs only when every OSI input (`option_type`, `strike`, `expiry_date`, `root_symbol`) passed its own rule, so a bad input gives its own code and not a second, derived mismatch. Every `IdentifierProto` of type `OSI` is checked and each mismatch is reported at its own index `i` in `identifiers` (the `call_schedule[1]` path style). A security with no `OSI` identifier is valid: the symbol can always be built from the fields.

### The OSI symbol

`buildOsiSymbol` / `build_osi_symbol` (all four languages) returns the OCC OSI symbol, or null / `None` / `undefined` / empty `Optional` when an input is missing or invalid; it never throws:

```
root_symbol padded right with spaces to 6 + YYMMDD(expiry_date) + C|P + zero_pad(strike × 1000, 8)
AMZN, 2026-10-16, CALL, 265  ->  "AMZN  261016C00265000"
F, 2026-10-16, PUT, 12.5     ->  "F     261016P00012500"
```

An adjusted root (`AMZN1`) still builds (`AMZN1 261016C00265000`); validation refuses it.

### Violation codes: `FieldViolationProto.code`

`FieldViolationProto` gains `string code = 4`: a stable, upper-snake, machine-readable rule id that a service or UI may switch on, unlike `message`. Rules older than LM-685 leave it empty, so existing violations are unchanged on the wire. A string, not an enum: a new code in a later rule needs no proto change or release, and existing violations do not start reading `UNKNOWN`. `error.proto`'s `ErrorCode` stays for request-level errors. The cost is no compile-time check on a code; the shared golden cases catch a typo, and each binding names every code as a constant.

### One golden fixture for all four languages

`test-fixtures/golden/lm-685.json` holds every case, with its expected codes, fields and OSI symbols typed in by hand. The Java, Python, JS and Rust suites each load it (failing, never skipping, when it is missing), check the case counts, round-trip each security through bytes and call the public validator, and assert the exact `{code, field}` list in order with a non-empty message. Each binding also checks that every code it defines has a case.

### Expiry states (LM-687)

`OptionExpiry.classify` (Java `OptionExpiry.classify`, Python `option_expiry.classify`, JS `option_expiry` `classify`, Rust `option_expiry::classify`) says what happened to an option lot on its `expiry_date`. Its inputs are the `OptionDetailsProto`, the lot direction (`LONG` or `SHORT`), the underlier's **raw traded close** on `expiry_date` (absent when there is none) and `eventRecorded`, a boolean. It returns one of four states, always with the option's `expiry_date`. The checks run in this order:

| Order | State | When |
|---|---|---|
| 1 | `EVENT_RECORDED` | `eventRecorded` is true. The close is ignored, even when it is absent. |
| 2 | `CLOSE_MISSING` | No close. Never a result computed from 0 or from an earlier close. |
| 3 | `IN_THE_MONEY` | A `CALL` with close > strike, or a `PUT` with close < strike. |
| 4 | `OUT_OF_THE_MONEY` | Anything else. At the money (close = strike) counts here. |

- **Exact decimals.** Strike and close are compared as exact decimals in every binding (`BigDecimal.compareTo`, Python `Decimal`, BigInt maths on the unscaled values in JS and Rust), so `100` equals `100.00` and a close of `1.10000000000000001` is above a strike of `1.1`. A float close is refused: Python raises `ModelValidationError` on a `float` (or any non-`Decimal`), and JS takes a decimal.js `Decimal`, never a `number`.
- **Raw close only.** The parameter is named `rawClose` / `raw_close`: the raw traded close, never an adjusted one. A pure function cannot tell the two apart, so the callers (ledger-service LS-332 and LS-331) pick the raw close.
- **`eventRecorded` is a boolean set by the caller** from stored transactions. There is no event model yet: LM-688 adds the expiry, exercise and assignment transaction types.
- **Direction does not change the state today.** It is a required input so LM-684 reuses `OptionExpiry.classify` for short lots.
- **Pure.** It reads no store, calls no service and reads no clock.
- **Typed input errors.** An unset or invalid `option_type`, `strike` or `expiry_date` raises the binding's input error naming the field (`option_details.strike`, ...): Java `ModelValidationException`, Python and JS `ModelValidationError`, Rust `OptionExpiryError`.
- The state is a language-native enum, not a proto enum: no request or response carries it yet. A service that needs it on the wire adds a proto enum then.

**No trade after expiry.** The transaction validators (Java `TransactionRules.validate`, Python `transaction_rules.validate`, JS `transaction_rules` `validate`, Rust `validate_transaction`) refuse a top-level transaction whose `trade_date` is after its inline security's `option_details.expiry_date`: one violation on `trade_date`, `object_id` the transaction's UUID, message `trade_date is after the option's expiry_date`, code `OPTION_TRADE_AFTER_EXPIRY`. A trade dated `expiry_date` passes. The dates are compared as calendar dates (year, month, day), never as timestamps or JS `Date`s, so no time zone moves the boundary. A link security is not checked (the validators never resolve links; the ledger resolves it first), nor is a security with no `option_details` or a transaction with no `trade_date`.

`test-fixtures/golden/lm-687.json` holds the cases for both rules; all four suites run every case, check the case counts, fail on an unknown state name and fail on a decimal written as a JSON number.

## LM-686: contract multiplier, OptionInput and price source_reference

### One multiplier helper per language; absence is an error

`contractMultiplier(security)` is the only reader of `OptionDetailsProto.multiplier` for maths, with the same rule in every binding: Java `ContractMultiplier.contractMultiplier(SecurityProto)` (`BigDecimal`), Python `contract_multiplier.contract_multiplier` (`Decimal`), JS `contractMultiplier` (`Decimal`, exported from the package index) and Rust `contract_multiplier::contract_multiplier` (`Result<Decimal, Error>`).

- **Not an option** (`isOption` false: no `option_details` and `product_type` not under `OPTION`): exactly 1. Java returns `BigDecimal.ONE`, scale 0, so `x.multiply(ONE)` keeps `x`'s value and scale and every existing cash leg keeps its bytes.
- **An option:** the decimal `option_details.multiplier`, shares per contract (100 for a standard listed contract). The helper passes any positive value through; refusing a non-100 contract stays the validators' job (`OPTION_MULTIPLIER_NOT_100`).
- **Unset** (no `option_details`, or `multiplier` unset or empty): the typed input error (`ModelValidationException`, `ModelValidationError`, Rust `Error::Validation`) with one violation on `option_details.multiplier`, code `OPTION_MULTIPLIER_MISSING`, and the security's id.
- **Zero, negative or undecodable** (owner ruling, LM-686): the same typed error on the same field, code `OPTION_MULTIPLIER_INVALID`. A zero would book a trade with no cash and no warning, so it is never passed through.
- **Never a guessed 100.** There is no catalog default multiplier: an adjusted contract (e.g. after a split) has its own multiplier, and readers never guess a contract term (the same rule as `default_day_count`).

Only `contractMultiplier` callers multiply by the multiplier: the non-bond cash leg (`Transaction.createCashTransaction` in Java and JS: `quantity x price x contractMultiplier(security)`; Python and Rust have no cash leg), `RealizedProfitLoss.ofOption` (Java, for ledger-service LS-327 and LS-328: `(sale - lot) x quantity x contractMultiplier(security)`, so ledger-service never multiplies) and valuation (valuation-service VS-258, through the Rust helper). No other code multiplies by it. This is checked in code review (owner ruling): there is no source-grep test, and valuation-service relies on this ADR.

Example: buying 10 Amazon 265 calls at 1.42 (multiplier 100) settles a cash leg of 10 x 1.42 x 100 = 1,420; selling 4 at 2.00 settles 800; the realised P&L on those 4 is (2.00 - 1.42) x 4 x 100 = 232.

### OptionInput is the only option input type

`ProductInput.option = 16` holds `OptionInput { security = 1; unit_price = 2; }`. `unit_price` is per share of the underlier (1.42, not 142 per contract), like `EquityInput.unit_price`; the multiplier is read from the security and never sent in the input. `MARKET_VALUE = unit_price x quantity x multiplier` (the `measure.proto` comment is the spec). Field numbers 3-19 are saved for VS-257's later optional fields and 20 for `cost_basis`, as on the bond inputs. There is no second option input type: later option families add optional fields to `OptionInput`, not new oneof cases.

### OPTION, every family, is priced at ABSOLUTE (deliberate)

`hierarchy.json` maps the `OPTION` node to `input_type: option` and `default_price_types.OPTION = ABSOLUTE`, and `OPTION` leaves `unpriced`. The entries sit on `OPTION`, not `EQUITY_OPTION`, on purpose (owner ruling, LM-686): every option family (equity, FX, rates, bond, commodity) inherits them through the deepest-node-wins lookup. Only `EQUITY_VANILLA` is active; the other leaves are `planned` with no `ProductTypeProto` value, and step 1's validators refuse index, FX and adjusted options by rule. A later family whose premium is not a price per unit of underlier (an FX option quoted in pips, say) must add its own deeper entry. `catalog/measures.json` puts `OPTION` in `MARKET_VALUE.applies_to` for the same reason, so `measureSupport(MARKET_VALUE, EQUITY_VANILLA)` is `SUPPORTED`; valuation-service computes it from VS-258.

### PriceProto.source_reference: free text, no new sources

`PriceProto.source_reference = 19` is a proto3 `optional string`: where a price came from, e.g. a broker ticket ID or an N-PORT filing accession number. Field 18 stays reserved (LM-673). Unset reads as unset (`hasSourceReference()` false, `HasField` false, `None`), never as `""`; an explicit `""` is set. It adds **no** `PriceSourceProto` value: a hand-entered quote is `QUOTE`, an N-PORT reported value is `EVALUATED`, and `source_reference` says which ticket or filing.

## Consequences

- Wire changes are additive only (`wire-diff.py` rule `lm685`): `SecurityProto.option_details = 208`, `OptionDetailsProto` fields 1-9 and its three enums, `ProductTypeProto.EQUITY_VANILLA = 70` and `FieldViolationProto.code = 4`. Never reuse 208, 70 or `code = 4`; reserve them if they are ever removed.
- Rust consumers that build `FieldViolationProto` with a full struct literal need `code: String::new()` or `..Default::default()`; an exhaustive `match` on `security_proto::NonBondDetails` needs an `OptionDetails` branch.
- Freeze tests that list every `ProductTypeProto` value or active leaf (enum freezes, product class map and baseline, active-leaf counts, the day-count and price-type case lists) now include `EQUITY_VANILLA`.
- Writers must set `underlier_product_type`; a missing one is a clear `OPTION_UNDERLIER_TYPE_MISSING`, not a silent pass.
- Out of scope, for later items: index, FX, adjusted and non-100 options; option pricing (`OPTION` stays unpriced, superseded by LM-686); exercise and assignment.
- LM-686 wire changes are additive only (`wire-diff.py` rule `lm686`): `ProductInput.option = 16`, `OptionInput` fields 1-2 and `PriceProto.source_reference = 19`. Never reuse 16 or 19; reserve them if they are ever removed. Rust consumers with an exhaustive `match` on `product_input::Input` need an `Option` branch.
