# ADR: yield_convention — COMPOUNDED or STREET yield in a bond's final coupon period

## Status

Accepted (LM-522), moved by LM-527 (owner ruling, 28 Nov 2026). The field is `BondInput.yield_convention = 30` in `product_inputs.proto`, of type `YieldConventionProto` (`COMPOUNDED = 0`, `STREET = 1`). The enum moved into `product_inputs.proto` with it; its package, full name (`fintekkers.requests.valuation.YieldConventionProto`), values and semantics are unchanged. `ValuationRequestProto.yield_convention = 90`, where LM-522 first put the field (released in 1.1.71), is removed, and `ValuationRequestProto` reserves 90 and the name `yield_convention`. The `lm522` rule in `scripts/checks/wire-diff.py` allows exactly this move (from `test-fixtures/field-changes/lm-522.json`). valuation-service does the maths in VS-177; no ledger-models binding or wrapper computes a yield, duration or DV01.

## Context

Valuation always compounds a bond's yield at its coupon frequency (`MeasureProto` `YIELD_TO_MATURITY`), even in the final coupon period. The market quotes many corporate bonds in that period with a simple money-market yield, so for bonds close to maturity our yield, durations and DV01 differ from what traders see. A client could not ask for the street figure.

LM-522 added the option to `ValuationRequestProto`, as a request-wide setting. The owner ruled on 28 Nov 2026 that it belongs on `BondInput`: the yield convention is a per-product calculation choice, like `TipsInput.assumed_inflation_rate`, not a request-wide setting like `settlement_convention`. No consumer read the request field: valuation-service's only user, VS-177, had not started.

## Decision

### One enum field on BondInput, implicit presence

```proto
// product_inputs.proto
enum YieldConventionProto {
  COMPOUNDED = 0;
  STREET = 1;
}
// BondInput
YieldConventionProto yield_convention = 30;
```

- **On `BondInput` only.** `TipsInput`, `FrnInput` and `MbsInput` do not carry the field. `BondInput` uses tags 1, 2, 10 and 20; 30 was never used in `BondInput`.
- **The enum lives beside its only user.** `valuation_request.proto` imports `product_inputs.proto`, so the enum cannot stay in `valuation_request.proto` without an import cycle. It keeps package `fintekkers.requests.valuation`, so its full name is unchanged.
- **No name collision.** Proto3 enum values share the package scope. Nothing else in `fintekkers.requests.valuation` is named `COMPOUNDED` or `STREET`.
- **Default is today.** `COMPOUNDED` is value 0, so a `BondInput` without the field reads COMPOUNDED in every binding and is valued exactly as before. Request bytes written by v1.1.62 decode with `product_input.bond.yield_convention` COMPOUNDED (`test-fixtures/wire/lm-509-request-v1.1.62.hex`).
- **Implicit presence.** Unset and an explicit COMPOUNDED are the same on the wire. Nothing needs to tell them apart.
- **The comment is the spec.** The `BondInput.yield_convention` comment states the formula, when STREET applies and the day basis. The `STREET` enum value repeats the citation and says that the existing "Street/SIFMA stub convention" (`w = DSC/E`) in `measure.proto` is COMPOUNDED, not STREET.

### The STREET rule (owner ruling, 28 Nov 2026)

STREET applies only to CORP_BOND and AGENCY bonds with one cash flow left (a fixed coupon, with redemption plus the final coupon still to pay):

```
y = (redemption + final coupon) / dirty price − 1, annualised as 360 / days to maturity
```

- **Source.** MSRB Rule G-33(b)(ii)(B)(2), the public regulator formula for a security with one coupon period or less to redemption: `Y = [(RV + R/M) − (P + AI)] ÷ (P + AI) × (M × E ÷ DSR)`.
- **Day basis: actual days / 360.** Owner's stated convention, not inferred from vendor output: days to redemption (`DSR`) are actual days from the effective settlement date (`ValuationRequestProto.settlement_convention`, LM-509) to maturity, and the year (`M × E`) is 360. So `M × E ÷ DSR = 360 ÷ actual days`. This matches the street convention used by Bloomberg and iFAST.
- **Dirty price** is `BondInput.clean_price` plus accrued interest on the bond's day count (LM-516).
- **Check:** AAPL, redemption 100, final coupon 1.675, dirty price 100.75922, 70 days: `(101.675 ÷ 100.75922 − 1) × 360 ÷ 70 = 4.674%`.
- `ProductTypeProto` has no `AGENCY` value yet. It is named so an agency product type added later gets STREET without a spec change.

