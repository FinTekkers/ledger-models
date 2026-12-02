#!/usr/bin/env bash
# LM-536: the proto comments are the spec for ADJUSTED_COST_BASIS on TBILL,
# STRIPS, SOFR / FED_FUNDS FRNs and equities. Fails when:
#   - measure.proto: the ADJUSTED_COST_BASIS comment (only that block) no
#     longer cites §1283(b)(2) and §1286, or its equity rule no longer reads
#     UNADJUSTED_COST_BASIS from position_input without CostBasisInput or the
#     elections; or "Other indices (e.g. SOFR): not defined yet" is back
#     anywhere in measure.proto or in any of the 5 catalog copies;
#   - amortisation_elections.proto: the comment on the
#     short_term_discount_accrual = 13 line itself no longer says unset means
#     RATABLE;
#   - product_inputs.proto, ReferenceRateFixingProto: the rate comment no
#     longer states the FED_FUNDS percent unit, bill_maturity_date or
#     bill_issue_date no longer says "Unset for SOFR and FED_FUNDS", or a
#     T_BILL_13_WEEK sentence changed (guardrail 1).
# Usage: lm536-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
protos="$root/ledger-models-protos"
measure="$protos/fintekkers/models/position/measure.proto"
elections="$protos/fintekkers/models/portfolio/amortisation_elections.proto"
inputs="$protos/fintekkers/requests/valuation/product_inputs.proto"
catalogs=(
  "$protos/catalog/measures.json"
  "$root/ledger-models-java/src/main/resources/catalog/measures.json"
  "$root/ledger-models-javascript/catalog/measures.json"
  "$root/ledger-models-python/fintekkers/catalog/measures.json"
  "$root/ledger-models-rust/catalog/measures.json"
)
fail=0
removed='Other indices (e.g. SOFR): not defined yet'

# above <file> <declaration regex> [message]: the `//` lines directly above
# the line declaring it (inside `message`, when given), joined into one line
# with the markers dropped, so a sentence may wrap.
above() {
  awk -v decl="$2" -v msg="${3:-}" '
    msg != "" && $0 ~ "^message " msg " \\{" { inside = 1; next }
    msg != "" && inside && /^\}/ { inside = 0 }
    msg != "" && !inside { next }
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

problem() { echo "lm536-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

acb="$(above "$measure" 'ADJUSTED_COST_BASIS = ')" || problem "measure.proto has no ADJUSTED_COST_BASIS"
need "$acb" '§1283(b)(2)' 'the ADJUSTED_COST_BASIS comment no longer cites §1283(b)(2)'
need "$acb" '§1286' 'the ADJUSTED_COST_BASIS comment no longer cites §1286'
equity="$(sed -nE 's/.*(Equities \(COMMON_STOCK.*)No lots:.*/\1/p' <<<"$acb")"
need "$equity" 'AdjustedCostBasis = UNADJUSTED_COST_BASIS, read from ValuationRequestProto.position_input' \
  'the equity rule no longer reads UNADJUSTED_COST_BASIS from position_input'
need "$equity" 'CostBasisInput and the elections are not read for equities' \
  'the equity rule no longer says CostBasisInput and the elections are not read'

if grep -qF -- "$removed" "$measure"; then problem "measure.proto states \"$removed\" again"; fi
for c in "${catalogs[@]}"; do
  if grep -qiF -- "$removed" "$c"; then problem "${c#"$root"/} states \"$removed\" again"; fi
done

# Only the comment on field 13's own line, never the enum's.
f13="$(grep -E '^[[:space:]]*MarketDiscountAccrualMethodProto short_term_discount_accrual = 13;' "$elections" | sed -nE 's#^[^/]*//##p' || true)"
grep -qE '(^|[^[:alnum:]_])unset[^;]*→ RATABLE' <<<"$f13" \
  || problem 'the short_term_discount_accrual = 13 comment no longer says unset means RATABLE'

rate="$(above "$inputs" '[^ ]+ rate = 3;' ReferenceRateFixingProto)" || problem 'ReferenceRateFixingProto has no rate'
need "$rate" 'FED_FUNDS: the effective rate in percent, as the New York Fed publishes it: 4.33 = 4.33%.' \
  'the rate comment no longer states the FED_FUNDS percent unit'
for f in bill_maturity_date bill_issue_date; do
  text="$(above "$inputs" "[^ ]+ $f = " ReferenceRateFixingProto)" || problem "ReferenceRateFixingProto has no $f"
  need "$text" 'Unset for SOFR and FED_FUNDS.' "the $f comment no longer says \"Unset for SOFR and FED_FUNDS\""
done

# Guardrail 1: the T_BILL_13_WEEK sentences, as on main before LM-536.
fixing="$(above "$inputs" '[^ ]+ fixing_date = ' ReferenceRateFixingProto) $rate $(above "$inputs" '[^ ]+ bill_maturity_date = ' ReferenceRateFixingProto) $(above "$inputs" '[^ ]+ bill_issue_date = ' ReferenceRateFixingProto)"
while IFS= read -r sentence; do
  need "$fixing" "$sentence" "a T_BILL_13_WEEK sentence changed: $sentence"
done <<'EOF'
The date the rate was fixed: the auction date for T_BILL_13_WEEK, the business day the rate applies to for SOFR.
T_BILL_13_WEEK: the auction's high discount rate as Treasury publishes it, in percent on a bank-discount basis: 4.215 = 4.215%.
Same value and unit as IssuanceProto.high_discount_rate.
For T_BILL_13_WEEK valuation-service converts it to the money-market yield using bill_maturity_date; for SOFR it converts it from percent.
T_BILL_13_WEEK only: the maturity date of the bill whose auction set this fixing. valuation-service uses it for the bill's actual days to maturity when it converts rate.
T_BILL_13_WEEK only: the issue date of the auction chosen for this fixing, copied from that issuance's IssuanceProto.auction_issue_date. A reopened bill uses the reopening's own issue date, not the original auction's. valuation-service counts the bill's days to maturity from here to bill_maturity_date.
EOF

exit "$fail"
