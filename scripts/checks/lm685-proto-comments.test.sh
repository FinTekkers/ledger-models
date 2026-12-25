#!/usr/bin/env bash
# Tests lm685-proto-comments.sh (LM-685) on throwaway copies of the files it
# reads: the real files pass, and one broken copy of each checked text fails,
# naming what broke: the strike, multiplier and underlier_product_type
# comments, the FieldViolationProto.code comment, the ADR (missing, no
# non_bond_details rationale, no underlier section), both registry-versioning
# sentences and the hierarchy-examples SPX clause.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm685-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

security=ledger-models-protos/fintekkers/models/security/security.proto
violation=ledger-models-protos/fintekkers/requests/util/errors/field_violation.proto
adr=docs/adr/option_contract.md
registry=ledger-models-protos/registry-versioning.md
examples=ledger-models-protos/hierarchy-examples.md
files=("$security" "$violation" "$adr" "$registry" "$examples")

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
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

expect_fail "strike loses per share" 'strike is per share' "$security" \
  'Strike price per share of the underlier' 'Strike price of the underlier'
expect_fail "strike loses never per contract" 'never per contract' "$security" \
  'Per share, never per contract' 'Per contract'
expect_fail "multiplier loses shares per contract" 'shares per contract' "$security" \
  'Contract multiplier in shares per contract' 'Contract multiplier'
# The wording moved away from the field: the line right above it is code.
expect_fail "strike comment not above the field" 'strike is per share' "$security" \
  '  fintekkers.models.util.DecimalValueProto strike = 2;' '  string spacer = 10;
  fintekkers.models.util.DecimalValueProto strike = 2;'
expect_fail "underlier_product_type read from the link" 'do not resolve the link' "$security" \
  'without resolving the link' 'by resolving the link'
expect_fail "code loses its rule id comment" 'stable rule id comment' "$violation" \
  'Stable, machine-readable id of the rule that failed' 'A code'
expect_fail "ADR loses the non_bond_details rationale" 'no non_bond_details rationale' "$adr" \
  '**Why a `non_bond_details` case.**' '**Why.**'
expect_fail "ADR loses the underlier section" 'How the underlier type is read' "$adr" \
  '### How the underlier type is read' '### Underlier'
fresh
rm "$tmp/root/$adr"
expect_status "the ADR missing" 'option_contract.md is missing'
expect_fail "registry says strike lives on SecurityProto" 'live on SecurityProto directly' "$registry" \
  'those live on the product'"'"'s details message on `SecurityProto`, not in the registry' \
  'those live on `SecurityProto` directly, not in the registry'
expect_fail "registry drops OptionDetailsProto" 'live on OptionDetailsProto' "$registry" \
  'strike and expiry on `OptionDetailsProto`' 'strike and expiry elsewhere'
expect_fail "registry's second sentence reverted" 'belong on SecurityProto itself' "$registry" \
  'They belong on the product'"'"'s details message on `SecurityProto` (instrument fields, e.g. `bond_details` or `option_details`)' \
  'They belong on `SecurityProto` (instrument fields)'
expect_fail "examples say SPX is covered" 'covers SPX index options' "$examples" \
  '`EQUITY_VANILLA` covers single-name stock options (AAPL) and ETF options (SPY) only.' \
  '`EQUITY_VANILLA` covers both AAPL options and SPX index options.'
expect_fail "examples drop the refusal" 'SPX index options are refused' "$examples" \
  'SPX and other index options are **refused** in step 1' 'SPX and other index options are allowed in step 1'

if [ "$failures" -gt 0 ]; then
  echo "lm685-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm685-proto-comments.test.sh: all passed"
