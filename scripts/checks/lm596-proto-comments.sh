#!/usr/bin/env bash
# LM-596: the proto comments are the binding spec for MBS lot quantity and MBS
# cost basis (ledger-service and valuation-service code to them). Fails when:
#   - measure.proto: the ADJUSTED_COST_BASIS MBS block no longer states the
#     six MBS rules (per 100 remaining face; constant yield at the purchase
#     price and date at the speed from the factor history up to purchase; pro
#     rata to principal repaid; current-period catch-up; 0 at full paydown;
#     fewer than 3 monthly factors before purchase is invalid), that an unset
#     factor does not count toward the 3, that current_factor is the
#     valuation-date factor, that the purchase speed is never stored on the
#     lot, the contract-only status, or the aggregation units; or the MBS
#     inputs, applicability or units lines are gone (metric line 3);
#   - tax_lot.proto: the open_quantity comment no longer says MORTGAGE_BACKED
#     lots are in original face (metric line 4);
#   - measure.proto: UNADJUSTED_COST_BASIS no longer lists MBS in its
#     applicability or its lot fallback (metric line 5);
#   - any non-MBS sentence next to those edits changed (guardrail 2);
#   - a proto still says MBS has no ADJUSTED_COST_BASIS;
#   - docs/adr/mbs_cost_basis.md is missing or does not name the rules.
# Usage: lm596-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
fk="$root/ledger-models-protos/fintekkers"
measure="$fk/models/position/measure.proto"
tax_lot="$fk/models/position/tax_lot.proto"
response="$fk/requests/valuation/valuation_response.proto"
inputs="$fk/requests/valuation/product_inputs.proto"
adr="$root/docs/adr/mbs_cost_basis.md"
fail=0

