#!/usr/bin/env bash
# Tests lm550-proto-comments.sh (LM-550) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A rule moved off its own comment still fails: the
# checks are scoped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm550-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

schedule=ledger-models-protos/fintekkers/models/security/bond/call_schedule.proto
security=ledger-models-protos/fintekkers/models/security/security.proto
adr=docs/adr/callable_bonds.md
files=("$schedule" "$security" "$adr")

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

expect_fail "bullet rule removed" 'priced as a bullet' "$schedule" \
  '// - A call is priced as a bullet: the bond' '// - A call is priced: the bond'
expect_fail "ONE_TIME before settlement removed" 'ONE_TIME entry before settlement' "$schedule" \
  'A ONE_TIME entry whose
//   start_date is before settlement is ignored.' 'A ONE_TIME entry is
//   always a candidate.'
expect_fail "open-window rule changed to the window start" 'open-window rule' "$schedule" \
  'the candidate call date is the settlement date, at' 'the candidate call date is start_date, at'
expect_fail "MAKE_WHOLE included in worst" 'excluded from worst' "$schedule" \
  '// - MAKE_WHOLE is excluded from worst: readers' '// - MAKE_WHOLE is included in worst: readers'
expect_fail "PAR_CALL convention enforced" 'wrappers do not enforce' "$schedule" \
  'By convention price = 100;
  // wrappers do not enforce it.' 'Wrappers enforce price = 100.'
expect_fail "make-whole PV horizon removed" 'PV horizon' "$schedule" \
  'The remaining flows run to the
  // first PAR_CALL' 'The flows run to the
  // first PAR_CALL'
expect_fail "MAKE_WHOLE price meaning removed" 'price means on a MAKE_WHOLE entry' "$schedule" \
  'On a
  // MAKE_WHOLE entry, price is the floor of the make-whole price, usually
  // 100: the call price is max(price, make-whole PV).' 'Unset on a
  // MAKE_WHOLE entry.'
# Scoped: the MAKE_WHOLE price sentence moved onto the spread comment still fails.
fresh
swap "$schedule" 'On a
  // MAKE_WHOLE entry, price is the floor of the make-whole price, usually
  // 100: the call price is max(price, make-whole PV).' ''
swap "$schedule" '  // MAKE_WHOLE only: the spread' '  // On a MAKE_WHOLE entry, price is the floor of the make-whole price, usually 100.
  // MAKE_WHOLE only: the spread'
expect_status "MAKE_WHOLE price meaning only on the spread comment" 'price means on a MAKE_WHOLE entry'

expect_fail "call_date no longer deprecated" '[deprecated = true]' "$security" \
  'call_date = 10 [deprecated = true];' 'call_date = 10;'
expect_fail "call_date meaning reverted" 'first PAR_CALL date' "$security" \
  'call_date: deprecated by LM-550; use call_schedule. It means the first
  // PAR_CALL date.' 'call_date: the first date the issuer may redeem the bond at par.'
expect_fail "call_schedule field removed" 'call_schedule = 12 is gone' "$security" \
  'repeated fintekkers.models.security.bond.CallScheduleEntryProto call_schedule = 12;' ''

expect_fail "ADR section removed" 'no "Superseded in part by LM-550" section' "$adr" \
  '## Superseded in part by LM-550' '## Later changes'
for setter in 'BondSecurity.setCallSchedule(' 'Security.set_call_schedule(' 'Security.setCallSchedule(' \
  'SecurityWrapper::set_call_schedule('; do
  expect_fail "ADR table loses $setter" "no longer lists $setter" "$adr" \
    "| \`$setter" '| `none'
done

if [ "$failures" -gt 0 ]; then
  echo "lm550-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm550-proto-comments.test.sh: all passed"
