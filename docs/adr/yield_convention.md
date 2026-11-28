# ADR: yield_convention — COMPOUNDED or STREET yield in a bond's final coupon period

## Status

Accepted (LM-522). Additive and contract only: a new `YieldConventionProto` (`COMPOUNDED = 0`, `STREET = 1`) and `BondInput.yield_convention = 3`, both in `product_inputs.proto`. Every existing field, number and enum value is unchanged. The `lm522` rule in `scripts/checks/wire-diff.py` allows exactly these additions (from `test-fixtures/field-changes/lm-522.json`). valuation-service does the maths in VS-177; no ledger-models binding or wrapper computes a yield, duration or DV01.

## Context

Valuation always compounds a bond's yield at its coupon frequency (`MeasureProto` `YIELD_TO_MATURITY`), even in the final coupon period. The market quotes many corporate bonds in that period with a simple money-market yield, so for bonds close to maturity our yield, durations and DV01 differ from what traders see. A client could not ask for the street figure.

## Decision

### One enum field on BondInput, implicit presence

```proto
// product_inputs.proto
enum YieldConventionProto {
  COMPOUNDED = 0;
  STREET = 1;
}
// BondInput
YieldConventionProto yield_convention = 3;
```

- **Per product, not per request.** The yield convention is a calculation choice for one bond, like `TipsInput.assumed_inflation_rate`, not a request-wide setting like `ValuationRequestProto.settlement_convention`. So it sits on `BondInput`. `TipsInput`, `FrnInput`, `MbsInput` and the unit-priced inputs do not carry it. The enum lives in `product_inputs.proto` beside the field, because `valuation_request.proto` imports `product_inputs.proto` and not the other way round.
- **Default is today.** `COMPOUNDED` is value 0, so a `BondInput` without the field reads COMPOUNDED in every binding and is valued exactly as before. Request bytes written by v1.1.62 decode as COMPOUNDED (`test-fixtures/wire/lm-509-request-v1.1.62.hex`, which carries a `BondInput`).
- **Implicit presence.** Unset and an explicit COMPOUNDED are the same on the wire. Nothing needs to tell them apart.
- **The comment is the spec.** The `BondInput.yield_convention` comment states the formula, when STREET applies and the day basis. The `STREET` enum value repeats the citation and says that the existing "Street/SIFMA stub convention" (`w = DSC/E`) in `measure.proto` is COMPOUNDED, not STREET.

### The STREET rule (owner ruling, 28 Nov 2026)

STREET applies only to a fixed-coupon `CORP_BOND` or `AGENCY` bond with exactly one cash flow left:

```
y = (redemption + final coupon) / dirty price − 1, annualised as 360 / days to maturity
```

- **Source.** MSRB Rule G-33(b)(ii)(B)(2), the public regulator formula for a security with one coupon period or less to redemption: `Y = [(RV + R/M) − (P + AI)] ÷ (P + AI) × (M × E ÷ DSR)`.
- **Day basis.** Owner's stated convention, not inferred from vendor output: days to redemption (`DSR`) are actual days from the effective settlement date (`settlement_convention`, LM-509) to maturity, and the year (`M × E`) is 360. So `M × E ÷ DSR = 360 ÷ actual days`. This matches the street convention used by Bloomberg and iFAST.
- **Dirty price** is `BondInput.clean_price` plus accrued interest on the bond's day count (LM-516).
- **Check:** AAPL, redemption 100, final coupon 1.675, dirty price 100.75922, 70 days: `(101.675 ÷ 100.75922 − 1) × 360 ÷ 70 = 4.674%`.
- `ProductTypeProto` has no `AGENCY` value yet. It is named so an agency product type added later gets STREET without a spec change.

### Applicability (BondInput only)

| `security.product_type` | With `STREET` |
| --- | --- |
| `CORP_BOND` (and `AGENCY`), fixed coupon, one cash flow left | STREET |
| `CORP_BOND` / `AGENCY` with more than one cash flow left, or a coupon that is not fixed | COMPOUNDED |
| Treasuries: `TBILL`, `TREASURY_NOTE`, `TREASURY_BOND` | COMPOUNDED |
| Every other product type valued through `BondInput` (e.g. `SOVEREIGN_BOND`, `MUNI_BOND`) | COMPOUNDED |

Treasuries stay COMPOUNDED by ruling. 31 CFR 356 Appendix B has no final-period rule for notes or bonds (its only simple yield, VI.D.1, is for bills), and SIFMA's *Standard Securities Calculation Methods* is a paid publication that cannot be quoted. No Treasury final-period rule is added. Munis, sovereigns and others can be added later, each with its own sourced basis.

Durations and DV01 follow the yield actually used. Accrued interest and `clean_price` do not change. A fallback raises no error.

## Alternatives

- **A request-wide field on `ValuationRequestProto`.** The first draft of LM-522 (never released). Rejected by the owner: the convention belongs to one bond's calculation, and a request field would need a list of products that ignore it.
- **Echo the applied convention in `ValuationResponseProto`.** Lets a client see that STREET fell back to COMPOUNDED, but widens the contract and makes VS-177 fill a second field. It can be added later without a break.
- **An `optional` field with explicit presence.** Tells "unset" from "explicitly COMPOUNDED", but adds `has`/`clear` and `Option` handling in every binding for no current need.

## Consequences

- **Silent fallback.** A STREET request that falls back to COMPOUNDED (a Treasury, a bond with two cash flows left) gives a response that looks the same as a COMPOUNDED one; the client cannot tell which yield it got. VS-177 must not invent its own signal; a response echo is the follow-up if one is needed.
- Consumers need no change. A service raises its ledger-models minimum only when its code reads `yield_convention`. Rust code that builds `BondInput` with a struct literal and no `..Default::default()` must add `yield_convention` when it raises its minimum, as with `cost_basis` (LM-364).
- Never reuse `BondInput` number 3 or the enum numbers. If they are removed, reserve them as LM-514 did.
