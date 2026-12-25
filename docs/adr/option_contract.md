# ADR: Listed equity option contract (OptionDetailsProto, EQUITY_VANILLA)

## Status

Accepted (LM-685). Step 1 of listed options: listed US single-name and ETF options only.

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

`OPTION` stays in `valuation_input_types.unpriced` and `EQUITY_VANILLA` has no `default_price_types` or `default_day_count` entry: pricing options is out of scope here, so valuation still refuses them with its typed error. `catalog/fields.json` maps `EQUITY_VANILLA` to the generic `Security` product class, which is what the Java wrapper returns for it.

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

## Consequences

- Wire changes are additive only (`wire-diff.py` rule `lm685`): `SecurityProto.option_details = 208`, `OptionDetailsProto` fields 1-9 and its three enums, `ProductTypeProto.EQUITY_VANILLA = 70` and `FieldViolationProto.code = 4`. Never reuse 208, 70 or `code = 4`; reserve them if they are ever removed.
- Rust consumers that build `FieldViolationProto` with a full struct literal need `code: String::new()` or `..Default::default()`; an exhaustive `match` on `security_proto::NonBondDetails` needs an `OptionDetails` branch.
- Freeze tests that list every `ProductTypeProto` value or active leaf (enum freezes, product class map and baseline, active-leaf counts, the day-count and price-type case lists) now include `EQUITY_VANILLA`.
- Writers must set `underlier_product_type`; a missing one is a clear `OPTION_UNDERLIER_TYPE_MISSING`, not a silent pass.
- Out of scope, for later items: index, FX, adjusted and non-100 options; option pricing (`OPTION` stays unpriced); exercise and assignment.