### Applicability

Other bond types ignore it.

| `BondInput.security.product_type` | With `STREET` |
| --- | --- |
| `CORP_BOND` (and `AGENCY`), fixed coupon, one cash flow left | STREET |
| `CORP_BOND` / `AGENCY` with more than one cash flow left, or a coupon that is not fixed | COMPOUNDED |
| Treasuries: `TBILL`, `TREASURY_NOTE`, `TREASURY_BOND`, `TIPS`, `TREASURY_FRN`, `STRIPS` | COMPOUNDED |
| Every other bond (`SOVEREIGN_BOND`, `MUNI_BOND`, `MORTGAGE_BACKED`) | COMPOUNDED |

Treasuries stay COMPOUNDED by ruling. 31 CFR 356 Appendix B has no final-period rule for notes or bonds (its only simple yield, VI.D.1, is for bills), and SIFMA's *Standard Securities Calculation Methods* is a paid publication that cannot be quoted. No Treasury final-period rule is added. Munis, sovereigns and others can be added later, each with its own sourced basis.

Durations and DV01 follow the yield actually used. Accrued interest and `clean_price` do not change. A fallback raises no error.

## Alternatives

- **Keep the field on `ValuationRequestProto` (LM-522).** Rejected by owner ruling (28 Nov 2026): the convention is a per-product choice, and one request-wide value cannot differ by bond.
- **Deprecate tag 90 first, remove it later.** Leaves two places for one setting, which would need a precedence rule, and protects no consumer: none read tag 90.
- **A separate `yield_convention.proto` for the enum.** Adds a file to every generator for an enum with one user.
- **Echo the applied convention in `ValuationResponseProto`.** Lets a client see that STREET fell back to COMPOUNDED, but widens the contract and makes VS-177 fill a second field. It can be added later without a break.
- **An `optional` field with explicit presence.** Tells "unset" from "explicitly COMPOUNDED", but adds `has`/`clear` and `Option` handling in every binding for no current need.

## Consequences

- **Silent fallback.** A STREET bond that falls back to COMPOUNDED (a Treasury, a bond with two cash flows left) gives a response that looks the same as a COMPOUNDED one; the client cannot tell which yield it got. VS-177 must not invent its own signal; a response echo is the follow-up if one is needed.

### Migration from 1.1.71 (LM-527)

- **Wire break on tag 90.** `ValuationRequestProto` reserves 90 and the name `yield_convention`. A sender still writing tag 90 has it dropped as an unknown field; it never reaches `BondInput`. Set `product_input.bond.yield_convention` instead. Approved as a breaking change by the owner ruling of 28 Nov 2026; no consumer read the field.
- **Python and JS import the enum from its new module.** `YieldConventionProto` is in `fintekkers.requests.valuation.product_inputs_pb2` (Python) and `fintekkers/requests/valuation/product_inputs_pb` (JS), no longer in `valuation_request_pb2` / `valuation_request_pb`.
- **Java and Rust type paths are unchanged.** Java `fintekkers.requests.valuation.YieldConventionProto` (`java_multiple_files`) and Rust `fintekkers::requests::valuation::YieldConventionProto` are where they were.
- **Rust struct literals.** Rust code that builds `BondInput` with a struct literal and no `..Default::default()` must add `yield_convention` when it raises its ledger-models minimum, as with `settlement_convention` (LM-509). Code that builds `ValuationRequestProto` that way must drop `yield_convention`.
- A service raises its ledger-models minimum only when its code reads `BondInput.yield_convention`.
- Never reuse `ValuationRequestProto` number 90 or the name `yield_convention`, `BondInput` number 30, or the enum numbers. If `BondInput.yield_convention` is removed, reserve 30 and the name as LM-514 did.
