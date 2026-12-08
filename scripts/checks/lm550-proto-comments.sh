#!/usr/bin/env bash
# LM-550: the proto comments are the spec for pricing a call (VS-199 and
# MDI-189 code to them), and the ADR supersedes the old out-of-scope
# decision. Fails when:
#   - bond/call_schedule.proto: the CallTypeProto comment no longer states the
#     bullet rule, the ONE_TIME-on-or-before-settlement rule, LM-556's
#     notice-date rule for a window open at settlement or the MAKE_WHOLE
#     exclusion from worst, or it states the old settlement-date rule (LM-556
#     replaced it: exactly one rule); the PAR_CALL
#     comment no longer says wrappers do not enforce price 100; the
#     MAKE_WHOLE comment no longer states the PV horizon; or the price comment
#     in CallScheduleEntryProto no longer says what price means on MAKE_WHOLE;
#   - security.proto, BondDetailsProto: call_date = 10 is no longer
#     [deprecated = true], its comment no longer says it is deprecated and
#     means the first PAR_CALL date, or call_schedule = 12 is gone;
#   - docs/adr/callable_bonds.md: no "Superseded in part by LM-550" section,
#     or its wrapper table no longer lists the schedule setter of each of the
#     four languages.
# Usage: lm550-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
protos="$root/ledger-models-protos/fintekkers/models/security"
schedule="$protos/bond/call_schedule.proto"
security="$protos/security.proto"
adr="$root/docs/adr/callable_bonds.md"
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

problem() { echo "lm550-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }
# reject <text> <fixed string> <what>
reject() { ! grep -qF -- "$2" <<<"$1" || problem "$3"; }

types="$(above "$schedule" 'enum CallTypeProto ')" || problem 'call_schedule.proto has no CallTypeProto'
need "$types" 'A call is priced as a bullet: the bond redeems at the entry'"'"'s price on the call date' \
  'the CallTypeProto comment no longer says a call is priced as a bullet at the call price'
need "$types" 'A ONE_TIME entry whose start_date is on or before settlement is ignored.' \
  'the CallTypeProto comment no longer says a ONE_TIME entry on or before settlement is ignored'
need "$types" 'a FROM_DATE or PAR_CALL window whose start_date is on or before settlement uses the notice date, at that entry'"'"'s price. The notice date is settlement + 30 calendar days, unadjusted' \
  'the CallTypeProto comment no longer states the notice-date rule for a window open at settlement (LM-556)'
need "$types" 'The window is ignored if the notice date is not before the window'"'"'s end.' \
  'the CallTypeProto comment no longer says a window ending on or before the notice date is ignored (LM-556)'
reject "$types" 'the candidate call date is the settlement date' \
  'the CallTypeProto comment states the old settlement-date rule for an open window: LM-556 replaced it'
need "$types" 'MAKE_WHOLE is excluded from worst' \
  'the CallTypeProto comment no longer says MAKE_WHOLE is excluded from worst'

par="$(above "$schedule" 'PAR_CALL = 3;')" || problem 'call_schedule.proto has no PAR_CALL'
need "$par" 'By convention price = 100; wrappers do not enforce it.' \
  'the PAR_CALL comment no longer says price 100 is a convention wrappers do not enforce'
mw="$(above "$schedule" 'MAKE_WHOLE = 4;')" || problem 'call_schedule.proto has no MAKE_WHOLE'
need "$mw" 'The remaining flows run to the first PAR_CALL entry'"'"'s start_date, or to maturity_date if there is no PAR_CALL entry.' \
  'the MAKE_WHOLE comment no longer states the make-whole PV horizon'
need "$mw" 'Excluded from worst.' 'the MAKE_WHOLE comment no longer says it is excluded from worst'

price="$(above "$schedule" '[^ ]+ price = 2;' CallScheduleEntryProto)" || problem 'CallScheduleEntryProto has no price'
need "$price" 'On a MAKE_WHOLE entry, price is the floor of the make-whole price, usually 100' \
  'the price comment no longer says what price means on a MAKE_WHOLE entry'

grep -qE '^[[:space:]]*fintekkers\.models\.util\.LocalDateProto call_date = 10 \[deprecated = true\];' "$security" \
  || problem 'BondDetailsProto.call_date = 10 is no longer [deprecated = true]'
call_date="$(above "$security" '[^ ]+ call_date = 10' BondDetailsProto)" || problem 'BondDetailsProto has no call_date'
need "$call_date" 'call_date: deprecated by LM-550; use call_schedule. It means the first PAR_CALL date.' \
  'the call_date comment no longer says it is deprecated and means the first PAR_CALL date'
grep -qE '^[[:space:]]*repeated fintekkers\.models\.security\.bond\.CallScheduleEntryProto call_schedule = 12;' "$security" \
  || problem 'BondDetailsProto.call_schedule = 12 is gone'

# The ADR section and its wrapper table: one setter per language. Matched
# from the opening backtick, so `BondSecurity.setCallSchedule(` never counts
# as the JS `Security.setCallSchedule(`.
section="$(sed -n '/^## Superseded in part by LM-550$/,$p' "$adr")"
[ -n "$section" ] || problem 'docs/adr/callable_bonds.md has no "Superseded in part by LM-550" section'
for setter in 'BondSecurity.setCallSchedule(' 'Security.set_call_schedule(' 'Security.setCallSchedule(' \
  'SecurityWrapper::set_call_schedule('; do
  grep -E '^\|' <<<"$section" | grep -qF -- "\`$setter" \
    || problem "the LM-550 wrapper table no longer lists $setter"
done

exit "$fail"
