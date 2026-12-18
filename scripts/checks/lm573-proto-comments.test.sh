#!/usr/bin/env bash
# Tests lm573-proto-comments.sh (LM-573) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A block or line moved out of its own section
# still fails: the checks are scoped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm573-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

measure=ledger-models-protos/fintekkers/models/position/measure.proto
adr=docs/adr/amortisation_elections.md
files=("$measure" "$adr")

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

block="$(perl -0ne 'print $1 if m{(  // Missing issue price \(LM-573\):.*?)(?=  // TIPS: amortise in real terms)}s' "$repo/$measure")"
[ -n "$block" ] || { echo "lm573-proto-comments.test.sh: LM-573 block not found in $measure" >&2; exit 1; }
# $(...) drops the block's final newline.
block="$block"$'\n'

fresh
expect_pass "the real files"
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# Metric 1: the rule and its citations.
expect_fail "§1272(c)(1) removed" 'no longer cites §1272(c)(1)' "$measure" \
  'under §1272(c)(1), §1272 does not apply' 'under §1272, it does not apply'
expect_fail "§1272(a)(7) removed" 'no longer cites §1272(a)(7)' "$measure" \
  'under §1272(a)(7) acquisition' 'under the rules acquisition'
expect_fail "at-or-above-100 rule removed" 'at or above 100 needs no issue price' "$measure" \
  '  //   Clean price per 100 (TaxLotProto.price) at or above 100: no issue price
  //     is needed. The lot takes the §171 premium path above (premium is 0 at
  //     exactly 100).
' ''
# Placement: the block moved above Premium (IRC §171) still has every
# sentence, but no longer sits after the lines it calls "above".
fresh
swap "$measure" "$block" ''
swap "$measure" '  // Premium (IRC §171):' "$block  // Premium (IRC §171):"
expect_status "block moved above Premium (IRC §171)" 'is not between the fixed-rate "Accrual start:" line and "TIPS:"'

# Guardrail 2: the below-100 failure.
expect_fail "below-100 failure removed" 'below 100 with no issue price makes the request invalid' "$measure" \
  '  //   Below 100: an unset issue price makes the request invalid, as today.
' ''

# Metric 2: each unset case, one at a time, and the TBILL/STRIPS line.
expect_fail "unset case multiple-price auctions removed" 'no longer names multiple-price auctions as unset' "$measure" \
  'practice: multiple-price auctions, reopenings' 'practice: reopenings'
expect_fail "unset case reopenings removed" 'no longer names reopenings as unset' "$measure" \
  'auctions, reopenings, corporates' 'auctions, corporates'
expect_fail "unset case corporates removed" 'no longer names corporates as unset' "$measure" \
  'reopenings, corporates and' 'reopenings and'
expect_fail "unset case munis removed" 'no longer names munis as unset' "$measure" \
  '  //     munis (see IssuanceProto).' '  //     others (see IssuanceProto).'
expect_fail "TBILL/STRIPS line removed" 'TBILL and STRIPS never read an issue price' "$measure" \
  '  //   TBILL and STRIPS never read an issue price: their rules below use the
  //     lot price.
' ''

# Guardrail 3: no new ratable wording in the block.
expect_fail "block adds ratable accrual wording" 'adds ratable accrual wording' "$measure" \
  '  //   Accrual within a period: unchanged, per the Premium and Market discount
  //     lines above.' '  //   Accrual within a period: ratably by day.'

# Metric 4: TIPS and FRN by-design lines, deleted or moved out of their sub-sections.
tips_line='  //   Missing issue price: by design, unchanged by LM-573. Each lot starts
  //     from its real purchase price.
'
frn_line='  //     start, or the issue date) makes the request invalid.
  //   Missing issue price: by design, unchanged by LM-573.
'
expect_fail "TIPS by-design line removed" 'TIPS sub-section has no' "$measure" "$tips_line" ''
fresh
swap "$measure" "$tips_line" ''
swap "$measure" '  // TBILL (IRC' "$tips_line  // TBILL (IRC"
expect_status "TIPS by-design line moved out of TIPS" 'TIPS sub-section has no'
expect_fail "FRN by-design line removed" 'Treasury FRN sub-section has no' "$measure" \
  "$frn_line" '  //     start, or the issue date) makes the request invalid.
'
fresh
swap "$measure" "$frn_line" '  //     start, or the issue date) makes the request invalid.
'
swap "$measure" '  // TBILL (IRC' '  //   Missing issue price: by design, unchanged by LM-573.
  // TBILL (IRC'
expect_status "FRN by-design line moved out of Treasury FRN" 'Treasury FRN sub-section has no'

# Metric 3: the ADR.
expect_fail "ADR says not yet ruled again" 'still says "not yet ruled"' "$adr" \
  'is ruled in Missing issue price (LM-573) above.' 'is not yet ruled.'
expect_fail "ADR section removed" 'no "Missing issue price (LM-573)" section' "$adr" \
  '## Missing issue price (LM-573)' '## Missing issue price'

if [ "$failures" -gt 0 ]; then
  echo "lm573-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm573-proto-comments.test.sh: all passed"
