# ADR: Value one security (`Security.GetValuation`)

## Status

Accepted (LM-704). Protos, comments, type registration and tests only.
ledger-service serves the call under LS-341.

## Context

Today only positions are valued with full inputs. For a position,
ledger-service gathers an option's rate curve, dividends and underlier price
and sends them to `Valuation.RunValuation` (LS-330). A client that wants the
greeks of an option nobody holds, such as an option's own page (US-472), has
no call to ask for them.

`Valuation.RunValuation` is stateless: the caller sends every input. So the
call that gathers stored inputs for one security belongs on a stateful
service. `Security.GetPriceSeries` (LM-592, [`price_series.md`](price_series.md))
is the precedent: Security gathers the stored data and Valuation does the
maths.

## Decision

One unary RPC on `Security`, with two thin wrapper messages in
`fintekkers/requests/security/`:

```
rpc GetValuation (SecurityValuationRequestProto) returns (SecurityValuationResponseProto);

SecurityValuationRequestProto  { object_type = 1; version = 2;
                                 UUIDProto security_id = 10;
                                 LocalTimestampProto asof_datetime = 11;
                                 repeated MeasureProto measures = 12; }
SecurityValuationResponseProto { object_type = 1; version = 2;
                                 ValuationResponseProto valuation = 10;
                                 PriceProto security_price = 11;
                                 PriceProto underlier_price = 12; }
```

`ObjectTypeProto` gains `OBJECT_TYPE_SECURITY_VALUATION_REQUEST = 147` and
`OBJECT_TYPE_SECURITY_VALUATION_RESPONSE = 148`. Both messages are registered
for `object_type` stamping in Java, Python, Rust and JS.

The proto comments are the spec. In short:

- **Errors.** `INVALID_ARGUMENT` when `security_id` or `asof_datetime` is
  unset, or `measures` is empty or contains `UNKNOWN_MEASURE`. `NOT_FOUND`
  when the security is unknown. A missing or too-old stored price is not an
  error: the call returns `OK`.
- **Absent prices.** `security_price` is unset when the security has no
  stored price at or before `asof_datetime`, or that price is too old.
  `underlier_price` is unset on the same rules, and is always unset (with no
  warning) for a security with no underlier. Each unset price is named by a
  warning in `valuation.summary.warnings`.
- **Missing measures.** A measure that cannot be computed is left out of
  `valuation.measure_results` and named by a warning. It is never returned
  as 0.
- **Price dates.** `security_price.as_of` and `underlier_price.as_of` are the
  dates of the stored prices used. `valuation.option_inputs_used.price_date`
  keeps its own meaning, defined on `OptionInputsUsedProto.price_date`.
- **Links.** Each returned price's `security` is a link (`is_link = true`,
  uuid only), never the full security. The caller already knows the
  security, and the payload stays small.
- **Echo.** `valuation.valuation_request` is unset. The caller's request is
  the `SecurityValuationRequestProto` it sent, and the internal
  `ValuationRequestProto` would carry a full security inside its position.

### `asof_datetime` is one field

`asof_datetime` is both the valuation date-time and the knowledge time for
the stored inputs: only prices and market data with an `as_of` at or before
it are used. It has the same name and meaning as
`ValuationRequestProto.asof_datetime`. It is not
`PriceSeriesRequestProto.as_of`, which is a knowledge time only. A later
need to separate the two adds a new field. It never changes this one.

### The age limit belongs to ledger-service

The contract promises only that a too-old price is absent and named by a
warning. ledger-service (LS-341) sets how old is too old, and it may differ
by product. Clients read the outcome from the warning, not from a number in
this contract.

## Alternatives considered

- **Extend `ValuationResponseProto` and return it directly.** One response
  shape for every valuation. Rejected: stateless `Valuation.RunValuation`
  has no stored prices, so the new fields would always be unset there. Their
  meaning would then depend on which call returned them. The wrapper keeps
  `ValuationResponseProto` unchanged.
- **A batch stream for many securities.** An option chain could get all its
  greeks in one call. Rejected for now: it goes past one security, and adds
  rules for ordering and per-item errors that no client needs yet. A batch
  call can be added next to this one later without a break.

## Consequences

- Additive on the wire. No existing field, number, enum value or RPC
  changes. `wire-diff.py` rule `lm704` allows exactly the new keys.
- Clients read measures one level down, at `valuation.measure_results`.
- The two named price fields fit one underlier. A product with several
  underliers would need another field. That is additive.
- A Rust (tonic) type that implements `security_server::Security` must add
  `get_valuation`. Returning `Status::unimplemented` is enough until it
  serves the call.
- No wrapper method is added in any language. Clients use the generated
  stubs.
