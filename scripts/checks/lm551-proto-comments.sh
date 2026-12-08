#!/usr/bin/env bash
# LM-551: the proto comments are the spec for yield to worst and yield to
# next call (VS-199 codes to them), the ADR covers the new response fields,
# and ledger-models adds no yield solving or call-date selection. Fails when:
#   - measure.proto: the YIELD_TO_NEXT_CALL comment no longer says it is the
#     first non-make-whole call after settlement; either measure's comment no
#     longer states what is returned when no call is left after settlement,
#     or the CALLABLE_WITHOUT_SCHEDULE case; the YIELD_TO_WORST comment no
#     longer says MAKE_WHOLE is excluded from worst;
#   - error.proto: the CALLABLE_WITHOUT_SCHEDULE comment no longer covers an
#     empty schedule and a make-whole-only schedule, or the
#     NO_CALL_AFTER_SETTLEMENT comment no longer says no non-make-whole call
#     candidate is left after settlement (wording widened by LM-556);
#   - valuation_response.proto: call_yields = 70 or yield_to_worst_date = 71
#     is gone, the call_yields comment no longer says maturity is the last
#     entry, or CallYieldProto.call_type is no longer LM-550's CallTypeProto;
#   - docs/adr/call_yields_response.md: no section on fields 70 and 71;
#   - a hand-written wrapper file mentions the new measures or fields (no
#     yield solving or call-date selection in ledger-models: VS-199 owns it).
#     Only common/models/postion/Measure.java, the Java Measure enum, may.
# Usage: lm551-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
protos="$root/ledger-models-protos/fintekkers"
measure="$protos/models/position/measure.proto"
error="$protos/requests/util/errors/error.proto"
response="$protos/requests/valuation/valuation_response.proto"
adr="$root/docs/adr/call_yields_response.md"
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

problem() { echo "lm551-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

no_call='No call left after settlement (no non-make-whole call candidate is left after settlement under CallTypeProto'"'"'s rules): the measure equals YIELD_TO_MATURITY'
no_schedule='Callable with an empty or make-whole-only call_schedule: the measure is absent and summary.errors gets CALLABLE_WITHOUT_SCHEDULE.'

ytw="$(above "$measure" 'YIELD_TO_WORST = 33;')" || problem 'measure.proto has no YIELD_TO_WORST = 33'
need "$ytw" 'MAKE_WHOLE is excluded from worst' \
  'the YIELD_TO_WORST comment no longer says MAKE_WHOLE is excluded from worst'
need "$ytw" "$no_call" 'the YIELD_TO_WORST comment no longer says what is returned when no call is left after settlement'
need "$ytw" "$no_schedule" 'the YIELD_TO_WORST comment no longer states the CALLABLE_WITHOUT_SCHEDULE case'

ync="$(above "$measure" 'YIELD_TO_NEXT_CALL = 34;')" || problem 'measure.proto has no YIELD_TO_NEXT_CALL = 34'
need "$ync" 'the yield to the first non-make-whole call after settlement.' \
  'the YIELD_TO_NEXT_CALL comment no longer says it is the first non-make-whole call after settlement'
need "$ync" "$no_call" 'the YIELD_TO_NEXT_CALL comment no longer says what is returned when no call is left after settlement'
need "$ync" "$no_schedule" 'the YIELD_TO_NEXT_CALL comment no longer states the CALLABLE_WITHOUT_SCHEDULE case'

cws="$(above "$error" 'CALLABLE_WITHOUT_SCHEDULE = 2;')" || problem 'error.proto has no CALLABLE_WITHOUT_SCHEDULE = 2'
need "$cws" 'Covers an empty call_schedule and a schedule with only MAKE_WHOLE entries' \
  'the CALLABLE_WITHOUT_SCHEDULE comment no longer covers an empty and a make-whole-only schedule'
ncas="$(above "$error" 'NO_CALL_AFTER_SETTLEMENT = 3;')" || problem 'error.proto has no NO_CALL_AFTER_SETTLEMENT = 3'
need "$ncas" 'no non-make-whole call candidate is left after settlement under CallTypeProto'"'"'s rules' \
  'the NO_CALL_AFTER_SETTLEMENT comment no longer says no non-make-whole call candidate is left after settlement'

yields="$(above "$response" 'repeated CallYieldProto call_yields = 70;' ValuationResponseProto)" \
  || problem 'ValuationResponseProto.call_yields = 70 is gone'
need "$yields" 'Maturity is always the last entry.' 'the call_yields comment no longer says maturity is the last entry'
above "$response" 'fintekkers[.]models[.]util[.]LocalDateProto yield_to_worst_date = 71;' ValuationResponseProto >/dev/null \
  || problem 'ValuationResponseProto.yield_to_worst_date = 71 is gone'
above "$response" 'fintekkers[.]models[.]security[.]bond[.]CallTypeProto call_type = 3;' CallYieldProto >/dev/null \
  || problem "CallYieldProto.call_type = 3 is no longer LM-550's CallTypeProto"

# The ADR section on the response fields names both.
section="$(sed -n '/^### Fields 70 and 71 on ValuationResponseProto$/,/^### /p' "$adr" 2>/dev/null)"
if [ -z "$section" ]; then
  problem 'docs/adr/call_yields_response.md has no "Fields 70 and 71 on ValuationResponseProto" section'
else
  need "$section" 'call_yields = 70' 'the ADR section on fields 70 and 71 no longer covers call_yields = 70'
  need "$section" 'yield_to_worst_date = 71' 'the ADR section on fields 70 and 71 no longer covers yield_to_worst_date = 71'
fi

# No yield solving or call-date selection in the wrappers: hand-written code
# never names the new measures or fields. Tests, source maps and the Java
# Measure enum don't count. Java scans src/main/java: the catalog JSON under
# src/main/resources is mirrored data.
wrappers=(
  "$root/ledger-models-java/src/main/java"
  "$root/ledger-models-python/fintekkers/wrappers"
  "$root/ledger-models-rust/fintekkers/wrappers"
  "$root/ledger-models-javascript/node/wrappers"
)
for dir in "${wrappers[@]}"; do
  [ -d "$dir" ] || problem "wrapper folder ${dir#"$root"/} is missing"
done
hits="$(grep -rlE 'call_yields|CallYield|yield_to_worst_date|YieldToWorstDate|YIELD_TO_WORST|YIELD_TO_NEXT_CALL' \
    --exclude='*.test.*' --exclude='*_test.*' --exclude='test_*' --exclude='*.map' "${wrappers[@]}" 2>/dev/null \
  | grep -vF "$root/ledger-models-java/src/main/java/common/models/postion/Measure.java" || true)"
if [ -n "$hits" ]; then
  while IFS= read -r hit; do
    problem "wrapper ${hit#"$root"/} names a call-yield measure or field: ledger-models adds no yield logic (VS-199 owns it)"
  done <<<"$hits"
fi

exit "$fail"
