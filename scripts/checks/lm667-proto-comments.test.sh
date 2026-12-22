#!/usr/bin/env bash
# Tests lm667-proto-comments.sh (LM-667) on throwaway copies of the files it
# reads: the real files pass, and renumbering or dropping a PriceSourceProto
# value, losing the UNKNOWN_PRICE_SOURCE -> MARKET wording, a non-market
# sentence, the NYFED_OPERATION formula, a comment above its value, the ADR's
# LM-667 section or a name in it, or a rate helper in Java, Rust or JS, fails,
# naming what broke.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm667-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

proto=ledger-models-protos/fintekkers/models/price/price_source.proto
adr=docs/adr/price_source.md
files=("$proto" "$adr")
# The hand-written source trees the helper scan reads: an empty file in each
# stands in for the real tree, which the check scans in the repo itself.
java=ledger-models-java/src/main/java/Helper.java
rust=ledger-models-rust/fintekkers/helper.rs
js=ledger-models-javascript/node/wrappers/helper.ts

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

fresh() {
  rm -rf "$tmp/root"
  for f in "${files[@]}"; do
    mkdir -p "$(dirname "$tmp/root/$f")"
    cp "$repo/$f" "$tmp/root/$f"
  done
  for f in "$java" "$rust" "$js"; do
    mkdir -p "$(dirname "$tmp/root/$f")"
    : >"$tmp/root/$f"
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
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

expect_fail "PLACEHOLDER renumbered" 'PriceSourceProto values changed' "$proto" \
  'PLACEHOLDER = 6;' 'PLACEHOLDER = 8;'
expect_fail "an existing value renumbered" 'PriceSourceProto values changed' "$proto" \
  'EVALUATED = 5;' 'EVALUATED = 9;'
expect_fail "NYFED_OPERATION removed" 'PriceSourceProto values changed' "$proto" \
  '  NYFED_OPERATION = 7;' '  reserved 7;'
expect_fail "unset no longer read as MARKET" 'unset reads as MARKET' "$proto" \
  'Unset. Read as MARKET:' 'Unset. Read as TRADE:'
expect_fail "PLACEHOLDER loses its definition" 'no longer defines a stand-in price' "$proto" \
  'a stand-in price, entered' 'a price, entered'
expect_fail "PLACEHOLDER read as market" 'PLACEHOLDER comment no longer says it is not a market price' "$proto" \
  'Never an
  // observed market price:' 'Sometimes an
  // observed market price:'
expect_fail "NYFED_OPERATION loses its definition" 'no longer defines a NY Fed operation price' "$proto" \
  'a price from a Federal Reserve Bank of New York' 'a price from the Federal Reserve'
expect_fail "NYFED_OPERATION loses the formula" 'formula 100 × (1 − d × days / 360)' "$proto" \
  'days / 360)' 'days / 365)'
expect_fail "NYFED_OPERATION read as market" 'NYFED_OPERATION comment no longer says it is not a market price' "$proto" \
  'Not MARKET:' 'MARKET:'
# The wording moved away from the value: the line right above it is code.
expect_fail "PLACEHOLDER comment not above the value" 'PLACEHOLDER has no comment' "$proto" \
  '  PLACEHOLDER = 6;' '  SPACER = 8;
  PLACEHOLDER = 6;'
expect_fail "ADR loses the LM-667 section" 'no "LM-667: PLACEHOLDER and NYFED_OPERATION" section' "$adr" \
  '### LM-667: PLACEHOLDER and NYFED_OPERATION' '### LM-667'
expect_fail "ADR section drops the helper module" 'does not name the Python helper module' "$adr" \
  'in `fintekkers.wrappers.models.security.bill_rate`' 'in Python'
expect_fail "ADR section drops PLACEHOLDER" 'does not name PLACEHOLDER' "$adr" \
  '| `PLACEHOLDER` | `6` |' '| Stand-in | `6` |'

fresh
echo 'public static BigDecimal billPriceFromDiscountRate(BigDecimal d, int days) { return null; }' >"$tmp/root/$java"
expect_status "a Java rate helper" 'bill rate helper outside Python'
fresh
echo 'pub fn bill_price_from_discount_rate(d: Decimal, days: u32) -> Decimal { d }' >"$tmp/root/$rust"
expect_status "a Rust rate helper" 'bill rate helper outside Python'
fresh
echo 'export function priceFromDiscountRate(d: number, days: number) { return d; }' >"$tmp/root/$js"
expect_status "a JS rate helper" 'bill rate helper outside Python'
fresh
rm -r "$tmp/root/ledger-models-rust"
expect_status "a scanned tree missing" 'cannot check for a rate helper copy'

if [ "$failures" -gt 0 ]; then
  echo "lm667-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm667-proto-comments.test.sh: all passed"
