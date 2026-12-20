#!/usr/bin/env bash
# Tests lm574-proto-comments.sh (LM-574) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. One changed word in the ADJUSTED_COST_BASIS block
# fails (guardrail 2), and so does a change to its declaration; a change to
# the next measure's comment does not, and neither does any change once the
# base already has lot_cost_basis = 80 (LM-574 merged). A rule moved off its
# own comment still fails: the checks are scoped.
#
# The base is a copy of the real files with lot_cost_basis = 80 dropped from
# the response (LM574_BASE_DIR), so the test does not depend on git history.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm574-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

measure=ledger-models-protos/fintekkers/models/position/measure.proto
response=ledger-models-protos/fintekkers/requests/valuation/valuation_response.proto
inputs=ledger-models-protos/fintekkers/requests/valuation/product_inputs.proto
adr=docs/adr/per_lot_cost_basis.md
files=("$measure" "$response" "$inputs" "$adr")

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

# The base before LM-574: the real measure.proto, and a response without
# lot_cost_basis = 80.
for f in "$measure" "$response"; do
  mkdir -p "$(dirname "$tmp/base/$f")"
  cp "$repo/$f" "$tmp/base/$f"
done
perl -ni -e 'print unless /lot_cost_basis = 80;/' "$tmp/base/$response"
export LM574_BASE_DIR="$tmp/base"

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

expect_pass() {
  local out
  if out="$("$check" "$tmp/root" 2>&1)"; then ok "passes: $1"; else bad "passes: $1" "$out"; fi
}

# expect_fail <name> <message grep> <file> <old> <new>
expect_fail() {
  fresh
  swap "$3" "$4" "$5"
  expect_status "$1" "$2"
}

fresh
expect_pass "the real files"
if out="$(LM574_BASE_DIR= "$check" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# Guardrail 2: the weighted measure is unchanged.
expect_fail "one word of the ADJUSTED_COST_BASIS comment changed" 'ADJUSTED_COST_BASIS block in measure.proto differs' \
  "$measure" '// Tax amortised cost, per 100 face, quantity-weighted over the open lots' \
  '// Tax amortised cost, per 100 face, price-weighted over the open lots'
expect_fail "the ADJUSTED_COST_BASIS formula changed" 'ADJUSTED_COST_BASIS block in measure.proto differs' \
  "$measure" '//   AdjustedCostBasis = sum(open_quantity_i * acb_i) / sum(open_quantity_i)' \
  '//   AdjustedCostBasis = sum(acb_i) / n'
expect_fail "ADJUSTED_COST_BASIS renumbered" 'ADJUSTED_COST_BASIS block in measure.proto differs' \
  "$measure" '  ADJUSTED_COST_BASIS = 4;' '  ADJUSTED_COST_BASIS = 40;'
fresh
perl -0pi -e 's{(\n)(  CURRENT_YIELD = 5;)}{$1  // An added line on the next measure.\n$2}' "$tmp/root/$measure"
expect_pass "a comment on the next measure changed"
# Once LM-574 is on the base, a later item may amend ADJUSTED_COST_BASIS.
fresh
swap "$measure" '// Tax amortised cost, per 100 face, quantity-weighted over the open lots' \
  '// Tax amortised cost, per 100 face, price-weighted over the open lots'
cp "$repo/$response" "$tmp/base/$response"
expect_pass "ADJUSTED_COST_BASIS changed after LM-574 is on the base"
perl -ni -e 'print unless /lot_cost_basis = 80;/' "$tmp/base/$response"

expect_fail "lot_index no longer zero-based" 'lot_index comment no longer says it is zero-based' "$response" \
  'Zero-based position of the lot' 'Position of the lot'
expect_fail "lot_index no longer in request lot order" 'lot_index comment no longer says it is zero-based in request lot order' \
  "$response" 'in CostBasisInput.lots, in request lot
  // order.' 'in CostBasisInput.lots.'
expect_fail "lot_cost_basis drops zero-based" 'no longer says lot_index is zero-based in request lot order' "$response" \
  'lot_index is zero-based in request lot
  // order' 'lot_index follows the request'
