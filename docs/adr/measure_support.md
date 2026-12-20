# Measure support by product type (LM-521)

## Context

Services such as valuation-service report, for each requested measure, whether
it can be valued for a security's product type, and why not when it cannot.
`catalog/measures.json` already holds the answer in each entry's `applies_to`
and `implemented` fields, but no binding exposed it, so each service would
parse the catalog itself and word the reason its own way.

## Decision

Every binding exposes one status enum, two reason constants and one accessor:

| | Rust | Python | Java | JS/TS |
| --- | --- | --- | --- | --- |
| Module | `wrappers::models::measure_support` | `fintekkers.wrappers.models.security.measure_support` | `common.models.security.MeasureSupport` | package index |
| Status | `MeasureSupport::{Supported, NotImplemented, NotApplicable}` | `MeasureSupport.SUPPORTED` / `NOT_IMPLEMENTED` / `NOT_APPLICABLE` | same names as Python | same names as Python |
| Accessor | `measure_support(measure, product_type)` | `measure_support(measure, product_type)` | `MeasureSupport.of(measure, productType)` | `measureSupport(measure, productType)` |
| Reason | `REASON_NOT_IMPLEMENTED`, `REASON_NOT_APPLICABLE`, `reason()`, `Display` | the constants, `.reason`, `str()` | the constants, `reason()`, `toString()` | the constants, `measureSupportReason()` |

The reason text is exactly `not implemented` and `not applicable`, one
constant per binding. `Display`, `str()` and `toString()` print the constant
for the two non-supported statuses and `supported` for `Supported`.
`reason()` is empty (`None` / `null`) for `Supported`.

### The rule

For a measure and a leaf product type, from the measure's catalog entry:

1. `applies_to` names neither the product type nor one of its ancestors in
   hierarchy.json: **not applicable**. This wins even when the entry is also
   `implemented: false` (the `UNKNOWN_MEASURE` sentinel, with an empty
   `applies_to`, is not applicable to every product type).
2. Otherwise `implemented: false`: **not implemented**.
3. Otherwise: **supported**.

"Covers" is the catalog `_doc` meaning, the one `measures_for_input_type`
already uses: a node such as `BOND` or `CREDIT_BOND` covers every product type
under it. So a measure whose `applies_to` lists `CREDIT_BOND` is applicable to
`CORP_BOND`. Read literally, "CORP_BOND in applies_to" would make almost every
bond measure not applicable, which contradicts the catalog's own definition.

`computed_by` and `depends_on` are ignored. **Supported does not mean
valuation-service computes it**: an input measure such as `DIRECTED_QUANTITY`
(computed by ledger-service) is supported for `CORP_BOND`. Callers that need
"valuation-service computes it" filter on `computed_by` themselves, or use
`measures_for_input_type`.

### Errors

| Case | Rust | Python | Java | JS/TS |
| --- | --- | --- | --- | --- |
| Product type not a leaf of hierarchy.json (e.g. `PRODUCT_TYPE_UNKNOWN`) | `ProductInputError::Validation`, one violation on `product_type` | `ModelValidationError`, same violation | `ModelValidationException`, same violation | `ModelValidationError`, same violation |
| Measure not a `MeasureProto` value (unknown int, `UNRECOGNIZED`, null) | cannot happen | `ModelValidationError` on `measure` | `ModelValidationException` on `measure` | `ModelValidationError` on `measure` |
| A `MeasureProto` value with no catalog entry, or a malformed entry | `ProductInputError::InvalidRegistry` | `InvalidRegistryError` | `IllegalStateException` | `Error` |

A measure missing from the catalog is a gap in the catalog, not bad caller
input, so it is the registry error each binding already uses for a broken
catalog (gRPC `INTERNAL`), never a guessed status. Bad caller input is
`INVALID_ARGUMENT`.

## Consequences

- Additive only: no proto change, no catalog change, and `measures_for_input_type`
  and its deprecated alias keep their signatures and results. The "does
  `applies_to` cover these nodes" check is one private helper per binding,
  shared by both accessors.
- Each binding's test derives the expected status for every catalog entry from
  `ledger-models-protos/catalog/measures.json` and `hierarchy.json`, while the
  binding reads its own bundled copy, so a stale copy fails CI.
- LM-604: `MORTGAGE_BACKED` answers `NOT_APPLICABLE` for `CURRENT_YIELD`,
  `MACAULAY_DURATION`, `PRESENT_VALUE`, `PRESENT_VALUE_CASHFLOWS`,
  `ACCRUED_INTEREST`, `CONVEXITY`, `DIRTY_PRICE`, `MODIFIED_DURATION` and
  `DV01` (was `SUPPORTED`), because their `applies_to` no longer reaches it;
  only `MARKET_VALUE` and `YIELD_TO_MATURITY` stay `SUPPORTED`, the measures
  the MBS cashflow engine computes. `implemented` is per measure, not per
  product, so narrowing `applies_to` is the only lever the catalog schema
  gives; it does not mean those measures are meaningless for an MBS.
