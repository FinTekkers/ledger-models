#!/usr/bin/env bash
# Tests lm536-proto-comments.sh (LM-536) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A citation moved out of the ADJUSTED_COST_BASIS
# block, or RATABLE kept only on the enum, still fails: the checks are scoped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm536-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

files=(
  ledger-models-protos/fintekkers/models/position/measure.proto
  ledger-models-protos/fintekkers/models/portfolio/amortisation_elections.proto
  ledger-models-protos/fintekkers/requests/valuation/product_inputs.proto
  ledger-models-protos/catalog/measures.json
  ledger-models-java/src/main/resources/catalog/measures.json
  ledger-models-javascript/catalog/measures.json
  ledger-models-python/fintekkers/catalog/measures.json
  ledger-models-rust/catalog/measures.json
)
measure=ledger-models-protos/fintekkers/models/position/measure.proto
elections=ledger-models-protos/fintekkers/models/portfolio/amortisation_elections.proto
inputs=ledger-models-protos/fintekkers/requests/valuation/product_inputs.proto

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

# strip <file> <text>: delete every occurrence of a literal string.
strip() { OLD="$2" perl -0pi -e 's/\Q$ENV{OLD}\E//g' "$tmp/root/$1"; }

# expect_fail <name> <message grep> <file> <old> <new>
expect_fail() {
  fresh
  swap "$3" "$4" "$5"
  expect_status "$1" "$2"
}

# expect_status <name> <message grep>: the check fails on the current copy, naming it.
expect_status() {
  local out status=0
  out="$("$check" "$tmp/root" 2>&1)" || status=$?
  if [ "$status" -ne 0 ] && grep -qF -- "$2" <<<"$out"; then ok "fails: $1"; else bad "fails: $1 (exit $status)" "$out"; fi
}

fresh
if out="$("$check" "$tmp/root" 2>&1)"; then ok "the real files pass"; else bad "the real files pass" "$out"; fi

expect_fail "other indices line restored in measure.proto" 'measure.proto states' \
  "$measure" '  // SOFR and FED_FUNDS FRNs (frn_extension' '  //   Other indices (e.g. SOFR): not defined yet.
  // SOFR and FED_FUNDS FRNs (frn_extension'
for c in "${files[@]:3}"; do
  expect_fail "other indices line restored in $c" "$c states" \
    "$c" '"No lots: the measure is absent' '"Treasury FRN other indices (e.g. SOFR): not defined yet",
        "No lots: the measure is absent'
done
for cite in '§1286' '§1283(b)(2)'; do
  fresh
  strip "$measure" "$cite"
  expect_status "$cite removed" "no longer cites $cite"
  # Still fails with the citation only outside the ADJUSTED_COST_BASIS block.
  swap "$measure" '  CURRENT_YIELD = 5;' "  // $cite
  CURRENT_YIELD = 5;"
  expect_status "$cite only outside the block" "no longer cites $cite"
done
expect_fail "equity rule loses position_input" 'from position_input' "$measure" \
  'ValuationRequestProto.position_input. EquityInput' 'ValuationRequestProto. EquityInput'
expect_fail "equity rule reads CostBasisInput" 'are not read' "$measure" \
  'CostBasisInput and the elections are not read for equities.' 'CostBasisInput is read for equities.'
expect_fail "field 13 RATABLE removed" 'unset means RATABLE' "$elections" \
  'unset (UNSPECIFIED) → RATABLE; CONSTANT_YIELD' 'CONSTANT_YIELD'
expect_fail "field 13 comment gone, RATABLE only on the enum" 'unset means RATABLE' "$elections" \
  'short_term_discount_accrual = 13;  // IRC §1283(b); unset (UNSPECIFIED) → RATABLE;' 'short_term_discount_accrual = 13;  // IRC §1283(b);'
expect_fail "FED_FUNDS percent sentence removed" 'FED_FUNDS percent unit' "$inputs" \
  '  // FED_FUNDS: the effective rate in percent, as the New York Fed
  // publishes it: 4.33 = 4.33%.
' ''
expect_fail "bill_maturity_date unset sentence" 'bill_maturity_date comment' "$inputs" \
  'maturity when it converts rate. Unset for SOFR and FED_FUNDS.' 'maturity when it converts rate. Unset for SOFR.'
expect_fail "bill_issue_date unset sentence" 'bill_issue_date comment' "$inputs" \
  'here to bill_maturity_date. Unset for SOFR and FED_FUNDS.' 'here to bill_maturity_date. Unset for SOFR.'
expect_fail "T_BILL_13_WEEK rate sentence edited" 'a T_BILL_13_WEEK sentence changed' "$inputs" \
  'in percent on a bank-discount basis: 4.215 = 4.215%.' 'in percent: 4.215 = 4.215%.'
expect_fail "T_BILL_13_WEEK fixing_date sentence edited" 'a T_BILL_13_WEEK sentence changed' "$inputs" \
  'the auction date for T_BILL_13_WEEK,' 'the auction date for T_BILL_13_WEEK and FED_FUNDS,'
expect_fail "T_BILL_13_WEEK bill_issue_date sentence edited" 'a T_BILL_13_WEEK sentence changed' "$inputs" \
  'A reopened bill uses the reopening' 'A reopened bill may use the reopening'

if [ "$failures" -gt 0 ]; then
  echo "lm536-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm536-proto-comments.test.sh: all passed"
