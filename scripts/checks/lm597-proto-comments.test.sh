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

# MbsInput header: allocation, the four inputs, errors, WAL.
expect_fail "header drops the 10-11 allocation" 'no longer says 10-11 are taken by LM-597' "$inputs" \
  'Taken: 10-11 (LM-597: psa_speed_override,' 'Taken: 10-12 (LM-597: psa_speed_override,'
expect_fail "header drops 12-19 free" 'no longer says 12-19 are still free for LM-596' "$inputs" \
  'Still free: 12-19, kept for LM-596' 'Still free: 13-19, kept for LM-596'
expect_fail "header drops the speed mapping" 'no longer maps speed to psa_speed_override' "$inputs" \
  '//   - speed: psa_speed_override;' '//   - speed: psa_speed_override or mbs_extension.psa_speed;'
expect_fail "header drops the factor mapping" 'no longer maps factor' "$inputs" \
  '//   - factor: security.mbs_extension.current_factor;' '//   - factor: optional;'
expect_fail "header drops the term mapping" 'no longer maps term' "$inputs" \
  '//   - term: security.mbs_extension.wam and security.bond_details.maturity_date;' '//   - term: security.bond_details.maturity_date;'
expect_fail "header drops the price mapping" 'no longer maps price' "$inputs" \
  '//   - price: clean_price or model_yield.' '//   - price: clean_price.'
expect_fail "header drops INVALID_ARGUMENT" 'a missing speed, factor, term or price is INVALID_ARGUMENT' "$inputs" \
  '// A missing speed, factor, term or price is INVALID_ARGUMENT, naming the' '// A missing speed, factor, term or price is FAILED_PRECONDITION, naming the'
expect_fail "header allows a default speed" 'header no longer says never a default speed' "$inputs" \
  '// field. There is never a default speed and never a fallback to bullet' '// field. There is a default speed (100) and never a fallback to bullet'
expect_fail "header drops WAL in years" 'header no longer names WEIGHTED_AVERAGE_LIFE in years' "$inputs" \
  '// pricing. WAL is reported with the WEIGHTED_AVERAGE_LIFE measure (LM-595),
// in years;' '// pricing. WAL is reported with the WEIGHTED_AVERAGE_LIFE measure (LM-595),
// in months;'

# psa_speed_override.
expect_fail "psa_speed_override as a fraction" 'no longer says percent (150 = 150% PSA)' "$inputs" \
  '// PSA prepayment speed the MBS model runs at, in percent of the PSA
  // benchmark: 150 = 150% PSA,' '// PSA prepayment speed the MBS model runs at, as a fraction of the PSA
  // benchmark: 1.5 = 150% PSA,'
expect_fail "psa_speed_override drops not-a-multiplier" 'no longer says it is not a fraction or multiplier' "$inputs" \
  'A percent, not a decimal
  // fraction and not a multiplier' 'A percent'
expect_fail "psa_speed_override drops precedence" 'no longer says it takes precedence over mbs_extension.psa_speed' "$inputs" \
  '// Takes precedence over security.mbs_extension.psa_speed, which is never' '// Falls back to security.mbs_extension.psa_speed, which is never'
expect_fail "psa_speed_override reads the fallback" 'no longer says psa_speed is never read as a fallback' "$inputs" \
  'which is never
  // read as a fallback:' 'which is
  // read as a fallback:'
expect_fail "psa_speed_override unset not an error" 'no longer says unset is INVALID_ARGUMENT' "$inputs" \
  '// Unset is INVALID_ARGUMENT for a model price:' '// Unset uses 100% PSA for a model price:'
expect_fail "psa_speed_override allows bullet pricing" 'psa_speed_override comment no longer says never a default speed' "$inputs" \
  '// speed and never a fallback to bullet pricing.
  // The speed used comes back' '// speed and a fallback to bullet pricing.
  // The speed used comes back'
expect_fail "psa_speed_override drops WAL" 'psa_speed_override comment no longer names WEIGHTED_AVERAGE_LIFE' "$inputs" \
  '// at this speed is the WEIGHTED_AVERAGE_LIFE measure (LM-595), in years.' '// at this speed is a measure.'
