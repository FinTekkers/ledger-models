#!/usr/bin/env bash
# Tests lm676-proto-comments.sh (LM-676) on throwaway copies of the files it
# reads: the real files pass, and dropping any of the five total-return
# terms, "includes return of capital", "never below zero", the
# excess-as-gain sentence, "already counted as cash", "not added to
# REALIZED_PROFIT_LOSS", "UNADJUSTED_COST_BASIS is unchanged" or any ADR
# section fails, naming what broke. A planted CUSIP-shaped token fails; a
# Treasury CUSIP and a token with a wrong check digit pass.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm676-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

proto=ledger-models-protos/fintekkers/models/position/measure.proto
dividend_adr=docs/adr/dividend.md
lookthrough_adr=docs/adr/etf_lookthrough.md
fixture=ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json
# The scanned file list, read from the check itself so the two stay in step.
mapfile -t files < <(awk '/^scanned=\(/ { inside = 1; next } inside && /^\)/ { exit } inside { gsub(/[[:space:]]/, ""); print }' "$check")
[ "${#files[@]}" -gt 0 ] || { echo "FAIL could not read the scanned list from $check" >&2; exit 1; }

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

# expect_pass <name>: the check passes on the current copy.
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
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# DIVIDEND_INCOME: each of the five total-return terms, and return of capital.
formula='total return = PROFIT_LOSS + REALIZED_PROFIT_LOSS + MATURITY_PROFIT_LOSS'
expect_fail "total return drops PROFIT_LOSS" "$formula" "$proto" \
  '  //   total return = PROFIT_LOSS + REALIZED_PROFIT_LOSS' '  //   total return = REALIZED_PROFIT_LOSS'
expect_fail "total return drops REALIZED_PROFIT_LOSS" "$formula" "$proto" \
  'total return = PROFIT_LOSS + REALIZED_PROFIT_LOSS + MATURITY_PROFIT_LOSS' 'total return = PROFIT_LOSS + MATURITY_PROFIT_LOSS'
expect_fail "total return drops MATURITY_PROFIT_LOSS" "$formula" "$proto" \
  'REALIZED_PROFIT_LOSS + MATURITY_PROFIT_LOSS
  //                  + COUPON_INCOME' 'REALIZED_PROFIT_LOSS
  //                  + COUPON_INCOME'
expect_fail "total return drops COUPON_INCOME" "$formula" "$proto" \
  '  //                  + COUPON_INCOME + DIVIDEND_INCOME' '  //                  + DIVIDEND_INCOME'
expect_fail "total return drops DIVIDEND_INCOME" "$formula" "$proto" \
  '  //                  + COUPON_INCOME + DIVIDEND_INCOME' '  //                  + COUPON_INCOME'
expect_fail "DIVIDEND_INCOME excludes return of capital" 'no longer says it includes return of capital' "$proto" \
  'DIVIDEND_INCOME includes return of capital.' 'DIVIDEND_INCOME excludes return of capital.'
# The wording moved away from the value: the line right above it is code.
expect_fail "DIVIDEND_INCOME comment not above the value" 'DIVIDEND_INCOME = 42 has no comment' "$proto" \
  '  DIVIDEND_INCOME = 42;' '  SPACER = 43;
  DIVIDEND_INCOME = 42;'

# ADJUSTED_COST_BASIS: the return-of-capital paragraph.
expect_fail "basis may go below zero" 'lowers basis, never below zero' "$proto" \
  'each share held, never below zero:' 'each share held:'
expect_fail "excess no longer a taxable gain" 'the excess is a taxable gain' "$proto" \
  'is a taxable
  //   gain,' 'is a
  //   loss,'
expect_fail "excess not counted as cash" 'already counted as cash in DIVIDEND_INCOME' "$proto" \
  'is already counted as cash in DIVIDEND_INCOME, and' 'and'
expect_fail "excess added to REALIZED_PROFIT_LOSS" 'the excess is not added to REALIZED_PROFIT_LOSS' "$proto" \
  'and is not added
  //   to REALIZED_PROFIT_LOSS.' 'and is added
  //   to REALIZED_PROFIT_LOSS.'
