#!/usr/bin/env bash
# Tests lm597-proto-comments.sh (LM-597) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A one-character change to the
# MbsExtensionProto.wac line fails (guardrail: wac and its units are not
# changed); a change to the next MbsExtensionProto field does not. A rule
# moved off its own comment still fails: the checks are scoped.
#
# The base is a copy of the real security.proto (LM597_BASE_DIR), so the test
# does not depend on git history.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm597-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

security=ledger-models-protos/fintekkers/models/security/security.proto
inputs=ledger-models-protos/fintekkers/requests/valuation/product_inputs.proto
response=ledger-models-protos/fintekkers/requests/valuation/valuation_response.proto
adr=docs/adr/mbs_prepayment_inputs.md
files=("$security" "$inputs" "$response" "$adr")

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

mkdir -p "$(dirname "$tmp/base/$security")"
cp "$repo/$security" "$tmp/base/$security"
export LM597_BASE_DIR="$tmp/base"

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
if out="$(LM597_BASE_DIR= "$check" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# MbsInput header: the reused fields, errors, no bullet pricing.
expect_fail "header drops the reused fields" 'no longer says the override and model yield are prepayment (11)' "$inputs" \
  '// prepayment (11) with convention PSA and source USER, and model_yield (15).' '// psa_speed_override (16) and model_yield (17).'
expect_fail "header claims a new field" 'no longer says LM-597 adds no MbsInput field' "$inputs" \
  '// LM-597 adds no MbsInput field.' '// LM-597 adds psa_speed_override (16).'
expect_fail "header drops INVALID_ARGUMENT" 'a missing history, factor, speed, term or price is INVALID_ARGUMENT' "$inputs" \
  '// missing history, factor, speed, term or price fails with INVALID_ARGUMENT' '// missing history, factor, speed, term or price fails with FAILED_PRECONDITION'
expect_fail "header allows bullet pricing" 'no longer says nothing falls back to bullet pricing' "$inputs" \
  '// naming the field; nothing falls back to bullet pricing.' '// naming the field, or falls back to bullet pricing.'

# MbsInput.prepayment (the override) and model_yield.
expect_fail "prepayment drops the override" 'no longer names the PSA speed override (PSA, USER)' "$inputs" \
  '// PSA speed override (LM-597): convention PSA, source USER.' '// PSA speed override (LM-597): convention CPR.'
expect_fail "prepayment speed as a fraction" 'prepayment comment no longer says percent (150 = 150% PSA)' "$inputs" \
  '// a percent of the PSA benchmark: 150 = 150% PSA, not 1.5.' '// a multiplier of the PSA benchmark: 1.5 = 150% PSA.'
expect_fail "prepayment drops psa_speed_used" 'no longer points to psa_speed_used' "$inputs" \
  '// valuation ran at comes back as ValuationResponseProto.psa_speed_used,' '// valuation ran at is not reported,'
expect_fail "prepayment drops WAL in years" 'prepayment comment no longer names WEIGHTED_AVERAGE_LIFE in years' "$inputs" \
  '// and WAL at it as the WEIGHTED_AVERAGE_LIFE measure (LM-595), in years.' '// and WAL at it as the WEIGHTED_AVERAGE_LIFE measure (LM-595), in months.'
expect_fail "prepayment renumbered" 'MbsInput.prepayment = 11 is gone' "$inputs" \
  'PrepaymentAssumptionProto prepayment = 11;' 'PrepaymentAssumptionProto prepayment = 16;'
expect_fail "model_yield renumbered" 'MbsInput.model_yield = 15 is gone' "$inputs" \
  'DecimalValueProto model_yield = 15;' 'DecimalValueProto model_yield = 16;'

# psa_speed_used.
expect_fail "psa_speed_used as a multiplier" 'psa_speed_used comment no longer says percent' "$response" \
  '// PSA benchmark: 150 = 150% PSA. A percent,' '// PSA benchmark: 1.5 = 150% PSA. A percent,'
expect_fail "psa_speed_used drops not-a-multiplier" 'no longer says it is not a fraction or multiplier' "$response" \
  'A percent, not a decimal fraction and not
  // a multiplier.' 'A multiplier.'