# above <file> <declaration regex>: the `//` lines directly above the line
# declaring it, joined into one line with the markers dropped, so a sentence
# may wrap.
above() {
  awk -v decl="$2" '
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

problem() { echo "lm596-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# Metric line 3: the ADJUSTED_COST_BASIS MBS block.
acb="$(above "$measure" 'ADJUSTED_COST_BASIS = 4;')" || problem 'measure.proto has no ADJUSTED_COST_BASIS = 4'
mbs="$(sed -nE 's/.*( MBS \(MORTGAGE_BACKED, LM-596.*)No lots:.*/\1/p' <<<"$acb")"
[ -n "$mbs" ] || problem 'the ADJUSTED_COST_BASIS comment has no MBS (MORTGAGE_BACKED, LM-596) block before "No lots:"'
need "$mbs" "1. Per 100 remaining face: acb_i is per 100 of the lot's remaining face" \
  'the MBS rule 1 (per 100 of remaining face) is gone'
need "$mbs" 'That factor is mbs_extension.current_factor' \
  'the MBS block no longer says the valuation-date factor is current_factor'
need "$mbs" 'history is read only for the speed at purchase' \
  'the MBS block no longer says history is read only for the speed at purchase'
need "$mbs" "2. Constant yield: solved at the lot's purchase price (price_i) and purchase date" \
  'the MBS rule 2 (constant yield at the purchase price and date) is gone'
need "$mbs" 'projected at the speed derived from the factor history up to purchase' \
  'the MBS rule 2 no longer says the speed is derived from the factor history up to purchase'
need "$mbs" 'The purchase speed is derived per request; it is never stored on the lot.' \
  'the MBS block no longer says the purchase speed is never stored on the lot'
need "$mbs" '3. Amortisation: the premium or discount (price_i against 100) is amortised pro rata to principal repaid' \
  'the MBS rule 3 (pro rata to principal repaid) is gone'
need "$mbs" '4. Catch-up: when actual paydowns differ from the purchase speed, the retrospective catch-up is booked in the current period' \
  'the MBS rule 4 (current-period catch-up) is gone'
need "$mbs" '5. Full paydown: basis is 0 at full paydown' \
  'the MBS rule 5 (0 at full paydown) is gone'
need "$mbs" '6. Invalid: fewer than 3 monthly factors before purchase' \
  'the MBS rule 6 (fewer than 3 monthly factors before purchase is invalid) is gone'
need "$mbs" 'is a typed input error naming history' \
  'the MBS rule 6 no longer says it is a typed input error naming history'
need "$mbs" 'A month with factor unset does not count toward the 3.' \
  'the MBS block no longer says an unset factor does not count toward the 3'
need "$mbs" 'Status: contract only.' 'the MBS block no longer states its contract-only status'
need "$mbs" 'the measure is absent for MBS, never 0.' \
  'the MBS block no longer says the measure is absent for MBS, never 0'
need "$mbs" "Lots: open_quantity_i is the lot's original face, not its current face" \
  'the MBS block no longer says open_quantity_i is original face'
need "$mbs" 'so this equals weighting by remaining face; the units are not mixed.' \
  'the MBS block no longer states the aggregation units'
need "$acb" 'MBS: MbsInput.cost_basis and MbsInput.history; see MBS below.' \
  'the ADJUSTED_COST_BASIS inputs no longer name the MBS inputs'
need "$acb" 'MORTGAGE_BACKED: contract only until valuation-service implements it' \
  'the ADJUSTED_COST_BASIS applicability no longer names MORTGAGE_BACKED'
need "$acb" 'MBS: per 100 remaining face.' 'the ADJUSTED_COST_BASIS units no longer state the MBS units'

# Guardrail 2: the non-MBS ADJUSTED_COST_BASIS sentences next to the edits.
need "$acb" 'Inputs: cost_basis (CostBasisInput) on BondInput, TipsInput or FrnInput:' \
  'the ADJUSTED_COST_BASIS inputs sentence changed'
need "$acb" 'Equities: UNADJUSTED_COST_BASIS from ValuationRequestProto.position_input instead; see Equities below.' \
  'the ADJUSTED_COST_BASIS equities inputs sentence changed'
need "$acb" 'AdjustedCostBasis = sum(open_quantity_i * acb_i) / sum(open_quantity_i)' \
  'the ADJUSTED_COST_BASIS weighted formula changed'
need "$acb" 'open_quantity_i: the lot'"'"'s original (unadjusted) face.' \
  'the TIPS open_quantity_i sentence changed'
# LM-676 (owner ruling, 23 Dec 2026) models return of capital: only
# spin-offs are still open.
need "$acb" 'Spin-offs are still open.' 'the equity splits sentence changed'
need "$acb" 'No lots: the measure is absent, with a "no open lots" warning, never 0.' \
  'the ADJUSTED_COST_BASIS no-lots sentence changed'
need "$acb" 'Applicability: TREASURY_NOTE, TREASURY_BOND, SOVEREIGN_BOND, CORP_BOND, AGENCY, MUNI_BOND, TIPS, TREASURY_FRN, TBILL, STRIPS, COMMON_STOCK, PREFERRED_STOCK, ADR, ETF. SOFR and FED_FUNDS FRNs are CORP_BOND or AGENCY with frn_extension.' \
  'the ADJUSTED_COST_BASIS applicability for other products changed'
need "$acb" "Units: Price per 100 face (% of par). TIPS: per 100 original face, in nominal dollars. Equities: price per share in the security's currency, as UNADJUSTED_COST_BASIS." \
  'the ADJUSTED_COST_BASIS units for other products changed'

# Metric line 5: UNADJUSTED_COST_BASIS.
ucb="$(above "$measure" 'UNADJUSTED_COST_BASIS = 3;')" || problem 'measure.proto has no UNADJUSTED_COST_BASIS = 3'
need "$ucb" 'Applicability: Bond, TIPS, FRN, MBS, Equity, Cash.' \
  'the UNADJUSTED_COST_BASIS applicability no longer lists MBS'
need "$ucb" "MBS lots (MORTGAGE_BACKED, LM-596): open_quantity is the lot's original face (see TaxLotProto) and price is its purchase price per 100 face" \
  'the UNADJUSTED_COST_BASIS lot fallback no longer names MBS lots'
# Guardrail 2: the non-MBS sentences next to the edits.
need "$ucb" 'UnadjustedCostBasis = sum(open_quantity_i*price_i)/sum(open_quantity_i)' \
  'the UNADJUSTED_COST_BASIS lot formula changed'
need "$ucb" 'and MbsInput. Equities and cash have no lots: only the input price applies to them.' \
  'the UNADJUSTED_COST_BASIS equities and cash sentence changed'
need "$ucb" 'Units: Quoted price, per product (% of par for bonds; dollar price for equities).' \
  'the UNADJUSTED_COST_BASIS units changed'

# Metric line 4: TaxLotProto.open_quantity.
qty="$(grep -E '^[[:space:]]*fintekkers\.models\.util\.DecimalValueProto open_quantity = 2;' "$tax_lot" || true)"
[ -n "$qty" ] || problem 'TaxLotProto.open_quantity = 2 is gone'
need "$qty" 'MORTGAGE_BACKED: original face, not current face, and paydowns do not reduce it' \
  'the open_quantity comment no longer says MORTGAGE_BACKED lots are in original face'
# Guardrail 2: the bond and TIPS wording.
need "$qty" '// quantity still open, in the position'"'"'s units (face value for bonds; TIPS: original face, not inflation-adjusted;' \
  'the open_quantity bond and TIPS wording changed'
price="$(grep -E '^[[:space:]]*fintekkers\.models\.util\.DecimalValueProto price = 3;' "$tax_lot" || true)"
need "$price" '// purchase price per 100 face, clean; TIPS: the real (unadjusted) price' \
  'the TaxLotProto.price comment changed'

# No comment still says MBS has no adjusted basis.
for f in "$measure" "$response" "$inputs"; do
  if grep -qF 'MBS has no ADJUSTED_COST_BASIS' "$f"; then
    problem "${f#"$root"/} still says MBS has no ADJUSTED_COST_BASIS"
  fi
done

# Metric line 2: the ADR.
if [ ! -f "$adr" ]; then
  problem 'docs/adr/mbs_cost_basis.md is missing'
else
  for phrase in 'original face' 'per 100 of remaining face' 'pro rata to principal repaid' \
    'current period' 'full paydown' 'fewer than 3 monthly factors' 'MbsInput.history'; do
    grep -qiF -- "$phrase" "$adr" || problem "docs/adr/mbs_cost_basis.md does not mention \"$phrase\""
  done
fi

exit "$fail"
