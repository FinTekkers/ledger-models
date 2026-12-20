#!/usr/bin/env bash
# LM-584: the proto comments are the spec for Z_SPREAD, G_SPREAD and CS01
# and for the Treasury curve they use (valuation-service codes to them), the
# ADR records the decisions and the stale branch, and ledger-models computes
# none of the measures. Fails when:
#   - measure.proto: a Z_SPREAD = 36, G_SPREAD = 37 or CS01 = 38 comment lacks
#     one of its labelled lines (Formula, Units, Sign, QuantLib reference,
#     Curve, Callable rule, Applicability), the YTW workout-flow rule, the
#     NO_CALL_AFTER_SETTLEMENT case, YIELD_TO_WORST's CALLABLE_WITHOUT_SCHEDULE
#     sentence or the CONVERTIBLE_BOND and COCO v1 scope; names UNIMPLEMENTED;
#     or holds an unresolved choice (Option 1a/1b/2a/2b, pending, TBD,
#     ruling). Z_SPREAD must state its time base, price basis and zSpread;
#     G_SPREAD the zero-coupon compounding; CS01 DV01's units and sign;
#   - product_inputs.proto: the SecurityBasedCurveInput comment lacks bills as
#     zero points, the shortest-first bootstrap, CC zero rates, ACT/365F,
#     linear-in-zero interpolation, flat extrapolation, the QuantLib names or
#     an INVALID_ARGUMENT case (missing curve, fewer than 2 points, duplicate
#     maturity, each naming the field); the points comment lacks the
#     strictly ascending order rule; benchmark_curve still says Z-spread is
#     not computed;
#   - error.proto: CALLABLE_WITHOUT_SCHEDULE or NO_CALL_AFTER_SETTLEMENT no
#     longer names the three measures;
#   - docs/adr/credit_spread_measures.md is missing, has no "## Stale branch"
#     section saying "salvaged and closed", or a "## Decision" section holds
#     an unresolved choice;
#   - a hand-written wrapper file names the new measures (no spread solving
#     in ledger-models: valuation-service owns it). Only
#     common/models/postion/Measure.java, the Java Measure enum, may.
# Usage: lm584-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
protos="$root/ledger-models-protos/fintekkers"
measure="$protos/models/position/measure.proto"
inputs="$protos/requests/valuation/product_inputs.proto"
error="$protos/requests/util/errors/error.proto"
adr="$root/docs/adr/credit_spread_measures.md"
fail=0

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

