#!/usr/bin/env bash
# Tests lm596-proto-comments.sh (LM-596) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. That covers each MBS rule, the open_quantity and
# UNADJUSTED_COST_BASIS MBS entries, and each pinned non-MBS sentence. A rule
# moved out of the MBS block still fails: the checks are scoped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm596-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fk=ledger-models-protos/fintekkers
measure=$fk/models/position/measure.proto
tax_lot=$fk/models/position/tax_lot.proto
response=$fk/requests/valuation/valuation_response.proto
inputs=$fk/requests/valuation/product_inputs.proto
adr=docs/adr/mbs_cost_basis.md
files=("$measure" "$tax_lot" "$response" "$inputs" "$adr")

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

fresh() {
  rm -rf "$tmp/root"
  for f in "${files[@]}"; do
    mkdir -p "$(dirname "$tmp/root/$f")"
    cp "$repo/$f" "$tmp/root/$f"
  done
}

# swap <file> <old> <new>: replace the one occurrence of a literal string.
swap() {
  OLD="$2" NEW="$3" perl -0pi -e '
    my $n = () = /\Q$ENV{OLD}\E/g;
    die "expected one match of: $ENV{OLD} (got $n)\n" unless $n == 1;
    s/\Q$ENV{OLD}\E/$ENV{NEW}/;
  ' "$tmp/root/$1"
}

# expect_status <name> <message grep>: the check fails on the current copy, naming it.
expect_status() {
  local out status=0
  out="$("$check" "$tmp/root" 2>&1)" || status=$?
  if [ "$status" -ne 0 ] && grep -qF -- "$2" <<<"$out"; then ok "fails: $1"; else bad "fails: $1 (exit $status)" "$out"; fi
}

# expect_fail <name> <message grep> <file> <old> <new>
expect_fail() {
  fresh
  swap "$3" "$4" "$5"
  expect_status "$1" "$2"
}

fresh
if out="$("$check" "$tmp/root" 2>&1)"; then ok "the real files pass"; else bad "the real files pass" "$out"; fi

# Metric line 3: the six MBS rules and the notes beside them.
expect_fail "MBS block renamed" 'has no MBS (MORTGAGE_BACKED, LM-596) block' "$measure" \
  '// MBS (MORTGAGE_BACKED, LM-596;' '// Pools (MORTGAGE_BACKED, LM-596;'
expect_fail "rule 1 per 100 remaining face" 'rule 1 (per 100 of remaining face) is gone' "$measure" \
  "acb_i is per 100 of the lot's remaining face," "acb_i is per 100 of the lot's original face,"
expect_fail "valuation-date factor source" 'the valuation-date factor is current_factor' "$measure" \
  'That factor is
  //      mbs_extension.current_factor' 'That factor is
  //      the latest history month'
expect_fail "history only for speed" 'history is read only for the speed at purchase' "$measure" \
  'history is read only for the speed at' 'history is read for the speed at'
expect_fail "rule 2 constant yield" 'rule 2 (constant yield at the purchase price and date) is gone' "$measure" \
  "2. Constant yield: solved at the lot's purchase price (price_i) and" "2. Straight line: from the lot's purchase price (price_i) and"
expect_fail "rule 2 speed from history" 'speed is derived from the factor history up to purchase' "$measure" \
  'projected at the speed derived from the factor history up to' 'projected at MbsInput.prepayment up to'
expect_fail "speed stored on the lot" 'purchase speed is never stored on the lot' "$measure" \
  'speed is derived per request; it is never stored on the lot.' 'speed is stored on the lot.'
expect_fail "rule 3 pro rata" 'rule 3 (pro rata to principal repaid) is gone' "$measure" \
  'amortised pro rata to principal repaid:' 'amortised straight line to maturity:'
expect_fail "rule 4 current-period catch-up" 'rule 4 (current-period catch-up) is gone' "$measure" \
  'retrospective catch-up is booked in the current period,' 'retrospective catch-up is restated into earlier periods,'
expect_fail "rule 5 full paydown" 'rule 5 (0 at full paydown) is gone' "$measure" \
  'basis is 0 at full paydown' 'basis is 100 at full paydown'
expect_fail "rule 6 three factors" 'rule 6 (fewer than 3 monthly factors before purchase is invalid) is gone' "$measure" \
  'fewer than 3 monthly factors before purchase, i.e. fewer
  //      than 3' 'fewer than 2 monthly factors before purchase, i.e. fewer
  //      than 2'
expect_fail "rule 6 typed error" 'typed input error naming history' "$measure" \
  'is a typed input error naming history.' 'falls back to MbsInput.prepayment.'
expect_fail "unset factor counts" 'unset factor does not count toward the 3' "$measure" \
  'A month with
  //      factor unset does not count toward the 3.' 'A month with
  //      factor unset counts as 1.'
expect_fail "status line dropped" 'contract-only status' "$measure" \
  'Status: contract only. ' 'Status: '
expect_fail "absent becomes 0" 'absent for MBS, never 0' "$measure" \
  'the measure is absent for MBS, never 0.' 'the measure is 0 for MBS.'
expect_fail "lots original face in block" 'open_quantity_i is original face' "$measure" \
  "Lots: open_quantity_i is the lot's original face, not its current face" "Lots: open_quantity_i is the lot's current face"
expect_fail "aggregation units" 'aggregation units' "$measure" \
  'so this equals weighting by
  //     remaining face; the units are not mixed.' 'so this is fine.'
expect_fail "MBS inputs line" 'no longer name the MBS inputs' "$measure" \
  '//   MBS: MbsInput.cost_basis and MbsInput.history; see MBS below.' '//   MBS: see below.'
