#!/usr/bin/env bash
# Tests lm551-proto-comments.sh (LM-551) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A rule moved off its own comment still fails: the
# checks are scoped. A mention of the new names planted in a wrapper fails;
# the same mention in a test file or in Measure.java does not.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm551-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

measure=ledger-models-protos/fintekkers/models/position/measure.proto
error=ledger-models-protos/fintekkers/requests/util/errors/error.proto
response=ledger-models-protos/fintekkers/requests/valuation/valuation_response.proto
adr=docs/adr/call_yields_response.md
files=("$measure" "$error" "$response" "$adr")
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

fresh
expect_pass "the real files"
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

expect_fail "next call no longer first non-make-whole after settlement" 'first non-make-whole call after settlement' "$measure" \
  '// Yield to next call (LM-551): the yield to the first non-make-whole call
  // after settlement.' '// Yield to next call (LM-551): the yield to the first call.'
expect_fail "MAKE_WHOLE included in worst" 'MAKE_WHOLE is excluded from worst' "$measure" \
  'MAKE_WHOLE is excluded from worst: a MAKE_WHOLE entry' 'MAKE_WHOLE is included in worst: a MAKE_WHOLE entry'
for m in YIELD_TO_WORST YIELD_TO_NEXT_CALL; do
  # Break the rule in one measure's comment only: the other still has it.
  fresh
  perl -0pi -e '
    s{(// No call left after settlement \(no non-make-whole call candidate is left\n  //   after settlement under CallTypeProto.s rules\): the measure equals\n  //   )YIELD_TO_MATURITY((?:(?!= \d+;).)*?'"$m"' = )}{${1}0$2}s
      or die "no-call rule not found above '"$m"'\n";
  ' "$tmp/root/$measure"
  expect_status "$m no-call-left rule changed" "the $m comment no longer says what is returned when no call is left"
  fresh
  perl -0pi -e '
    s{(absent and summary\.errors gets )CALLABLE_WITHOUT_SCHEDULE((?:(?!= \d+;).)*?'"$m"' = )}{${1}WARNING$2}s
      or die "no-schedule rule not found above '"$m"'\n";
  ' "$tmp/root/$measure"
  expect_status "$m no-schedule rule changed" "the $m comment no longer states the CALLABLE_WITHOUT_SCHEDULE case"
done

expect_fail "CALLABLE_WITHOUT_SCHEDULE drops make-whole-only" 'empty and a make-whole-only schedule' "$error" \
  'Covers an empty call_schedule and a schedule with only
  // MAKE_WHOLE entries' 'Covers an empty call_schedule'
# Scoped: the sentence moved onto WARNING still fails.
fresh
swap "$error" 'Covers an empty call_schedule and a schedule with only
  // MAKE_WHOLE entries' 'Covers an empty call_schedule'
swap "$error" '  WARNING = 1;' '  // Covers an empty call_schedule and a schedule with only MAKE_WHOLE entries.
  WARNING = 1;'
expect_status "make-whole-only sentence only on WARNING" 'empty and a make-whole-only schedule'
expect_fail "NO_CALL_AFTER_SETTLEMENT meaning changed" 'no non-make-whole call candidate is left after settlement' "$error" \
  'no non-make-whole call candidate is left after
  // settlement under CallTypeProto'"'"'s rules' 'the bond is not callable'

expect_fail "call_yields renumbered" 'call_yields = 70 is gone' "$response" \
  'call_yields = 70;' 'call_yields = 72;'
expect_fail "yield_to_worst_date removed" 'yield_to_worst_date = 71 is gone' "$response" \
  'fintekkers.models.util.LocalDateProto yield_to_worst_date = 71;' ''
expect_fail "maturity no longer last" 'maturity is the last entry' "$response" \
  'Maturity is always the last entry.' 'Maturity is the first entry.'
expect_fail "call_type no longer CallTypeProto" "no longer LM-550's CallTypeProto" "$response" \
  'fintekkers.models.security.bond.CallTypeProto call_type = 3;' 'string call_type = 3;'

expect_fail "ADR section removed" 'no "Fields 70 and 71 on ValuationResponseProto" section' "$adr" \
  '### Fields 70 and 71 on ValuationResponseProto' '### Response fields'
expect_fail "ADR section drops field 71" 'no longer covers yield_to_worst_date = 71' "$adr" \
  'fintekkers.models.util.LocalDateProto yield_to_worst_date = 71;' 'fintekkers.models.util.LocalDateProto worst_date = 71;'

for planted in \
  'ledger-models-java/src/main/java/common/models/security/CallYields.java:List<CallYieldProto> yields;' \
  'ledger-models-python/fintekkers/wrappers/models/security/call_yields.py:def worst(response): return response.call_yields' \
  'ledger-models-rust/fintekkers/wrappers/models/call_yields.rs:fn worst(r: &R) -> Option<LocalDateProto> { r.yield_to_worst_date.clone() }' \
  'ledger-models-javascript/node/wrappers/models/security/call_yields.ts:export const M = MeasureProto.YIELD_TO_NEXT_CALL;'; do
  fresh
  plant "${planted%%:*}" "${planted#*:}"
  expect_status "a wrapper names the new fields (${planted%%:*})" "wrapper ${planted%%:*} names a call-yield measure or field"
done
fresh
plant ledger-models-javascript/node/wrappers/models/security/call_yields.test.ts 'getCallYieldsList();'
plant ledger-models-python/fintekkers/wrappers/test_call_yields.py 'response.call_yields'
expect_pass "test files may name the new fields"
fresh
rm -rf "$tmp/root/ledger-models-rust/fintekkers/wrappers"
expect_status "a wrapper folder is missing" 'wrapper folder ledger-models-rust/fintekkers/wrappers is missing'

if [ "$failures" -gt 0 ]; then
  echo "lm551-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm551-proto-comments.test.sh: all passed"
