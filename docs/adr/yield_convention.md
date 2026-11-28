# ADR: yield_convention — COMPOUNDED or STREET yield in a bond's final coupon period

## Status

Accepted (LM-522). Additive and contract only: a new `YieldConventionProto` (`COMPOUNDED = 0`, `STREET = 1`) and `ValuationRequestProto.yield_convention = 90`, both in `valuation_request.proto`. Every existing field, number and enum value is unchanged. The `lm522` rule in `scripts/checks/wire-diff.py` allows exactly these additions (from `test-fixtures/field-changes/lm-522.json`). valuation-service does the maths in VS-177; no ledger-models binding or wrapper computes a yield, duration or DV01.

## Context

Valuation always compounds a bond's yield at its coupon frequency (`MeasureProto` `YIELD_TO_MATURITY`), even in the final coupon period. The market quotes many corporate bonds in that period with a simple money-market yield, so for bonds close to maturity our yield, durations and DV01 differ from what traders see. A client could not ask for the street figure.

## Decision

### One enum field on ValuationRequestProto, implicit presence

```proto
// valuation_request.proto
enum YieldConventionProto {
  COMPOUNDED = 0;
  STREET = 1;
}
// ValuationRequestProto
YieldConventionProto yield_convention = 90;
```

- **One field on the request.** The option is one field on `ValuationRequestProto`, beside `settlement_convention` (80). There is no product-specific RPC or top-level message. Products it does not apply to ignore it. Field 90 was unused; the reserved numbers are 20, 22, 24 and 25.
- **No name collision.** Proto3 enum values share the package scope. Nothing else in `fintekkers.requests.valuation` is named `COMPOUNDED` or `STREET`.
- **Default is today.** `COMPOUNDED` is value 0, so a request without the field reads COMPOUNDED in every binding and is valued exactly as before. Request bytes written by v1.1.62 decode as COMPOUNDED (`test-fixtures/wire/lm-509-request-v1.1.62.hex`).
- **Implicit presence.** Unset and an explicit COMPOUNDED are the same on the wire. Nothing needs to tell them apart.
- **The comment is the spec.** The `ValuationRequestProto.yield_convention` comment states the formula, when STREET applies and the day basis. The `STREET` enum value repeats the citation and says that the existing "Street/SIFMA stub convention" (`w = DSC/E`) in `measure.proto` is COMPOUNDED, not STREET.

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

### Applicability

| `security.product_type` | With `STREET` |
| --- | --- |
| `CORP_BOND` (and `AGENCY`), fixed coupon, one cash flow left | STREET |
| `CORP_BOND` / `AGENCY` with more than one cash flow left, or a coupon that is not fixed | COMPOUNDED |
| Treasuries: `TBILL`, `TREASURY_NOTE`, `TREASURY_BOND`, `TIPS`, `TREASURY_FRN`, `STRIPS` | COMPOUNDED |
| Every other bond (`SOVEREIGN_BOND`, `MUNI_BOND`, `MORTGAGE_BACKED`) | COMPOUNDED |
| Every non-bond product | Ignores the field |

Treasuries stay COMPOUNDED by ruling. 31 CFR 356 Appendix B has no final-period rule for notes or bonds (its only simple yield, VI.D.1, is for bills), and SIFMA's *Standard Securities Calculation Methods* is a paid publication that cannot be quoted. No Treasury final-period rule is added. Munis, sovereigns and others can be added later, each with its own sourced basis.

Durations and DV01 follow the yield actually used. Accrued interest and `clean_price` do not change. A fallback raises no error.

## Alternatives

- **A field on `BondInput`.** It would scope the option to bond inputs. Not chosen: the approved plan and the item put the option on `ValuationRequestProto`, with non-bond products ignoring it. `BondInput` also carries Treasuries, so it would still need the product-type rule.
- **Echo the applied convention in `ValuationResponseProto`.** Lets a client see that STREET fell back to COMPOUNDED, but widens the contract and makes VS-177 fill a second field. It can be added later without a break.
- **An `optional` field with explicit presence.** Tells "unset" from "explicitly COMPOUNDED", but adds `has`/`clear` and `Option` handling in every binding for no current need.

## Consequences

- **Silent fallback.** A STREET request that falls back to COMPOUNDED (a Treasury, a bond with two cash flows left) gives a response that looks the same as a COMPOUNDED one; the client cannot tell which yield it got. VS-177 must not invent its own signal; a response echo is the follow-up if one is needed.
- Consumers need no change. A service raises its ledger-models minimum only when its code reads `yield_convention`. Rust code that builds `ValuationRequestProto` with a struct literal and no `..Default::default()` must add `yield_convention` when it raises its minimum, as with `settlement_convention` (LM-509).
- Never reuse `ValuationRequestProto` number 90 or the enum numbers. If they are removed, reserve them as LM-514 did.