expect_fail "MBS applicability" 'applicability no longer names MORTGAGE_BACKED' "$measure" \
  '//   MORTGAGE_BACKED: contract only until valuation-service implements it' '//   Pools: contract only until valuation-service implements it'
expect_fail "MBS units" 'no longer state the MBS units' "$measure" \
  '//   MBS: per 100 remaining face.' '//   MBS: per 100 original face.'
# Scoped: a rule moved out of the MBS block still fails.
fresh
swap "$measure" '  //   5. Full paydown: basis is 0 at full paydown (current_factor 0). This is
  //      a rule, not a value read off the weighted formula.
' ''
swap "$measure" '  // TIPS: amortise in real terms' '  // 5. Full paydown: basis is 0 at full paydown.
  // TIPS: amortise in real terms'
expect_status "rule 5 moved out of the MBS block" 'rule 5 (0 at full paydown) is gone'

# Guardrail 2: the non-MBS ADJUSTED_COST_BASIS sentences.
expect_fail "ACB inputs sentence" 'inputs sentence changed' "$measure" \
  '// Inputs: cost_basis (CostBasisInput) on BondInput, TipsInput or FrnInput:' '// Inputs: cost_basis (CostBasisInput) on BondInput or TipsInput:'
expect_fail "ACB equities inputs" 'equities inputs sentence changed' "$measure" \
  '  //   instead; see Equities below.' '  //   instead.'
expect_fail "ACB weighted formula" 'weighted formula changed' "$measure" \
  '//   AdjustedCostBasis = sum(open_quantity_i * acb_i) / sum(open_quantity_i)
  //' '//   AdjustedCostBasis = sum(acb_i) / n
  //'
expect_fail "TIPS open_quantity_i" 'TIPS open_quantity_i sentence changed' "$measure" \
  "open_quantity_i: the lot's original (unadjusted) face." "open_quantity_i: the lot's adjusted face."
expect_fail "equity splits sentence" 'equity splits sentence changed' "$measure" \
  'Return
  //   of capital and spin-offs are still open.' 'Return
  //   of capital is still open.'
expect_fail "no-lots sentence" 'no-lots sentence changed' "$measure" \
  '// No lots: the measure is absent, with a "no open lots" warning, never 0.' '// No lots: the measure is 0.'
expect_fail "ACB applicability others" 'applicability for other products changed' "$measure" \
  '//   PREFERRED_STOCK, ADR, ETF. SOFR and FED_FUNDS FRNs are CORP_BOND or' '//   PREFERRED_STOCK, ETF. SOFR and FED_FUNDS FRNs are CORP_BOND or'
expect_fail "ACB units others" 'units for other products changed' "$measure" \
  '// Units: Price per 100 face (% of par). TIPS: per 100 original face, in' '// Units: Price per 100 face (% of par). TIPS: per 100 adjusted face, in'

# Metric line 5: UNADJUSTED_COST_BASIS.
expect_fail "UCB applicability" 'UNADJUSTED_COST_BASIS applicability no longer lists MBS' "$measure" \
  '// Applicability: Bond, TIPS, FRN, MBS, Equity, Cash.' '// Applicability: Bond, TIPS, FRN, Equity, Cash.'
expect_fail "UCB lot fallback" 'lot fallback no longer names MBS lots' "$measure" \
  "//   MBS lots (MORTGAGE_BACKED, LM-596): open_quantity is the lot's original" "//   Pool lots (MORTGAGE_BACKED, LM-596): open_quantity is the lot's original"
expect_fail "UCB lot formula" 'UNADJUSTED_COST_BASIS lot formula changed' "$measure" \
  'UnadjustedCostBasis = sum(open_quantity_i*price_i)/sum(open_quantity_i)' 'UnadjustedCostBasis = sum(price_i)/n'
expect_fail "UCB equities and cash" 'equities and cash sentence changed' "$measure" \
  '//   and MbsInput. Equities and cash have no lots: only the input price' '//   and MbsInput. Equities have no lots: only the input price'
expect_fail "UCB units" 'UNADJUSTED_COST_BASIS units changed' "$measure" \
  '// Units: Quoted price, per product (% of par for bonds; dollar price for' '// Units: Quoted price (% of par for bonds; dollar price for'

# Metric line 4: open_quantity.
expect_fail "open_quantity MBS original face" 'MORTGAGE_BACKED lots are in original face' "$tax_lot" \
  'MORTGAGE_BACKED: original face, not current face' 'MORTGAGE_BACKED: current face'
expect_fail "open_quantity bond and TIPS" 'open_quantity bond and TIPS wording changed' "$tax_lot" \
  '(face value for bonds; TIPS: original face, not inflation-adjusted;' '(face value for bonds; TIPS: adjusted face;'
expect_fail "TaxLotProto.price" 'TaxLotProto.price comment changed' "$tax_lot" \
  '// purchase price per 100 face, clean; TIPS: the real (unadjusted) price' '// purchase price per 100 face'

# The stale sentence.
expect_fail "response says MBS has no basis" 'still says MBS has no ADJUSTED_COST_BASIS' "$response" \
  'Ignored on MbsInput: the MBS per-lot breakdown is not' 'Ignored on MbsInput: MBS has no ADJUSTED_COST_BASIS. Not'

# Metric line 2: the ADR.
fresh
rm "$tmp/root/$adr"
expect_status "ADR removed" 'docs/adr/mbs_cost_basis.md is missing'
expect_fail "ADR drops pro rata" 'does not mention "pro rata to principal repaid"' "$adr" \
  '**pro rata to principal repaid**' '**straight line**'

if [ "$failures" -gt 0 ]; then
  echo "lm596-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm596-proto-comments.test.sh: all passed"