expect_fail "UNADJUSTED_COST_BASIS changes" 'UNADJUSTED_COST_BASIS is unchanged' "$proto" \
  'REALIZED_PROFIT_LOSS. UNADJUSTED_COST_BASIS is unchanged.' 'REALIZED_PROFIT_LOSS. UNADJUSTED_COST_BASIS is lowered too.'

# docs/adr/dividend.md: each of the four sections, and a rule in each.
expect_fail "dividend ADR loses Crediting rule" '"### Crediting rule" section' "$dividend_adr" \
  '### Crediting rule' '### Crediting'
expect_fail "Crediting rule adds a state" 'settlement_status with no new state' "$dividend_adr" \
  'with no new state' 'with a new CREDITED state'
expect_fail "dividend ADR loses DIVIDEND_NS" '"### `DIVIDEND_NS`" section' "$dividend_adr" \
  '### `DIVIDEND_NS`' '### Namespace'
expect_fail "DIVIDEND_NS value dropped" 'DIVIDEND_NS namespace value' "$dividend_adr" \
  'DIVIDEND_NS = 27b14b6c-3997-47e7-b47f-c9bbb7f7c266' 'DIVIDEND_NS = <to be generated>'
expect_fail "dividend ADR loses Skip if the id exists" '"### Skip if the id exists" section' "$dividend_adr" \
  '### Skip if the id exists' '### Idempotence'
expect_fail "skip rule dropped" 'skips an existing credit uuid' "$dividend_adr" \
  'does nothing when a' 'overwrites when a'
expect_fail "dividend ADR loses Return of capital" '"### Return of capital, as modelled" section' "$dividend_adr" \
  '### Return of capital, as modelled' '### Return of capital'
expect_fail "ADR excludes return of capital from income" 'DIVIDEND_INCOME includes return of capital' "$dividend_adr" \
  '**`DIVIDEND_INCOME` includes return of capital.**' '**`DIVIDEND_INCOME` excludes return of capital.**'
expect_fail "ADR adds the excess to REALIZED_PROFIT_LOSS" 'Return of capital section no longer says the excess is not added' "$dividend_adr" \
  'and is not added
  to `REALIZED_PROFIT_LOSS`.' 'and is added
  to `REALIZED_PROFIT_LOSS`.'

# docs/adr/etf_lookthrough.md: the EXCLUDED and stored-holdings sections.
expect_fail "look-through ADR loses EXCLUDED lines" '"### EXCLUDED lines (LM-676)" section' "$lookthrough_adr" \
  '### EXCLUDED lines (LM-676)' '### Excluded'
expect_fail "excluded value folded into Cash & other" 'never folded into Cash & other' "$lookthrough_adr" \
  'Excluded value is never
  folded into it.' 'Excluded value is
  folded into it.'
expect_fail "LS-314 emit gate dropped" 'gates LS-314 on client minimum versions' "$lookthrough_adr" \
  'LS-314 must not emit `EXCLUDED` lines until every client has raised' 'LS-314 may emit `EXCLUDED` lines now, before every client has raised'
expect_fail "look-through ADR loses Stored excluded holdings" '"#### Stored excluded holdings (LM-676, ruling 23 Dec)" section' "$lookthrough_adr" \
  '#### Stored excluded holdings (LM-676, ruling 23 Dec)' '#### Stored holdings'

# CUSIP scan. The token is built here so this file never holds one.
planted="ZZTEST01""9"
fresh
swap "$fixture" '"cases"' "\"note\": \"$planted\", \"cases\""
expect_status "a planted CUSIP-shaped token" "$fixture:"
fresh
echo "See $planted." >>"$tmp/root/docs/release-notes/lm-676.md"
expect_status "a CUSIP-shaped token in a doc" "$planted"
fresh
echo "Treasury 91282CNV9 and wrong check digit ZZTEST010." >>"$tmp/root/docs/release-notes/lm-676.md"
expect_pass "a Treasury CUSIP and a wrong check digit"
fresh
rm "$tmp/root/$fixture"
expect_status "a scanned file missing" 'cannot scan it for a CUSIP'

if [ "$failures" -gt 0 ]; then
  echo "lm676-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm676-proto-comments.test.sh: all passed"
