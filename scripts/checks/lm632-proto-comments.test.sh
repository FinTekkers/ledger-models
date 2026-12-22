#!/usr/bin/env bash
# Tests lm632-proto-comments.sh (LM-632) on throwaway copies of the files it
# reads: the real files pass, and removing either reader's name, or its use,
# from the proto comment or the ADR section fails, naming what broke. A name
# kept only outside the checked block or section still fails.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm632-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

proto=ledger-models-protos/fintekkers/models/price/price.proto
adr=docs/adr/price_bid_ask_mid.md
files=("$proto" "$adr")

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

expect_fail "proto loses resolvedPriceDecimal" 'names resolvedPriceDecimal for pricer' "$proto" \
  'LM-632: resolvedPriceDecimal (and getPrice)' 'LM-632: getPrice'
expect_fail "proto loses marketPriceDecimal" 'names marketPriceDecimal for market prices' "$proto" \
  'inputs. marketPriceDecimal is for market prices' 'inputs. The other reader is for market prices'
# The LM-632 lines moved below the blank line, out of the LM-508 block.
expect_fail "proto names only outside the LM-508 block" 'names marketPriceDecimal for market prices' "$proto" \
  '  // docs/adr/price_bid_ask_mid.md.
  // LM-632:' '  // docs/adr/price_bid_ask_mid.md.

  // LM-632:'
expect_fail "ADR section gone" 'no "### Market price vs resolved price" section' "$adr" \
  '### Market price vs resolved price' '### Market and resolved prices'
for name in resolved_price_decimal market_price_decimal PriceQuote.marketPriceDecimal; do
  fresh
  OLD="\`$name\`" perl -0pi -e 's/\Q$ENV{OLD}\E/`removed`/g' "$tmp/root/$adr"
  expect_status "ADR loses $name" "no longer names $name"
done
expect_fail "ADR loses resolvedPriceDecimal use" 'resolvedPriceDecimal is for pricer and trade inputs' "$adr" \
  'Use `resolvedPriceDecimal` for pricer and trade inputs' 'Use `resolvedPriceDecimal` for anything'
expect_fail "ADR loses marketPriceDecimal use" 'marketPriceDecimal is for market prices' "$adr" \
  'Use `marketPriceDecimal` for market prices' 'Use `marketPriceDecimal` for anything'

if [ "$failures" -gt 0 ]; then
  echo "lm632-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm632-proto-comments.test.sh: all passed"
