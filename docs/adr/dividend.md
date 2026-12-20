# ADR: Cash dividends (`DividendProto`)

## Status

Accepted (LM-591, filed by Plan LM-558). Protos, comments, the `Dividend`
wrapper in Java, Python, Rust and JS, and round-trip tests only. Storage and
the two `Security` RPCs are the security service's; total-return series are
`Valuation.RunPriceSeries`, served by `Security.GetPriceSeries` (both
planned, not in this repo yet).

## Context

ledger-models could not describe a dividend. Total return on an equity needs
each cash distribution with its dates and amount, and the services had no
shared shape for one, so each would invent its own.

## Decision

A plain record in `fintekkers/models/security/corporate_action/dividend.proto`:

```
enum DividendTypeProto { UNKNOWN_DIVIDEND_TYPE = 0; REGULAR = 1; SPECIAL = 2; }
DividendProto { object_type = 1; version = 2;
                UUIDProto uuid = 5; LocalTimestampProto as_of = 6;
                UUIDProto security_id = 10;
                LocalDateProto ex_date = 11; record_date = 12; pay_date = 13;
                DecimalValueProto amount = 14;
                SecurityProto settlement_currency = 15;   // is_link = true
                DividendTypeProto dividend_type = 16; }
```

The proto comments are the spec. In short:

- **`amount`** is gross (before withholding), per pre-split share as of
  `ex_date`, in `settlement_currency`. "Pre-split" means per share
  outstanding on `ex_date`: a split after `ex_date` never restates it. It is
  never split- or currency-adjusted.
- **`pay_date`** unset means unknown (not yet announced), never a default
  date. `record_date` unset means unknown too.
- **`dividend_type`** is `REGULAR` or `SPECIAL`. `UNKNOWN_DIVIDEND_TYPE` is
  the proto default and is never written.
- **`as_of`** is knowledge time: when we learned this version of the record.
  It is never an effective date. On a create request a record's own `as_of`
  wins over the request's (see `corporate_action_requests.md`).
- **`settlement_currency`** is a cash security link, as
  `SecurityProto.settlement_currency` (`docs/adr/is_link_pattern.md`).
- Required: `security_id`, `ex_date`, `amount`, `settlement_currency` and a
  known `dividend_type`.

### Units and absent values

Absent means unknown, never 0. A wrapper getter for an optional field returns
empty (`Optional.empty()`, `None`, `undefined`); a getter for a required
field that is unset raises the typed input error naming the field
(`InvalidFieldException`, `ModelValidationError`, `Error::Validation`,
`ModelValidationError` in JS). Decimals keep their scale: `1.50` stays
`1.50`.

### No maths in ledger-models

The wrappers hold getters and serialization only. Raw prices stay as traded
(`ABSOLUTE`, `MARKET` with `CLOSE`). Total-return and split-adjusted series
are computed only in `Valuation.RunPriceSeries` and served only by
`Security.GetPriceSeries`, so the rule lives in one place.
`lm591-proto-comments.sh` fails if a wrapper file names such maths.

## Alternatives rejected

- **A `CorporateActionProto` envelope** with a type enum and optional
  dividend and split fields. Without `oneof` the type and the payload can
  disagree, which needs a validator in four languages. Separate typed records
  cannot carry the wrong fields.
- **A dividend `TransactionTypeProto`.** A dividend is reference data about
  the security, not a ledger transaction of one portfolio; cash postings
  belong to the ledger service.

## Consequences

- Additive only: new file, new messages, `ObjectTypeProto` 18. No existing
  field or value changed (`wire-diff.py`, rule `lm591`).
- Return of capital and spin-offs are not modelled yet. Each is a new record
  and one more repeated field on the corporate-action requests.
- Validation rules beyond required fields (for example `ex_date` on or before
  `pay_date`) are deferred to a models validator.
