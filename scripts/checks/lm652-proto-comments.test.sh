#!/usr/bin/env bash
# Tests lm652-proto-comments.sh (LM-652) on throwaway copies of the files it
# reads: the real files pass, and dropping a role's defining sentence, moving
# a comment away from its value, adding or renumbering a value, losing the
# role = 12 wording, the ADR's Campaign strategies section or a role in it,
# or the release notes or their version line, fails, naming what broke.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm652-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

proto=ledger-models-protos/fintekkers/models/strategy/strategy.proto
adr=docs/adr/strategy_role.md
notes=docs/release-notes/lm-652.md
files=("$proto" "$adr" "$notes")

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

expect_fail "CUSTOMER_PRINCIPAL loses its definition" 'no longer defines customer principal' "$proto" \
  'They are never business income.' 'They may be income.'
expect_fail "BUSINESS_INCOME loses its definition" 'no longer defines business income' "$proto" \
  'No customer has a claim on them.' 'Customers may claim them.'
expect_fail "UNKNOWN_STRATEGY_ROLE read as a role" 'unset is not a role' "$proto" \
  'Not a third role: readers' 'Readers'
# The wording moved away from the value: the line right above it is code.
expect_fail "BUSINESS_INCOME comment not above the value" 'BUSINESS_INCOME has no comment' "$proto" \
  '  BUSINESS_INCOME = 2;' '  SPACER = 3;
  BUSINESS_INCOME = 2;'
expect_fail "a fourth value added" 'StrategyRoleProto values changed' "$proto" \
  '  BUSINESS_INCOME = 2;' '  BUSINESS_INCOME = 2;
  HOUSE = 3;'
expect_fail "a value renumbered" 'StrategyRoleProto values changed' "$proto" \
  'CUSTOMER_PRINCIPAL = 1;' 'CUSTOMER_PRINCIPAL = 3;'
expect_fail "the enum comment loses the only-definition rule" 'only definition' "$proto" \
  'This comment is the only definition' 'This comment is one definition'
expect_fail "role = 12 loses the optional wording" 'role = 12 comment' "$proto" \
  'it is
  // never read as CUSTOMER_PRINCIPAL or BUSINESS_INCOME.' 'it
  // defaults to CUSTOMER_PRINCIPAL.'
expect_fail "ADR loses the Campaign strategies section" 'no "Campaign strategies" section' "$adr" \
  '## Campaign strategies' '## Campaigns'
expect_fail "Campaign strategies drops BUSINESS_INCOME" 'does not name BUSINESS_INCOME' "$adr" \
  '- A `BUSINESS_INCOME` strategy' '- An income strategy'
expect_fail "Campaign strategies redefines instead of pointing to the proto" 'points to the StrategyRoleProto comment' "$adr" \
  'Each role means what the `StrategyRoleProto` comment says.' 'Each role means what this section says.'
expect_fail "release notes lose the version line" 'no "First released in:" line' "$notes" \
  'First released in:' 'Released:'
fresh
swap "$notes" '`StrategyProto.role` (field 12)' 'the role field'
swap "$notes" '`StrategyProto.role = 12`' 'Field 12'
expect_status "release notes do not name the field" 'do not name StrategyProto.role'

fresh
rm "$tmp/root/$notes"
expect_status "release notes missing" 'lm-652.md is missing'

if [ "$failures" -gt 0 ]; then
  echo "lm652-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm652-proto-comments.test.sh: all passed"
