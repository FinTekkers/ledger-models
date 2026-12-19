#!/usr/bin/env bash
# Tests lm587-proto-comments.sh (LM-587) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A rule moved off its own comment still fails:
# the checks are scoped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm587-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

composition=ledger-models-protos/fintekkers/models/security/index_composition.proto
request=ledger-models-protos/fintekkers/requests/position/query_position_request.proto
position=ledger-models-protos/fintekkers/models/position/position.proto
adr=docs/adr/etf_lookthrough.md
files=("$composition" "$request" "$position" "$adr")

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
expect_fail "index_security drops the ETF owner" 'no longer accepts an ETF owner' "$composition" \
  'or a fund (ETF type, ProductTypeProto.ETF)' 'or a fund'
expect_fail "shares_held renumbered" 'shares_held = 4 is gone' "$composition" \
  'DecimalValueProto shares_held = 4;' 'DecimalValueProto shares_held = 5;'
expect_fail "shares_held drops the derived qty" 'shares_held comment no longer states the derived qty' "$composition" \
  'ETF qty × shares_held ÷ SHARES_OUTSTANDING, where' 'ETF qty × shares_held, where'
expect_fail "shares_held reads shares outstanding on the position date" 'shares_held comment no longer says SHARES_OUTSTANDING is read at effective_date' \
  "$composition" "the ETF's metric read at the composition's effective_date, not the" "the ETF's metric read at the"

# query_position_request.proto
expect_fail "lookthrough renumbered" 'lookthrough = 34 is gone' "$request" 'bool lookthrough = 34;' 'bool lookthrough = 35;'
expect_fail "off by default dropped" 'no longer says it is off by default' "$request" 'Off by default:' 'Default:'
expect_fail "TAX_LOT rule dropped" 'per lot under TAX_LOT' "$request" 'so per lot when position_type is TAX_LOT' 'whatever position_type is'
expect_fail "never merged dropped" 'never merged' "$request" 'stays on separate rows, never merged' 'may be merged'
expect_fail "derived qty changed" 'lookthrough comment no longer states the derived qty' "$request" \
  'Derived qty = ETF qty × shares_held ÷ SHARES_OUTSTANDING' 'Derived qty = ETF qty × weight'
expect_fail "shares outstanding read on the position date" 'lookthrough comment no longer says SHARES_OUTSTANDING is read at effective_date' \
  "$request" "it is read
  //     at the composition's effective_date, not the position date." "it is read on the position date."
expect_fail "derived MV rounding dropped" 'derived MV and its rounding' "$request" \
  'Derived MV = derived qty × constituent price, rounded to the cent' 'Derived MV = derived qty × constituent price, rounded'
expect_fail "ETF MV rounding dropped" 'ETF MV rounding' "$request" 'ETF MV = ETF qty × price, rounded to the cent (half-even)' 'ETF MV = ETF qty × price'
expect_fail "premium/discount formula changed" 'premium/discount line' "$request" \
  'Premium/discount = ETF qty × (price − NAV)' 'Premium/discount = ETF qty × (NAV − price)'
expect_fail "cash and other formula changed" 'Cash & other line' "$request" \
  'Cash & other = ETF qty × NAV − Σ derived MV' 'Cash & other = ETF qty × price − Σ derived MV'
expect_fail "residual dropped" 'Cash & other is the residual' "$request" 'So Cash &
  //     other is the residual' 'So Cash &
  //     other is computed'
expect_fail "NAV fallback dropped" 'NAV fallback' "$request" 'NAV is the latest NAV_PER_SHARE on or before D.' 'NAV is NAV_PER_SHARE on D.'
expect_fail "stale NAV warning changed" 'stale-NAV warning' "$request" \
  '"NAV for SPY on <nav date> used for <position date>"' '"stale NAV for SPY"'
expect_fail "no P&L dropped" 'lookthrough comment no longer says derived lines carry no P&L' "$request" \
  '// Derived lines never carry P&L or cost basis: they belong to the ETF lot.
  // On every' '// On every'
