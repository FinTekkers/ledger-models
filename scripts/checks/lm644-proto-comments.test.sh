#!/usr/bin/env bash
# Tests lm644-proto-comments.sh (LM-644) on throwaway copies of the files it
# reads: the real files pass, and removing the settlement_date wording, the
# ADR's as_of sentence, the no-move-back rule (allowing cancelled -> pending),
# a DEPOSIT or WITHDRAWAL comment, or renumbering or adding a
# PositionStatusProto value fails, naming what broke.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm644-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

models=ledger-models-protos/fintekkers/models
transaction=$models/transaction/transaction.proto
status=$models/transaction/settlement_status.proto
types=$models/transaction/transaction_type.proto
position_status=$models/position/position_status.proto
adr=docs/adr/cash_settlement_lifecycle.md
files=("$transaction" "$status" "$types" "$position_status" "$adr")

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

expect_fail "settlement_date loses the estimate" 'estimated payout date while PENDING' "$transaction" \
  'settlement_date holds the estimated' 'settlement_date holds the'
expect_fail "settlement_date loses the actual date" 'actual payout date once SETTLED' "$transaction" \
  'Once SETTLED, it holds the actual payout date.' 'Once SETTLED, it is unchanged.'
# The wording moved away from the field: the line right above it is code.
expect_fail "settlement_date wording not above the field" 'no comment above settlement_date = 16' "$transaction" \
  '  fintekkers.models.util.LocalDateProto settlement_date = 16;' \
  '  bool spacer = 99;
  fintekkers.models.util.LocalDateProto settlement_date = 16;'
expect_fail "proto allows cancelled -> pending" 'nothing moves back to PENDING' "$status" \
  'Nothing moves back to PENDING, and nothing leaves cancelled.' 'Cancelled may move back to PENDING.'
expect_fail "proto loses the allowed moves" 'no longer states the allowed moves' "$status" \
  'The allowed moves are pending -> settled -> cancelled.' 'Any move is allowed.'
expect_fail "DEPOSIT comment removed" 'DEPOSIT=3 is no longer commented' "$types" \
  'DEPOSIT=3; // A cash receipt: cash comes in. Direction +1.' 'DEPOSIT=3;'
expect_fail "WITHDRAWAL comment removed" 'WITHDRAWAL=4 is no longer commented' "$types" \
  'WITHDRAWAL=4; // A cash payout: cash goes out. Direction -1.' 'WITHDRAWAL=4;'
expect_fail "FEE comment removed" 'FEE=9 is gone' "$types" \
  'A fee paid: a cash payout, so its direction is -1.' 'A fee.'
expect_fail "PositionStatusProto value renumbered" 'PositionStatusProto values changed' "$position_status" \
  'EXECUTED=3;' 'EXECUTED=4;'
expect_fail "PositionStatusProto gains SETTLED" 'PositionStatusProto values changed' "$position_status" \
  'EXECUTED=3;' 'EXECUTED=3;
  SETTLED=4;'
expect_fail "PositionStatusProto pointer removed" 'no longer points to SettlementStatusProto' "$position_status" \
  'for settlement see fintekkers.models.transaction.SettlementStatusProto' 'see elsewhere'
expect_fail "ADR loses the as_of sentence" 'needs an as_of query' "$adr" \
  'Reading the original estimate needs an `as_of` query' 'The original estimate is gone'
expect_fail "ADR allows cancelled -> pending" 'no move back to pending' "$adr" \
  'There is no move back to pending, and none out of cancelled.' 'Cancelled may move back to pending.'
expect_fail "ADR loses the allowed moves" 'the ADR no longer states the allowed moves' "$adr" \
  'The allowed moves are pending → settled → cancelled' 'Any move is allowed'

if [ "$failures" -gt 0 ]; then
  echo "lm644-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm644-proto-comments.test.sh: all passed"
