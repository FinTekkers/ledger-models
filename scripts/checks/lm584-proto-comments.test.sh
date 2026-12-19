#!/usr/bin/env bash
# Tests lm584-proto-comments.sh (LM-584) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A rule moved off its own comment still fails: the
# checks are scoped. A placeholder for an unresolved choice fails. A mention
# of the new measures planted in a wrapper fails; the same mention in a test
# file, in Measure.java, in a generated binding or in a catalog mirror does
# not.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm584-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

measure=ledger-models-protos/fintekkers/models/position/measure.proto
inputs=ledger-models-protos/fintekkers/requests/valuation/product_inputs.proto
error=ledger-models-protos/fintekkers/requests/util/errors/error.proto
adr=docs/adr/credit_spread_measures.md
files=("$measure" "$inputs" "$error" "$adr")
java_measure=ledger-models-java/src/main/java/common/models/postion/Measure.java

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

# The wrapper folders hold only empty placeholders plus Measure.java: the
# scan is over whatever they contain.
fresh() {
  rm -rf "$tmp/root"
  for f in "${files[@]}" "$java_measure"; do
    mkdir -p "$(dirname "$tmp/root/$f")"
    cp "$repo/$f" "$tmp/root/$f"
  done
  mkdir -p "$tmp/root/ledger-models-python/fintekkers/wrappers" "$tmp/root/ledger-models-rust/fintekkers/wrappers" \
    "$tmp/root/ledger-models-javascript/node/wrappers"
}

# swap <file> <old> <new>: replace the one occurrence of a literal string.
swap() {
  OLD="$2" NEW="$3" perl -0pi -e '
    my $n = () = /\Q$ENV{OLD}\E/g;
    die "expected one match of: $ENV{OLD} (got $n)\n" unless $n == 1;
    s/\Q$ENV{OLD}\E/$ENV{NEW}/;
  ' "$tmp/root/$1"
}