expect_fail "absent, not zero dropped" 'lookthrough comment no longer says P&L and cost basis are absent, not zero' "$request" \
  'MARKET_VALUE) are absent, not zero.' 'MARKET_VALUE) are zero.'
expect_fail "missing input keeps DIRECT dropped" 'keeps the ETF row DIRECT' "$request" \
  'the ETF row is kept as one DIRECT row' 'the ETF row is dropped'
expect_fail "no-holdings warning changed" 'no longer quotes the no-holdings warning' "$request" \
  '"no holdings for SPY on or before <date>"' '"no holdings for SPY"'
expect_fail "shares outstanding warning changed" 'missing SHARES_OUTSTANDING warning' "$request" \
  '"no SHARES_OUTSTANDING for SPY on or before <effective date>"' '"no shares for SPY"'
expect_fail "missing NAV warning changed" 'missing NAV warning' "$request" '"no NAV for SPY on or before <date>"' '"no NAV"'
expect_fail "missing price warning changed" 'missing price warning' "$request" '"no price for SPY on <date>"' '"no price"'
expect_fail "SPY identifier dropped" 'identifier SPY stands for' "$request" \
  "SPY stands for the
  // ETF's EXCH_TICKER identifier value" 'SPY stands for the ETF'

# position.proto
expect_fail "PositionProto.lookthrough renumbered" 'PositionProto.lookthrough = 23 is gone' "$position" \
  'PositionLookthroughProto lookthrough = 23;' 'PositionLookthroughProto lookthrough = 24;'
expect_fail "PositionProto.lookthrough drops no P&L" 'PositionProto.lookthrough comment no longer says' "$position" \
  'Derived lines never carry
  // P&L or cost basis: they belong to the ETF lot.' 'Derived lines carry
  // P&L.'
expect_fail "line kinds drop absent, not zero" 'LookthroughLineKindProto comment no longer says' "$position" \
  'P&L and cost-basis measures are absent, not zero.' 'P&L and cost-basis measures are zero.'
expect_fail "CASH_AND_OTHER formula changed" 'CASH_AND_OTHER comment no longer states its formula' "$position" \
  '// ETF qty × NAV − Σ derived MV, the residual.' '// NAV less holdings, the residual.'
expect_fail "PREMIUM_DISCOUNT formula changed" 'PREMIUM_DISCOUNT comment no longer states its formula' "$position" \
  '// ETF qty × (price − NAV). SECURITY' '// price less NAV. SECURITY'
expect_fail "PREMIUM_DISCOUNT identity dropped" 'PREMIUM_DISCOUNT comment no longer states its identity' "$position" \
  '// ETF qty × (price − NAV). SECURITY field and DIRECTED_QUANTITY unset;
  // MARKET_VALUE only.' '// ETF qty × (price − NAV).'
# Scoped: the CASH_AND_OTHER formula moved onto PREMIUM_DISCOUNT still fails CASH_AND_OTHER.
fresh
swap "$position" '// ETF qty × NAV − Σ derived MV, the residual.' '// The residual.'
swap "$position" '// The ETF price'"'"'s premium' '// ETF qty × NAV − Σ derived MV, the residual.
  // The ETF price'"'"'s premium'
expect_status "CASH_AND_OTHER formula only on PREMIUM_DISCOUNT" 'CASH_AND_OTHER comment no longer states its formula'

# The ADR
expect_fail "ADR drops fund composition" 'no "Fund composition" section' "$adr" '### Fund composition' '### Holdings'
expect_fail "ADR drops line identity" 'no "Line identity" section' "$adr" '### Line identity' '### Rows'
fresh
perl -pi -e 's/`no holdings for SPY on or before <date>`/`no holdings`/' "$tmp/root/$adr"
expect_status "ADR drops the no-holdings warning" 'etf_lookthrough.md no longer quotes the no-holdings warning'

if [ "$failures" -gt 0 ]; then
  echo "lm587-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm587-proto-comments.test.sh: all passed"
