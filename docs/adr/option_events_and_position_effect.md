# ADR: Position effect and the option exercise, assignment and expiry types

## Status

Accepted (LM-688; Plan LM-684). Builds on LM-685 (the option contract, [option_contract.md](option_contract.md)) and LM-686 (`contractMultiplier`). Additive only: every existing `TransactionProto` tag and `TransactionTypeProto` value keeps its number and meaning.

## Context

A trade could not say whether it opens or closes a position. So the models could not tell a written (short) option from the sale of a held one, and the ledger had to guess from the lots. There were also no transaction types for an option's end of life: exercise, assignment and expiry. Short-option and option-event work in ledger-service (LS-331) needs both, with the same rules in every language.

## Decision

### `position_effect`, tag 32

`TransactionProto.position_effect = 32` is a new enum, `PositionEffectProto`:

| Value | Meaning |
|---|---|
| `POSITION_EFFECT_UNSPECIFIED = 0` | Today's meaning: open or close follows the lots. Every row from before LM-688 reads as this. |
| `OPEN = 1` | Opens or adds to a lot. The only way to go short, and only on an option. |
| `CLOSE = 2` | Closes an existing lot. Allowed on any security. |

The zero value is not named `UNSPECIFIED`: `settlement_status.proto` already uses that name in the same package. Unset writes no bytes, so pre-LM-688 encodings are unchanged. In Java, `Transaction.getPositionEffect()` returns `null` when unset.

**Quantity is always positive** (Java's `Transaction` refuses zero or less). The transaction type gives the direction; `position_effect` never changes a sign or the cash. A write is `SELL` + `OPEN`; its buy-back is `BUY` + `CLOSE`.

### Option event types 10-12

| Type | Direction | Children |
|---|---|---|
| `OPTION_EXERCISE = 10` | -1: removes a long option | Exactly two: one underlier (non-cash) leg and one cash leg, in either order |
| `OPTION_ASSIGNMENT = 11` | +1: removes a short option | As exercise |
| `OPTION_EXPIRY = 12` | -1 for a long lot (below) | None |

The directions are in Java `TransactionType`, Python `transaction_type.py`, Rust `transaction_type.rs` and JS `transaction_type.ts`.

**The parent closes the option itself**: it is booked on the option security, and there is no option child. Both legs sit directly on the parent. The ledger stores and cancels one level of children only, so a deeper shape would not survive a cancel. Every quantity is positive and each leg's type gives its direction. This is the same parent-plus-cash-leg pattern as a principal paydown and its offset ([principal_paydown_pattern.md](principal_paydown_pattern.md)).

**`OPTION_EXPIRY` scope.** `OPTION_EXPIRY` is only for an in-the-money option left unexercised, or one with no underlier close. Its quantity is positive, like every other type. The -1 in the direction table is for a long lot; for a short lot the ledger takes the side from the lots it closes (LS-331). So `Transaction.getDirectedQuantity()` (and the direction helpers in the other languages) gives the wrong sign for a short-lot expiry. The Javadoc and each language's direction comment say so, and a test in each language pins today's -1 so a later change is deliberate.

### The rules (`TransactionRules.validate`, all four languages)

They sit next to the LM-603 paydown rule and run at every level of `child_transactions`. Each refusal is a `FieldViolationProto`; `requireValid` raises it as `ModelValidationException` (Python `ModelValidationError`, Rust `Error::Validation`, JS `ModelValidationError`), the typed input error, never a state error such as `TransactionProcessingException` ([typed-input-errors.md](typed-input-errors.md)). The messages start with the same constants in every language.

| Case | Field | Message prefix |
|---|---|---|
| Exercise or assignment with no underlier leg | `child_transactions` | `OPTION_EVENT_LEG_MISSING` |
| Exercise or assignment with no cash leg | `child_transactions` | `OPTION_EVENT_LEG_MISSING` |
| A second underlier leg, or a third child | `child_transactions[i]` | `OPTION_EVENT_EXTRA_LEG` |
| Expiry with any child | `child_transactions[i]` for each | `OPTION_EXPIRY_HAS_CHILD` |
| `OPEN` on an inline non-option security | `position_effect` | `POSITION_EFFECT_OPEN_NOT_OPTION` |
| `OPEN` on an inline non-option child leg | `child_transactions[i].position_effect` | `POSITION_EFFECT_OPEN_NOT_OPTION` |
| `CLOSE`, or unset, on anything | none | |

`object_id` is the event's UUID for the shape rules, the transaction's own UUID for a top-level `position_effect`, and the owner of the list for a child's. A second inline-cash leg also gets the existing `SECOND_CASH_CHILD` violation. "Option" is `OptionRules.isOption` from LM-685: `option_details` set or `product_type` under `OPTION`.

**`position_effect` is checked on child legs too** (owner ruling): `OPEN` on an exercise's stock leg is refused just as on a top-level equity trade.

**Linked securities are not checked.** A pure validator cannot fetch a link, so a leg whose security is a link fills whichever slot the inline legs leave open, and `OPEN` on a linked security passes. This matches LM-603. **The service checks a linked security again once it has resolved it.**

**Short refusals are split by what they need.** The models layer refuses `OPEN` on a non-option: that is about the data alone. Selling past zero without `OPEN` needs lot state, so ledger-service enforces it (LS-331), as a typed input error separate from its state errors.

### Option cash

A write or buy-back books its cash child exactly as LM-686 does: quantity x price x `contractMultiplier(security)`. This item adds no multiplier and no cash maths. One call at 1.42 with multiplier 100 gives a `SELL` + `OPEN` cash child of +142 and a `BUY` + `CLOSE` one of -142. The event types have no automatic cash child: the caller supplies the event's cash leg. Java's `createCashTransaction` refuses them with `NO_CASH_CHILD_RULE`, and JS's with its error for a type it has no rule for, as for any such type.

### Measures

`measure.proto` covers a short option under `MARKET_VALUE` and `REALIZED_PROFIT_LOSS` (the `PROFIT_LOSS` comment is frozen by LM-623): quantity and market value are negative; the premium is cash on day one and becomes P&L when the lot closes (buy-back, assignment or expiry).

## Consequences

- Additive only. Unset `position_effect` behaves exactly as today, and every existing test passes unchanged. `scripts/checks/wire-diff.py` allows exactly the LM-688 additions (`test-fixtures/field-changes/lm-688.json`).
- **Ledger coupling (LS-331).** `TaxLotDelta.java` treats every type other than `BUY` as a reduction, so types 10-12 reach that branch today. Booking them against the right lots, and taking a short expiry's side from those lots, is ledger-side work owned by LS-331, not this item.
- Tag 33 is left for LM-690.
- The same rule is written four times. Shared constant names and the same case list in each language's test (`OptionEventRulesTest`, `test_option_event_rules.py`, `option_event_rules_test.rs`, `option_event_rules.test.ts`) make drift fail a test.
- Rollback: before a release, revert. After one, the field and values cannot be removed; mark them `reserved` in a follow-up item. Stored rows using them still decode.
