#!/usr/bin/env bash
# Tests lm623-proto-comments.sh (LM-623) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A stale catalog copy fails. A one-character
# change to the PROFIT_LOSS or PROFIT_LOSS_PERCENT comment or the TAX_LOT
# rule fails (guardrail 1). A Python, Rust or JS port of the helper fails
# (guardrail 4). The release note for LM-585 is history and is not read.
#
# The base is a copy of the real measure.proto and pnl_contract.md
# (LM623_BASE_DIR), so the test does not depend on git history.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm623-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

measure=ledger-models-protos/fintekkers/models/position/measure.proto
adr=docs/adr/pnl_contract.md
catalog=ledger-models-protos/catalog/measures.json
rust_catalog=ledger-models-rust/catalog/measures.json
files=(
  "$measure" "$adr" "$catalog" "$rust_catalog"
  ledger-models-java/src/main/resources/catalog/measures.json
  ledger-models-python/fintekkers/catalog/measures.json
  ledger-models-javascript/catalog/measures.json
)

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

for f in "$measure" "$adr"; do
  mkdir -p "$(dirname "$tmp/base/$f")"
  cp "$repo/$f" "$tmp/base/$f"
done
export LM623_BASE_DIR="$tmp/base"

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
if out="$(LM623_BASE_DIR= "$check" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# A release note keeps the old sentence as history: not read.
fresh
mkdir -p "$tmp/root/docs/release-notes"
echo 'Zero position quantity: absent, with no warning.' >"$tmp/root/docs/release-notes/lm-585.md"
expect_pass "lm-585 release note keeps the old sentence"

# measure.proto: the closed-position rule.
expect_fail "proto keeps the old rule" 'REALIZED_PROFIT_LOSS comment still says "Zero position quantity: absent"' "$measure" \
  '  // Fully closed position (quantity 0 because sales relieved all its lots):' \
  '  // Zero position quantity: absent, with no warning.
  // Fully closed position (quantity 0 because sales relieved all its lots):'
expect_fail "proto drops the rule" 'no longer states the fully closed position rule' "$measure" \
  '  // Fully closed position (quantity 0 because sales relieved all its lots):
  //   reports its realised P&L in the TRANSACTION view, by the formula above.
  //   The measure is never absent there (LM-623).
' ''
expect_fail "proto closed position in another view" 'no longer says a closed position reports in the TRANSACTION view' "$measure" \
  'reports its realised P&L in the TRANSACTION view, by the formula above.' 'reports its realised P&L in the TAX_LOT view, by the formula above.'
expect_fail "proto closed position may be absent" 'no longer says the measure is never absent there' "$measure" \
  'The measure is never absent there (LM-623).' 'The measure may be absent there (LM-623).'

# pnl_contract.md.
expect_fail "ADR drops the TRANSACTION view" "$adr no longer says a closed position reports in the TRANSACTION view" "$adr" \
  'reported in the `TRANSACTION` view, never absent there.' 'reported in every view, never absent there.'
expect_fail "ADR allows absent" "$adr no longer says the measure is never absent there" "$adr" \
  'reported in the `TRANSACTION` view, never absent there.' 'reported in the `TRANSACTION` view, or absent.'
expect_fail "ADR keeps the old rule" "$adr still says \"Zero position quantity: absent\"" "$adr" \
  '- **Fully closed position' '- **Zero position quantity: absent, with no warning.**
- **Fully closed position'

# Every catalog copy, the Rust one included.
expect_fail "stale protos catalog" "$catalog still says" "$catalog" \
  '"Fully closed position (quantity 0): reported in the TRANSACTION view, never absent",' '"Zero position quantity: absent, with no warning",'
expect_fail "stale rust catalog" "$rust_catalog still says" "$rust_catalog" \
  '"Fully closed position (quantity 0): reported in the TRANSACTION view, never absent",' '"Zero position quantity: absent, with no warning",'

# Guardrail 1: the other P&L text is the base's, byte for byte.
expect_fail "PROFIT_LOSS comment changed" 'the PROFIT_LOSS comment differs' "$measure" \
  '  // Units: Dollars (or settlement currency).
  PROFIT_LOSS = 18;' '  // Units: Dollars (or settlement currency), LM-623.
  PROFIT_LOSS = 18;'
expect_fail "PROFIT_LOSS_PERCENT comment changed" 'the PROFIT_LOSS_PERCENT comment differs' "$measure" \
  '  PROFIT_LOSS_PERCENT = ' '  // LM-623.
  PROFIT_LOSS_PERCENT = '
expect_fail "TAX_LOT rule changed" 'the REALIZED_PROFIT_LOSS TAX_LOT view lines differ' "$measure" \
  '  //   Defined in the TRANSACTION view only.' '  //   Defined in the TRANSACTION view only (LM-623).'
expect_fail "ADR TAX_LOT bullet changed" "the $adr TAX_LOT bullet differs" "$adr" \
  'Realised P&L is defined in the `TRANSACTION` view only.' 'Realised P&L is defined in every view.'

# Guardrail 4: no Python, Rust or JS port.
fresh
mkdir -p "$tmp/root/ledger-models-python/fintekkers/wrappers"
printf 'def reference_cpi(settlement, readings):\n    pass\n' >"$tmp/root/ledger-models-python/fintekkers/wrappers/cpi.py"
expect_status "python reference CPI port" 'the helper is Java only'
fresh
mkdir -p "$tmp/root/ledger-models-rust/fintekkers/wrappers"
printf 'pub fn realized_profit_loss() {}\n' >"$tmp/root/ledger-models-rust/fintekkers/wrappers/pnl.rs"
expect_status "rust realised P&L port" 'the helper is Java only'
fresh
mkdir -p "$tmp/root/ledger-models-javascript/node/wrappers"
printf 'export class Pnl {\n  static realizedProfitLoss(entries) { return 0; }\n}\n' >"$tmp/root/ledger-models-javascript/node/wrappers/pnl.ts"
expect_status "js realised P&L port" 'the helper is Java only'

if [ "$failures" -gt 0 ]; then
  echo "lm623-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm623-proto-comments.test.sh: all passed"