expect_fail "closed lots no longer cover unset" 'closed lots (open_quantity unset or zero) are left out' "$response" \
  'order (CostBasisInput.lots). Closed lots (open_quantity unset or zero)' 'order (CostBasisInput.lots). Closed lots (open_quantity zero)'
expect_fail "lot_cost_basis drops TBILL" 'the lot_cost_basis comment no longer names the products' "$response" \
  '// AGENCY, MUNI_BOND, TBILL, STRIPS), TIPS, and FRN (TREASURY_FRN; SOFR and
  // FED_FUNDS FRNs). Ignored on MbsInput: the MBS per-lot breakdown is not
  // specified yet (see ADJUSTED_COST_BASIS, MBS).
  // ADJUSTED_COST_BASIS in measure_results' '// AGENCY, MUNI_BOND, STRIPS), TIPS, and FRN (TREASURY_FRN; SOFR and
  // FED_FUNDS FRNs). Ignored on MbsInput: the MBS per-lot breakdown is not
  // specified yet (see ADJUSTED_COST_BASIS, MBS).
  // ADJUSTED_COST_BASIS in measure_results'
expect_fail "lot_cost_basis drops MbsInput ignored" 'the lot_cost_basis comment no longer says MbsInput is ignored' "$response" \
  'FED_FUNDS FRNs). Ignored on MbsInput: the MBS per-lot breakdown is not
  // specified yet (see ADJUSTED_COST_BASIS, MBS).
  // ADJUSTED_COST_BASIS in measure_results' 'FED_FUNDS FRNs).
  // ADJUSTED_COST_BASIS in measure_results'
expect_fail "weighted sum changed" 'no longer states the quantity-weighted sum' "$response" \
  'sum(open_quantity_i * adjusted_cost_basis_i) /' 'sum(adjusted_cost_basis_i) /'
expect_fail "all-or-nothing dropped" 'no longer says the list is all-or-nothing' "$response" \
  'All-or-nothing: every open lot when ADJUSTED_COST_BASIS is present, never
  // partial.' 'Every open lot when ADJUSTED_COST_BASIS is present.'
expect_fail "lot_cost_basis renumbered" 'lot_cost_basis = 80 is gone' "$response" \
  'lot_cost_basis = 80;' 'lot_cost_basis = 81;'
# Scoped: the zero-based sentence moved onto lot_cost_basis still fails lot_index.
fresh
swap "$response" '  // Zero-based position of the lot in CostBasisInput.lots, in request lot
  // order. Closed lots' '  // Closed lots'
swap "$response" '  // Join entries to lots' '  // Zero-based position of the lot in CostBasisInput.lots, in request lot order.
  // Join entries to lots'
expect_status "zero-based sentence only on lot_cost_basis" 'lot_index comment no longer says it is zero-based'

expect_fail "include_lot_breakdown drops TBILL" 'the include_lot_breakdown comment no longer names the products' "$inputs" \
  '// AGENCY, MUNI_BOND, TBILL, STRIPS), TIPS' '// AGENCY, MUNI_BOND, STRIPS), TIPS'
expect_fail "include_lot_breakdown drops MbsInput lots accepted" 'the include_lot_breakdown comment no longer says MbsInput.cost_basis lots are accepted' \
  "$inputs" 'MbsInput.cost_basis lots are accepted (LM-590)' 'MbsInput.cost_basis lots are ignored'
expect_fail "include_lot_breakdown renumbered" 'include_lot_breakdown = 3 is gone' "$inputs" \
  'bool include_lot_breakdown = 3;' 'bool include_lot_breakdown = 4;'

expect_fail "ADR section removed" 'has no "Why lots are keyed by index, not by a new TaxLotProto id" section' "$adr" \
  '### Why lots are keyed by index, not by a new TaxLotProto id' '### Lot keys'
fresh
perl -0pi -e 's{(### Why lots are keyed by index, not by a new TaxLotProto id\n)(.*?)(\n## )}{my ($h, $b, $e) = ($1, $2, $3); $b =~ s/TaxLotProto/the lot message/g; "$h$b$e"}se' \
  "$tmp/root/$adr"
expect_status "ADR section no longer names TaxLotProto" 'no longer names TaxLotProto'

if [ "$failures" -gt 0 ]; then
  echo "lm574-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm574-proto-comments.test.sh: all passed"