expect_fail "psa_speed_used drops its source" 'no longer says it equals prepayment.speed for PSA' "$response" \
  '// Equals MbsInput.prepayment.speed (11) when its convention is PSA,' '// Equals mbs_extension.psa_speed (9) when its convention is PSA,'
expect_fail "psa_speed_used allows a default" 'no longer says never mbs_extension.psa_speed or a default speed' "$response" \
  '// the source is USER (an override) or DERIVED. Never read from
  // mbs_extension.psa_speed and never a default speed.' '// the source is USER (an override) or DERIVED, else 100.'
expect_fail "psa_speed_used only on model_yield requests" 'no longer says it is set whenever the model runs' "$response" \
  '// Set whenever the MBS model runs, including when the price comes from
  // clean_price rather than model_yield:' '// Set only when the price comes from model_yield:'
expect_fail "psa_speed_used set for CPR" 'no longer says unset for CPR' "$response" \
  '// Unset when the prepayment convention is CPR' '// Converted from CPR when the prepayment convention is CPR'
expect_fail "psa_speed_used set with no price" 'no longer says unset with no model price' "$response" \
  'Unset when no model price was produced:' 'Set to 0 when no model price was produced:'
expect_fail "psa_speed_used allows bullet pricing" 'no longer says INVALID_ARGUMENT, never a default or bullet pricing' "$response" \
  '// a default or bullet pricing.' '// a default; bullet pricing is used.'
expect_fail "psa_speed_used on non-MBS" 'no longer says unset for non-MBS products' "$response" \
  '// VS-71). Always unset for products other than MBS.' '// VS-71). Set for bonds too.'
expect_fail "psa_speed_used drops WAL in years" 'psa_speed_used comment no longer names WEIGHTED_AVERAGE_LIFE in years' "$response" \
  '// measure in measure_results (e.g. WEIGHTED_AVERAGE_LIFE, LM-595, in years)' '// measure in measure_results (e.g. WEIGHTED_AVERAGE_LIFE, LM-595, in months)'
expect_fail "psa_speed_used renumbered" 'psa_speed_used = 90 is gone' "$response" \
  'psa_speed_used = 90;' 'psa_speed_used = 91;'
# Scoped: the CPR sentence moved off psa_speed_used onto lot_cost_basis still fails.
fresh
swap "$response" '  // Unset when the prepayment convention is CPR (no PSA speed ran; the
  // request'"'"'s CPR labels the price). Unset' '  // Unset'
swap "$response" '  repeated LotCostBasisProto lot_cost_basis = 80;' '  // Unset when the prepayment convention is CPR.
  repeated LotCostBasisProto lot_cost_basis = 80;'
expect_status "CPR sentence only on lot_cost_basis" 'no longer says unset for CPR'

# Guardrail: MbsExtensionProto.wac is unchanged.
expect_fail "wac in percent" 'MbsExtensionProto.wac line in security.proto differs' "$security" \
  '// Weighted-average coupon (decimal fraction; 0.045 = 4.5%)' '// Weighted-average coupon (percent; 4.5 = 4.5%)'
expect_fail "wac renumbered" 'MbsExtensionProto.wac line in security.proto differs' "$security" \
  'DecimalValueProto wac = 3;' 'DecimalValueProto wac = 11;'
fresh
swap "$security" '// Prepayment speed assumption (PSA model multiplier)' \
  '// Prepayment speed assumption (PSA model multiplier; see LM-597)'
expect_pass "a comment on MbsExtensionProto.psa_speed changed"

# ADR.
fresh
rm "$tmp/root/$adr"
expect_status "ADR missing" 'docs/adr/mbs_prepayment_inputs.md is missing'
for name in psa_speed_used prepayment model_yield MbsExtensionProto.wac percent fraction; do
  fresh
  NAME="$name" perl -pi -e 's/\Q$ENV{NAME}\E/REDACTED/g' "$tmp/root/$adr"
  expect_status "ADR drops $name" "no longer names $name"
done
expect_fail "ADR drops the reuse of LM-590's fields" "no longer states the reuse of LM-590's fields" "$adr" \
  "So LM-597 reuses LM-590's fields, keeps their numbers, names, types and units, and adds only the output." \
  "So LM-597 adds psa_speed_override = 16."

if [ "$failures" -gt 0 ]; then
  echo "lm597-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm597-proto-comments.test.sh: all passed"