problem() { echo "lm584-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# unresolved <text> <where>: no placeholder for a choice still to be made.
unresolved() {
  local hit
  if hit="$(grep -m1 -oiwE 'Option [12][ab]|pending|TBD|ruling' <<<"$1")"; then
    problem "$2 holds an unresolved choice (${hit%%$'\n'*})"
  fi
}

no_schedule='Callable with an empty or make-whole-only call_schedule: the measure is absent and summary.errors gets CALLABLE_WITHOUT_SCHEDULE.'
workout='Callable rule (as YIELD_TO_WORST): use the YTW workout flows, the flows to ValuationResponseProto.yield_to_worst_date'
scope='Applicability: CORP_BOND, MUNI_BOND and AGENCY. CONVERTIBLE_BOND and COCO are unsupported in v1.'
curve_line='Curve: BondInput.benchmark_curve (SecurityBasedCurveInput)'

declare -A number=([Z_SPREAD]=36 [G_SPREAD]=37 [CS01]=38)
declare -A text
for m in Z_SPREAD G_SPREAD CS01; do
  if ! text[$m]="$(above "$measure" "$m = ${number[$m]};")"; then
    problem "measure.proto has no $m = ${number[$m]}"
    continue
  fi
  t="${text[$m]}"
  for label in 'Formula:' 'Units:' 'Sign:' 'QuantLib reference:' 'Curve:' 'Callable rule' 'Applicability:'; do
    need "$t" " $label" "the $m comment has no \"$label\" line"
  done
  need "$t" "$workout" "the $m comment no longer uses the YTW workout flows"
  need "$t" 'No call left after settlement: the maturity flows' "the $m comment no longer says what it uses when no call is left after settlement"
  need "$t" 'summary.warnings gets NO_CALL_AFTER_SETTLEMENT' "the $m comment no longer warns NO_CALL_AFTER_SETTLEMENT"
  need "$t" "$no_schedule" "the $m comment no longer states YIELD_TO_WORST's CALLABLE_WITHOUT_SCHEDULE case"
  need "$t" "$curve_line" "the $m comment no longer names benchmark_curve as its curve"
  need "$t" 'INVALID_ARGUMENT naming the field' "the $m comment no longer says a missing or invalid curve is INVALID_ARGUMENT"
  need "$t" "$scope" "the $m comment no longer says CONVERTIBLE_BOND and COCO are unsupported in v1"
  need "$t" 'PiecewiseLinearZero' "the $m comment no longer names PiecewiseLinearZero"
  if grep -qF 'UNIMPLEMENTED' <<<"$t"; then
    problem "the $m comment names UNIMPLEMENTED: the callable rule is YIELD_TO_WORST's (absent, CALLABLE_WITHOUT_SCHEDULE)"
  fi
  unresolved "$t" "the $m comment"
done

if [ -n "${text[Z_SPREAD]:-}" ]; then
  t="${text[Z_SPREAD]}"
  need "$t" 'BondFunctions::zSpread' 'the Z_SPREAD comment no longer names BondFunctions::zSpread'
  need "$t" 'Time base: t is ACT/365F years from SecurityBasedCurveInput.reference_date' \
    'the Z_SPREAD comment no longer states its time base (reference_date against settlement)'
  need "$t" 'divided by the settlement discount factor' \
    'the Z_SPREAD comment no longer says flows are divided by the settlement discount factor'
  need "$t" 'so both sides are per 100 face' 'the Z_SPREAD comment no longer states its price basis (per 100 face)'
  need "$t" 'Sign: positive when the bond is cheaper than the Treasury curve' 'the Z_SPREAD comment no longer states its sign'
fi
if [ -n "${text[G_SPREAD]:-}" ]; then
  t="${text[G_SPREAD]}"
  need "$t" 'GSpread = YIELD_TO_WORST − r_f(T_w)' 'the G_SPREAD comment no longer defines GSpread against YIELD_TO_WORST'
  need "$t" 'Zero-coupon bonds: f = 1 (annual compounding)' \
    'the G_SPREAD comment no longer states the zero-coupon compounding'
fi
if [ -n "${text[CS01]:-}" ]; then
  t="${text[CS01]}"
  need "$t" 'CS01 = (PV(z − 0.0001) − PV(z + 0.0001)) / 2 × face' 'the CS01 comment no longer states the symmetric 1bp bump'
  need "$t" 'Units: Dollars per basis point, as DV01.' 'the CS01 comment no longer states DV01 units'
  need "$t" 'Sign: positive for a long position' 'the CS01 comment no longer states its sign'
fi

# The curve spec on SecurityBasedCurveInput.
curve="$(above "$inputs" 'message SecurityBasedCurveInput [{]')" || problem 'product_inputs.proto has no SecurityBasedCurveInput'
need "$curve" 'Bills as zero points: a bill (TBILL, no coupon)' 'the curve comment no longer treats bills as zero points'
need "$curve" 'Bootstrap: shortest-first.' 'the curve comment no longer states the shortest-first bootstrap'
need "$curve" 'Zero rates: continuously compounded (CC)' 'the curve comment no longer states CC zero rates'
need "$curve" 'Time: t is ACT/365F (Actual/365 Fixed) years from reference_date' 'the curve comment no longer states ACT/365F'
need "$curve" 'Interpolation: linear in zero rate between points (linear-in-zero)' \
  'the curve comment no longer states linear-in-zero interpolation'
need "$curve" 'Extrapolation: flat at both ends' 'the curve comment no longer states flat extrapolation'
need "$curve" 'QuantLib reference: PiecewiseLinearZero (ZeroYield, Linear) with Actual365Fixed and Continuous compounding' \
  'the curve comment no longer names PiecewiseLinearZero, Actual365Fixed and Continuous'
need "$curve" 'each of these fails the request with INVALID_ARGUMENT naming the field' \
  'the curve comment no longer says each error is INVALID_ARGUMENT naming the field'
need "$curve" '- a missing curve: names benchmark_curve;' 'the curve comment no longer covers a missing curve'
need "$curve" '- fewer than 2 points: names benchmark_curve.points;' 'the curve comment no longer covers fewer than 2 points'
need "$curve" '- a duplicate maturity (two points with the same maturity_date): names benchmark_curve.points;' \
  'the curve comment no longer covers a duplicate maturity'
unresolved "$curve" 'the curve comment'
points="$(above "$inputs" 'repeated SecurityCurvePoint points = 3;' SecurityBasedCurveInput)" \
  || problem 'SecurityBasedCurveInput.points = 3 is gone'
need "$points" 'Point order: strictly ascending by security maturity_date. Points out of order return INVALID_ARGUMENT naming benchmark_curve.points' \
  'the points comment no longer states the strictly ascending order rule'
bench="$(above "$inputs" 'SecurityBasedCurveInput benchmark_curve = 10;' BondInput)" \
  || problem 'BondInput.benchmark_curve = 10 is gone'
if grep -qF 'Z-spread is not computed' <<<"$bench"; then
  problem 'the benchmark_curve comment still says Z-spread is not computed'
fi
need "$bench" 'INVALID_ARGUMENT naming benchmark_curve' 'the benchmark_curve comment no longer says a missing curve is INVALID_ARGUMENT'

cws="$(above "$error" 'CALLABLE_WITHOUT_SCHEDULE = 2;')" || problem 'error.proto has no CALLABLE_WITHOUT_SCHEDULE = 2'
need "$cws" 'Z_SPREAD, G_SPREAD and CS01 are absent too' \
  'the CALLABLE_WITHOUT_SCHEDULE comment no longer names Z_SPREAD, G_SPREAD and CS01'
ncas="$(above "$error" 'NO_CALL_AFTER_SETTLEMENT = 3;')" || problem 'error.proto has no NO_CALL_AFTER_SETTLEMENT = 3'
need "$ncas" 'Z_SPREAD, G_SPREAD and CS01 use the maturity flows' \
  'the NO_CALL_AFTER_SETTLEMENT comment no longer names Z_SPREAD, G_SPREAD and CS01'

# The ADR: the stale-branch outcome and no unresolved decision.
if [ ! -f "$adr" ]; then
  problem 'docs/adr/credit_spread_measures.md is missing'
else
  stale="$(sed -n '/^## Stale branch$/,/^## /p' "$adr")"
  if [ -z "$stale" ]; then
    problem 'docs/adr/credit_spread_measures.md has no "## Stale branch" section'
  else
    need "$(tr '\n' ' ' <<<"$stale" | tr -s ' ')" 'salvaged and closed' \
      'the ADR "## Stale branch" section no longer says the branch was salvaged and closed'
  fi
  decisions="$(awk '/^## /{ on = ($0 ~ /^## Decision/) } on' "$adr")"
  [ -n "$decisions" ] || problem 'docs/adr/credit_spread_measures.md has no "## Decision" section'
  unresolved "$decisions" 'an ADR "## Decision" section'
fi

# No spread solving in the wrappers: hand-written code never names the new
# measures. Tests, source maps and the Java Measure enum don't count. Java
# scans src/main/java: the catalog JSON under src/main/resources is mirrored
# data; generated bindings are outside these folders.
wrappers=(
  "$root/ledger-models-java/src/main/java"
  "$root/ledger-models-python/fintekkers/wrappers"
  "$root/ledger-models-rust/fintekkers/wrappers"
  "$root/ledger-models-javascript/node/wrappers"
)
for dir in "${wrappers[@]}"; do
  [ -d "$dir" ] || problem "wrapper folder ${dir#"$root"/} is missing"
done
hits="$(grep -rlE 'Z_SPREAD|G_SPREAD|CS01|ZSpread|GSpread|Cs01' \
    --exclude='*.test.*' --exclude='*_test.*' --exclude='test_*' --exclude='*.map' "${wrappers[@]}" 2>/dev/null \
  | grep -vF "$root/ledger-models-java/src/main/java/common/models/postion/Measure.java" || true)"
if [ -n "$hits" ]; then
  while IFS= read -r hit; do
    problem "wrapper ${hit#"$root"/} names a credit spread measure: ledger-models computes no spreads (valuation-service owns it)"
  done <<<"$hits"
fi

exit "$fail"