# in_block <file> <declaration> <old> <new>: replace a literal string in the
# `//` lines directly above the line starting with <declaration> only.
in_block() {
  DECL="$2" OLD="$3" NEW="$4" perl -0pi -e '
    my @lines = split /^/m;
    my ($end) = grep { $lines[$_] =~ /^\s*\Q$ENV{DECL}\E/ } 0 .. $#lines;
    die "no declaration: $ENV{DECL}\n" unless defined $end;
    my $start = $end;
    $start-- while $start > 0 && $lines[$start - 1] =~ m{^\s*//};
    my $block = join "", @lines[$start .. $end - 1];
    $block =~ s/\Q$ENV{OLD}\E/$ENV{NEW}/ or die "not above $ENV{DECL}: $ENV{OLD}\n";
    $_ = join("", @lines[0 .. $start - 1]) . $block . join("", @lines[$end .. $#lines]);
  ' "$tmp/root/$1"
}

# plant <file> <line>: write a file holding one line.
plant() { mkdir -p "$(dirname "$tmp/root/$1")"; echo "$2" >"$tmp/root/$1"; }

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

# expect_block_fail <name> <message grep> <file> <declaration> <old> <new>
expect_block_fail() {
  fresh
  in_block "$3" "$4" "$5" "$6"
  expect_status "$1" "$2"
}

fresh
expect_pass "the real files"
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# ---------- metric 4: the curve comment ----------

curve='message SecurityBasedCurveInput {'
expect_block_fail "bills not zero points" 'bills as zero points' "$inputs" "$curve" \
  'Bills as zero points: a bill (TBILL, no coupon)' 'Bills: a bill (TBILL, no coupon)'
expect_block_fail "bootstrap not shortest-first" 'shortest-first bootstrap' "$inputs" "$curve" \
  'Bootstrap: shortest-first.' 'Bootstrap: any order.'
expect_block_fail "zero rates not CC" 'CC zero rates' "$inputs" "$curve" \
  'Zero rates: continuously compounded (CC)' 'Zero rates: annually compounded'
expect_block_fail "time not ACT/365F" 'ACT/365F' "$inputs" "$curve" \
  'Time: t is ACT/365F (Actual/365 Fixed) years' 'Time: t is ACT/360 years'
expect_block_fail "interpolation not linear-in-zero" 'linear-in-zero interpolation' "$inputs" "$curve" \
  'Interpolation: linear in zero rate between points (linear-in-zero)' 'Interpolation: log-linear in discount factor'
expect_block_fail "extrapolation not flat" 'flat extrapolation' "$inputs" "$curve" \
  'Extrapolation: flat at both ends' 'Extrapolation: linear at both ends'
expect_block_fail "QuantLib names dropped" 'PiecewiseLinearZero, Actual365Fixed and Continuous' "$inputs" "$curve" \
  'QuantLib reference: PiecewiseLinearZero (ZeroYield, Linear) with' 'QuantLib reference: a zero curve with'
expect_block_fail "errors no longer name the field" 'INVALID_ARGUMENT naming the field' "$inputs" "$curve" \
  'the request with INVALID_ARGUMENT naming the field:' 'the request:'
expect_block_fail "missing curve case dropped" 'covers a missing curve' "$inputs" "$curve" \
  '- a missing curve: names benchmark_curve;' '- a missing curve: skipped;'
expect_block_fail "fewer than 2 points case dropped" 'covers fewer than 2 points' "$inputs" "$curve" \
  '- fewer than 2 points: names benchmark_curve.points;' '- one point: a flat curve;'
expect_block_fail "duplicate maturity case dropped" 'covers a duplicate maturity' "$inputs" "$curve" \
  '- a duplicate maturity (two points with the same maturity_date): names' '- a duplicate maturity: the later point wins,'
expect_block_fail "order rule dropped" 'strictly ascending order rule' "$inputs" 'repeated SecurityCurvePoint points = 3;' \
  'Point order: strictly ascending by security maturity_date.' 'Point order: any; the engine sorts them.'
# Scoped: the flat rule moved from the curve header onto SecurityCurvePoint still fails.
fresh
in_block "$inputs" "$curve" 'Extrapolation: flat at both ends' 'Extrapolation: see SecurityCurvePoint'
in_block "$inputs" 'message SecurityCurvePoint {' 'A benchmark security and its market clean price' \
  'Extrapolation: flat at both ends. A benchmark security and its market clean price'
expect_status "flat rule only on SecurityCurvePoint" 'flat extrapolation'
expect_fail "benchmark_curve says Z-spread is not computed" 'still says Z-spread is not computed' "$inputs" \
  'SecurityBasedCurveInput specifies (LM-584).' 'SecurityBasedCurveInput specifies. When omitted, Z-spread is not computed.'
expect_fail "benchmark_curve drops INVALID_ARGUMENT" 'a missing curve is INVALID_ARGUMENT' "$inputs" \
  'the request fails with INVALID_ARGUMENT naming benchmark_curve.' 'the measures are absent.'
expect_block_fail "placeholder in the curve comment" 'the curve comment holds an unresolved choice' "$inputs" "$curve" \
  'Extrapolation: flat at both ends' 'Extrapolation: flat at both ends (TBD)'

# ---------- metric 5: each measure comment ----------

for decl in 'Z_SPREAD = 35;' 'G_SPREAD = 36;' 'CS01 = 37;'; do
  m="${decl%% *}"
  for label in 'Formula:' 'Units:' 'Sign:' 'QuantLib reference:' 'Curve:' 'Applicability:'; do
    expect_block_fail "$m loses $label" "the $m comment has no \"$label\" line" "$measure" "$decl" \
      "// $label" "// ${label%:} ->"
  done
  expect_block_fail "$m drops the workout flows" "the $m comment no longer uses the YTW workout flows" "$measure" "$decl" \
    'use the YTW workout flows' 'use the maturity flows'
  expect_block_fail "$m drops the no-call warning" "the $m comment no longer warns NO_CALL_AFTER_SETTLEMENT" "$measure" "$decl" \
    'gets NO_CALL_AFTER_SETTLEMENT' 'gets WARNING'
  expect_block_fail "$m CALLABLE_WITHOUT_SCHEDULE sentence changed" \
    "the $m comment no longer states YIELD_TO_WORST's CALLABLE_WITHOUT_SCHEDULE case" "$measure" "$decl" \
    'absent and summary.errors gets CALLABLE_WITHOUT_SCHEDULE.' 'UNSET and summary.errors gets CALLABLE_WITHOUT_SCHEDULE.'
  expect_block_fail "$m says UNIMPLEMENTED" "the $m comment names UNIMPLEMENTED" "$measure" "$decl" \
    'silent fallback to the maturity flows.' 'silent fallback to the maturity flows. With no workout: UNIMPLEMENTED.'
  expect_block_fail "$m drops the v1 scope" "the $m comment no longer says CONVERTIBLE_BOND and COCO are unsupported in v1" \
    "$measure" "$decl" 'CONVERTIBLE_BOND and COCO' 'CONVERTIBLE_BOND'
  expect_block_fail "$m drops PiecewiseLinearZero" "the $m comment no longer names PiecewiseLinearZero" "$measure" "$decl" \
    'PiecewiseLinearZero curve' 'zero curve'
  expect_block_fail "$m drops the curve's INVALID_ARGUMENT" \
    "the $m comment no longer says a missing or invalid curve is INVALID_ARGUMENT" "$measure" "$decl" \
    'INVALID_ARGUMENT naming the' 'an error naming the'
  for placeholder in 'Option 1a' 'Option 2b' 'pending' 'TBD' 'ruling'; do
    expect_block_fail "$m holds \"$placeholder\"" "the $m comment holds an unresolved choice" "$measure" "$decl" \
      'Sign: ' "Sign ($placeholder): "
  done
done
# Scoped: the CALLABLE_WITHOUT_SCHEDULE sentence broken in CS01 only; the
# other two still have it and still pass that check.
fresh
in_block "$measure" 'CS01 = 37;' 'absent and summary.errors gets CALLABLE_WITHOUT_SCHEDULE.' \
  'absent and summary.errors gets WARNING.'
out="$("$check" "$tmp/root" 2>&1)" || true
if grep -qF "the CS01 comment no longer states YIELD_TO_WORST's" <<<"$out" \
    && ! grep -qE "the (Z_SPREAD|G_SPREAD) comment" <<<"$out"; then
  ok "fails: CS01 only, naming CS01 only"
else
  bad "fails: CS01 only, naming CS01 only" "$out"
fi

expect_block_fail "Z_SPREAD drops zSpread" 'no longer names BondFunctions::zSpread' "$measure" 'Z_SPREAD = 35;' \
  'BondFunctions::zSpread' 'a root finder'
expect_block_fail "Z_SPREAD drops the time base" 'no longer states its time base' "$measure" 'Z_SPREAD = 35;' \
  'Time base: t is ACT/365F years' 'Time base: t is ACT/360 years'
expect_block_fail "Z_SPREAD drops the settlement divisor" 'divided by the settlement discount factor' "$measure" 'Z_SPREAD = 35;' \
  'divided by the settlement' 'scaled by the settlement'
expect_block_fail "Z_SPREAD drops the price basis" 'no longer states its price basis' "$measure" 'Z_SPREAD = 35;' \
  'so both sides are per 100 face.' 'per unit of face.'
expect_block_fail "G_SPREAD drops the zero-coupon compounding" 'no longer states the zero-coupon compounding' \
  "$measure" 'G_SPREAD = 36;' 'Zero-coupon bonds: f = 1 (annual compounding)' 'Zero-coupon bonds: f = 2'
expect_block_fail "CS01 one-sided" 'no longer states the symmetric 1bp bump' "$measure" 'CS01 = 37;' \
  'CS01 = (PV(z − 0.0001) − PV(z + 0.0001)) / 2 × face' 'CS01 = (PV(z) − PV(z + 0.0001)) × face'
expect_block_fail "CS01 units per 100 face" 'no longer states DV01 units' "$measure" 'CS01 = 37;' \
  'Units: Dollars per basis point, as DV01.' 'Units: per 100 face.'
expect_fail "Z_SPREAD renumbered" 'measure.proto has no Z_SPREAD = 35' "$measure" 'Z_SPREAD = 35;' 'Z_SPREAD = 38;'

# ---------- error.proto ----------

expect_fail "CALLABLE_WITHOUT_SCHEDULE drops the measures" 'CALLABLE_WITHOUT_SCHEDULE comment no longer names' "$error" \
  'Z_SPREAD, G_SPREAD and CS01 are absent too (LM-584).' 'See LM-584.'
expect_fail "NO_CALL_AFTER_SETTLEMENT drops the measures" 'NO_CALL_AFTER_SETTLEMENT comment no longer names' "$error" \
  'Z_SPREAD, G_SPREAD and CS01 use the maturity flows (LM-584).' 'See LM-584.'

# ---------- the ADR ----------

fresh
rm "$tmp/root/$adr"
expect_status "ADR missing" 'docs/adr/credit_spread_measures.md is missing'
expect_fail "ADR has no stale-branch section" 'no "## Stale branch" section' "$adr" '## Stale branch' '## Old branch'
expect_fail "ADR stale branch not closed" 'salvaged and closed' "$adr" '**salvaged and
closed**' '**kept open**'
for placeholder in 'pending' 'TBD' 'Option 1a' 'ruling'; do
  expect_fail "ADR decision holds \"$placeholder\"" 'an ADR "## Decision" section holds an unresolved choice' "$adr" \
    '`G_SPREAD = YIELD_TO_WORST − r_f(T_w)`' "\`G_SPREAD = YIELD_TO_WORST − r_f(T_w)\` ($placeholder)"
done
# A placeholder outside the decision sections does not count.
fresh
swap "$adr" 'The proto comments are the spec' 'After the owner ruling, the proto comments are the spec'
expect_pass "a placeholder word outside the decision sections"

# ---------- guardrail 4: no spread solving in the wrappers ----------

for planted in \
  'ledger-models-java/src/main/java/common/models/security/CreditSpreads.java:double z = solve(MeasureProto.Z_SPREAD);' \
  'ledger-models-python/fintekkers/wrappers/models/security/z_spread.py:def cs01(z): return MeasureProto.CS01' \
  'ledger-models-rust/fintekkers/wrappers/models/z_spread.rs:fn g(r: &R) -> MeasureProto { MeasureProto::GSpread }' \
  'ledger-models-javascript/node/wrappers/models/security/z_spread.ts:export const M = MeasureProto.G_SPREAD;'; do
  fresh
  plant "${planted%%:*}" "${planted#*:}"
  expect_status "a wrapper names a new measure (${planted%%:*})" "wrapper ${planted%%:*} names a credit spread measure"
done
fresh
plant ledger-models-javascript/node/wrappers/models/security/z_spread.test.ts 'MeasureProto.Z_SPREAD'
plant ledger-models-python/fintekkers/wrappers/test_z_spread.py 'MeasureProto.CS01'
plant ledger-models-rust/fintekkers/wrappers/z_spread_test.rs 'MeasureProto::ZSpread'
expect_pass "test files may name the new measures"
# Generated bindings and catalog mirrors sit outside the wrapper folders.
fresh
plant ledger-models-java/generated-src/main/java/fintekkers/models/position/MeasureProto.java 'Z_SPREAD(35), G_SPREAD(36), CS01(37),'
plant ledger-models-java/src/main/resources/catalog/measures.json '{"name": "CS01"}'
plant ledger-models-rust/fintekkers.models.position.rs 'ZSpread = 35, GSpread = 36, Cs01 = 37,'
plant ledger-models-python/fintekkers/models/position/measure_pb2.pyi 'Z_SPREAD: MeasureProto'
plant ledger-models-python/fintekkers/catalog/measures.json '{"name": "G_SPREAD"}'
plant ledger-models-javascript/node/fintekkers/models/position/measure_pb.js 'Z_SPREAD: 35,'
plant ledger-models-javascript/catalog/measures.json '{"name": "Z_SPREAD"}'
expect_pass "generated bindings and catalog mirrors may name the new measures"
fresh
rm -rf "$tmp/root/ledger-models-rust/fintekkers/wrappers"
expect_status "a wrapper folder is missing" 'wrapper folder ledger-models-rust/fintekkers/wrappers is missing'

if [ "$failures" -gt 0 ]; then
  echo "lm584-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm584-proto-comments.test.sh: all passed"
