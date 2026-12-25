# ADR: Position effect and the option exercise, assignment and expiry types

## Status

Accepted (LM-688; Plan LM-684). Tag 33 and the Pub 550 premium rule added by LM-690. Builds on LM-685 (the option contract, [option_contract.md](option_contract.md)) and LM-686 (`contractMultiplier`). Additive only: every existing `TransactionProto` tag and `TransactionTypeProto` value keeps its number and meaning.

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

### Premium on exercise and assignment (Pub 550), tag 33 (LM-690)

IRS Pub 550 moves an option's premium into the stock's cost or proceeds when the option is exercised or assigned. `TransactionProto.premium_basis_adjustment = 33` (a `DecimalValueProto`) carries it on the **stock leg** of an `OPTION_EXERCISE` or `OPTION_ASSIGNMENT`, signed, in the price's currency:

> cost (`BUY`) or proceeds (`SELL`) = strike x shares + `premium_basis_adjustment`

The sign comes from the option kind: a **call gives +premium, a put gives -premium**. With one contract, multiplier 100:

| Case | Event | Stock leg | Cash leg | Adjustment | Cost or proceeds |
|---|---|---|---|---|---|
| Long call bought at 2.00, strike 100 (metric 1) | `OPTION_EXERCISE` | `BUY` 100 at 100 | -10,000 | +200 | cost 10,200 |
| Long put bought at 2.00, strike 100 (metric 2) | `OPTION_EXERCISE` | `SELL` 100 at 100 | +10,000 | -200 | proceeds 9,800 |
| 265 call written at 1.42 (metric 3) | `OPTION_ASSIGNMENT` | `SELL` 100 at 265 | +26,500 | +142 | proceeds 26,642 |
| 200 put written at 3.00 (metric 4) | `OPTION_ASSIGNMENT` | `BUY` 100 at 200 | -20,000 | -300 | cost 19,700 |

**One rule function per language.** Java `PremiumBasisAdjustment` and JS `premium_basis_adjustment.ts` hold the rule: `allocatePremium(total, contracts)` and `premiumBasisAdjustment(isCall, lotPremium, lotContracts, closedBefore, closing)`. The builders, Java `ExerciseChildren.buildExerciseChildren` and JS `buildExerciseChildren`, call it and do no premium maths; no service copies it. Python and Rust build no children: they only validate tag 33.

**Partial events and the remainder.** The lot's premium is shared per contract, each share truncated to cents, and the remainder goes on the **last** contract: 425.00 over 3 contracts is 141.66, 141.66, 141.68. Contracts close in order, so an event gets the sum of the shares of the contracts it closes. Assigning 2 of 3 calls written at 1.42 (426.00 for the lot) gives +284; with 425.00, closing 2 then 1 gives 283.32 then 141.68, which sum to 425.00.

**The premium is an input because services own the lots.** The service passes the opening lot's premium in dollars (price x multiplier x contracts), the contracts the lot opened with, and `closedBefore`: the number of the lot's contracts closed **before** this event. The total over the lot is always right. If an earlier close is cancelled or the closes are booked in another order, the remainder cent can move to a different event (owner ruling: accepted).

**The legs.** The parent is built with the public `Transaction(TransactionProto)` constructor (JS `new Transaction(proto)`), with no children; `createCashTransaction` still refuses the event types. `buildExerciseChildren` then adds, directly on the parent and in this order, the stock leg (the underlying at the strike, quantity = contracts x multiplier; `BUY` for an exercised call or an assigned put, `SELL` for an exercised put or an assigned call) and the cash leg (strike x shares, `WITHDRAWAL` for a `BUY`, `DEPOSIT` for a `SELL`, built by the same `addCashChild` path as every cash child). The stock leg has no children and no `position_effect`. It returns the parent, which passes `TransactionRules.validate`.

**The option leg's own gain is zero.** The parent closes the option, and its premium is all in the stock leg's adjustment. **Fees stay a separate `FEE`** transaction; they are never part of `premium_basis_adjustment`.

**Validation (all four languages).** Tag 33 is required on the underlier (inline non-cash) leg of an exercise or assignment, zero allowed; missing gives a violation on `child_transactions[i].premium_basis_adjustment` (`missing premium_basis_adjustment`). It is refused everywhere else: the cash leg, any other child and every top-level transaction (`premium_basis_adjustment is only allowed on an option event's underlier leg`). A leg whose security is a link is not checked. Rows from before LM-690 read as unset.

### Measures

`measure.proto` covers a short option under `MARKET_VALUE` and `REALIZED_PROFIT_LOSS` (the `PROFIT_LOSS` comment is frozen by LM-623): quantity and market value are negative; the premium is cash on day one and becomes P&L when the lot closes (buy-back, assignment or expiry).

## Consequences

- Additive only. Unset `position_effect` behaves exactly as today, and every existing test passes unchanged. `scripts/checks/wire-diff.py` allows exactly the LM-688 additions (`test-fixtures/field-changes/lm-688.json`).
- **Ledger coupling (LS-331).** `TaxLotDelta.java` treats every type other than `BUY` as a reduction, so types 10-12 reach that branch today. Booking them against the right lots, and taking a short expiry's side from those lots, is ledger-side work owned by LS-331, not this item.
- Tag 33 is `premium_basis_adjustment` (LM-690, above). `scripts/checks/wire-diff.py` allows exactly that addition (`test-fixtures/field-changes/lm-690.json`).
- The same rule is written four times. Shared constant names and the same case list in each language's test (`OptionEventRulesTest`, `test_option_event_rules.py`, `option_event_rules_test.rs`, `option_event_rules.test.ts`) make drift fail a test.
- Rollback: before a release, revert. After one, the field and values cannot be removed; mark them `reserved` in a follow-up item. Stored rows using them still decode.