expect_fail "psa_speed_override renumbered" 'psa_speed_override = 10 is gone' "$inputs" \
  'psa_speed_override = 10;' 'psa_speed_override = 12;'

# model_yield.
expect_fail "model_yield in percent" 'no longer says decimal fraction (0.045 = 4.5%)' "$inputs" \
  '// Yield the MBS model prices at, as a decimal fraction (0.045 = 4.5%).' '// Yield the MBS model prices at, in percent (4.5 = 4.5%).'
expect_fail "model_yield convention dropped" 'no longer names the bond-equivalent, semi-annual convention' "$inputs" \
  '// Bond-equivalent yield: semi-annual compounding of the monthly cash flows' '// A yield on the monthly cash flows'
expect_fail "both-set precedence dropped" 'no longer says what happens when clean_price is also set' "$inputs" \
  'model_yield drives the
  // model price and clean_price stays the market price' 'clean_price wins'
expect_fail "neither set not an error" 'no longer says neither set is INVALID_ARGUMENT' "$inputs" \
  '// the other and the request is not rejected. With neither set the request
  // is INVALID_ARGUMENT:' '// the other and the request is not rejected. With neither set the request
  // is priced as a bullet:'
expect_fail "model_yield renumbered" 'model_yield = 11 is gone' "$inputs" \
  'model_yield = 11;' 'model_yield = 13;'

# psa_speed_used.
expect_fail "psa_speed_used as a fraction" 'psa_speed_used comment no longer says percent' "$response" \
  '// PSA prepayment speed the MBS model ran at (LM-597), in percent of the
  // PSA benchmark: 150 = 150% PSA.' '// PSA prepayment speed the MBS model ran at (LM-597), as a multiplier.'
expect_fail "psa_speed_used only on model_yield requests" 'no longer says it is set whenever the model runs' "$response" \
  '// Set whenever the MBS model runs, including on a clean_price-only
  // request:' '// Set only when model_yield is set:'
expect_fail "psa_speed_used set with no price" 'no longer says unset with no model price' "$response" \
  '// Unset when no model price was produced' '// Set to 0 when no model price was produced'
expect_fail "psa_speed_used on non-MBS" 'no longer says unset for non-MBS products' "$response" \
  '// than MBS. See docs/adr/mbs_prepayment_inputs.md.' '// than MBS, except bonds. See docs/adr/mbs_prepayment_inputs.md.'
expect_fail "psa_speed_used allows a default" 'psa_speed_used comment no longer says never a default speed' "$response" \
  '// MbsInput.psa_speed_override; never a default speed.' '// MbsInput.psa_speed_override, else 100.'
expect_fail "psa_speed_used renumbered" 'psa_speed_used = 90 is gone' "$response" \
  'psa_speed_used = 90;' 'psa_speed_used = 91;'
# Scoped: the precedence sentence moved onto model_yield still fails psa_speed_override.
fresh
swap "$inputs" '  // Takes precedence over security.mbs_extension.psa_speed, which is never
  // read as a fallback: its unit is not pinned ("PSA model multiplier").' '  // Its unit is pinned below.'
swap "$inputs" '  // Yield the MBS model prices at,' '  // Takes precedence over security.mbs_extension.psa_speed, which is never read as a fallback.
  // Yield the MBS model prices at,'
expect_status "precedence sentence only on model_yield" 'no longer says it takes precedence over mbs_extension.psa_speed'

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
for name in psa_speed_override model_yield psa_speed_used MbsExtensionProto.wac percent fraction; do
  fresh
  NAME="$name" perl -pi -e 's/\Q$ENV{NAME}\E/REDACTED/g' "$tmp/root/$adr"
  expect_status "ADR drops $name" "no longer names $name"
done
expect_fail "ADR drops the 10/11 versus 12+ split" 'no longer states the 10/11 versus 12+ split' "$adr" \
  'LM-597 takes `10` and `11` only; LM-596 takes `12` upward.' 'LM-597 and LM-596 share 10-19.'

if [ "$failures" -gt 0 ]; then
  echo "lm597-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm597-proto-comments.test.sh: all passed"
