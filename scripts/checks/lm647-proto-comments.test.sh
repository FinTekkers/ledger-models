#!/usr/bin/env bash
# Tests lm647-proto-comments.sh (LM-647) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm647-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

composition=ledger-models-protos/fintekkers/models/security/index_composition.proto
adr=docs/adr/etf_lookthrough.md
golden=ledger-models-protos/fixtures/etf_lookthrough_golden_cases.json
python_loader=ledger-models-python/test/models/position/test_lm587_lookthrough.py
ts_loader=ledger-models-javascript/node/fintekkers/models/position/etf_lookthrough.test.ts
files=("$composition" "$adr" "$golden" "$python_loader" "$ts_loader")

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
  OLD="$2" NEW="$3" perl -CSD -Mutf8 -0pi -e '
    use Encode qw(decode_utf8);
    my $old = decode_utf8($ENV{OLD}); my $new = decode_utf8($ENV{NEW});
    my $n = () = /\Q$old\E/g;
    die "expected one match of: $ENV{OLD} (got $n)\n" unless $n == 1;
    s/\Q$old\E/$new/;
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
if out="$("$check" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# index_composition.proto
expect_fail "shares_held renumbered" 'shares_held = 4 is gone' "$composition" \
  'DecimalValueProto shares_held = 4;' 'DecimalValueProto shares_held = 5;'
expect_fail "rule not scoped to PERCENTAGE" 'scopes the rule to PERCENTAGE' "$composition" \
  '(PriceTypeProto
  // PERCENTAGE, e.g. a TBILL)' '(e.g. a TBILL)'
expect_fail "rule dropped" 'shares_held comment no longer says shares_held = face held ÷ 100' "$composition" \
  'shares_held = face held ÷ 100.' 'shares_held = face held.'
expect_fail "same unit dropped" 'derived qty uses the same unit' "$composition" \
  'Derived qty
  // uses the same unit' 'Derived qty
  // uses face'
expect_fail "no extra divisor dropped" 'no extra divisor' "$composition" \
  'with no extra
  // divisor.' 'divided by 100.'
expect_fail "MARKET_VALUE warning dropped" 'shares_held comment no longer warns' "$composition" \
  'This derived qty is not the bond position-quantity
  // unit (face) that MARKET_VALUE in measure.proto uses:' 'Note:'

# The ADR
expect_fail "ADR drops the Units section" 'no "Units" section' "$adr" '### Units' '### Quantities'
expect_fail "ADR drops the rule" 'ADR Units section no longer says shares_held = face held ÷ 100' "$adr" \
  '`shares_held` = face held ÷ 100.' '`shares_held` = face held.'
expect_fail "ADR drops equity unchanged" 'equity shares_held is unchanged' "$adr" \
  'Equity `shares_held` is unchanged' 'Equity `shares_held` is face'
expect_fail "ADR drops the MARKET_VALUE warning" 'ADR Units section no longer warns' "$adr" \
  'This derived qty is not the bond position-quantity unit (face)' 'This derived qty is the bond position-quantity unit (face)'
expect_fail "ADR drops the TBILL case link" 'no longer names the TBILL golden case' "$adr" \
  'The golden case `BIL TBILL per 100 face`' 'A golden case'
# Scoped: the rule outside the Units section still fails.
fresh
swap "$adr" '`shares_held` = face held ÷ 100.' '`shares_held` = face held.'
swap "$adr" '### Rounding' '`shares_held` = face held ÷ 100.

### Rounding'
expect_status "ADR rule only outside the Units section" 'ADR Units section no longer says shares_held = face held ÷ 100'

# The golden cases
expect_fail "TBILL face changed" 'the TBILL case face_held' "$golden" '"face_held": "1000000"' '"face_held": "100000"'
expect_fail "TBILL price changed" 'the TBILL case price' "$golden" '"price": "99.5"' '"price": "99.25"'
expect_fail "TBILL shares_held is face" 'the TBILL case shares_held' "$golden" \
  '"shares_held": "10000", "price": "99.5"' '"shares_held": "1000000", "price": "99.5"'
expect_fail "TBILL fund_mv changed" 'the TBILL case fund_mv' "$golden" '"fund_mv": "995000.00"' '"fund_mv": "9950.00"'
expect_fail "TBILL not PERCENTAGE" 'the TBILL case price_type' "$golden" '"price_type": "PERCENTAGE"' '"price_type": "ABSOLUTE"'
expect_fail "TBILL case renamed" "expected one golden case named 'BIL TBILL per 100 face', got 0" "$golden" \
  '"name": "BIL TBILL per 100 face"' '"name": "BIL TBILL"'
expect_fail "an LM-587 case value changed" 'the five LM-587 golden cases changed' "$golden" \
  '"cash_and_other": "-300.00"' '"cash_and_other": "-300.01"'

# The cases live once
expect_fail "a loader repeats the TBILL market value" 'repeats an expected unit value' "$python_loader" \
  'def test_golden_case(case):' 'def test_golden_case(case):
    assert 995000'
expect_fail "a loader repeats the equity market value" 'repeats an expected unit value' "$ts_loader" \
  "const CASES: GoldenCase[] = GOLDEN.cases;" "const CASES: GoldenCase[] = GOLDEN.cases; // 4000000"
fresh
cp "$tmp/root/$golden" "$tmp/root/ledger-models-protos/fixtures/shares_held_units.json"
expect_status "a second fixture holds the TBILL case" 'shares_held_units.json holds the TBILL case'

if [ "$failures" -gt 0 ]; then
  echo "lm647-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm647-proto-comments.test.sh: all passed"
