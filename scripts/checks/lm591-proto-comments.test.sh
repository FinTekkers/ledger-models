#!/usr/bin/env bash
# Tests lm591-proto-comments.sh (LM-591) on throwaway copies of the files it
# reads: the real files pass, and breaking each checked statement in turn
# fails, naming what broke. A phrase moved out of the block it belongs to
# still fails: the checks are scoped.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm591-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fk=ledger-models-protos/fintekkers
service=$fk/services/security-service/security_service.proto
price_type=$fk/models/price/price_type.proto
price_source=$fk/models/price/price_source.proto
dividend=$fk/models/security/corporate_action/dividend.proto
split=$fk/models/security/corporate_action/split.proto
readme=$fk/requests/valuation/Readme.md
measure=$fk/models/position/measure.proto
catalog=ledger-models-protos/catalog/measures.json
py_wrapper=ledger-models-python/fintekkers/wrappers/models/security/corporate_action.py
rs_wrapper=ledger-models-rust/fintekkers/wrappers/models/corporate_action.rs
ts_wrapper=ledger-models-javascript/node/wrappers/models/security/corporate_action.ts
java_split=ledger-models-java/src/main/java/common/models/security/corporateaction/Split.java
files=(
  docs/adr/dividend.md docs/adr/split.md docs/adr/corporate_action_requests.md
  "$service" "$price_type" "$price_source" "$dividend" "$split" "$readme" "$measure"
  "$catalog"
  ledger-models-java/src/main/resources/catalog/measures.json
  ledger-models-javascript/catalog/measures.json
  ledger-models-python/fintekkers/catalog/measures.json
  ledger-models-rust/catalog/measures.json
  "$py_wrapper" "$rs_wrapper" "$ts_wrapper"
  ledger-models-javascript/node/wrappers/models/security/corporate_action.js
  ledger-models-javascript/node/wrappers/models/security/corporate_action.d.ts
  ledger-models-java/src/main/java/common/models/security/corporateaction/Dividend.java
  "$java_split"
  ledger-models-java/src/main/java/common/models/security/corporateaction/CorporateActionFields.java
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

# Metric line 1.
for adr in dividend split corporate_action_requests; do
  fresh
  rm "$tmp/root/docs/adr/$adr.md"
  expect_status "docs/adr/$adr.md removed" "docs/adr/$adr.md is missing"
done

# Metric line 4: the RPCs.
expect_fail "CreateOrUpdateCorporateActions removed" 'no unary rpc CreateOrUpdateCorporateActions' \
  "$service" 'rpc CreateOrUpdateCorporateActions' 'rpc CreateOrUpdateCorporateActionz'
expect_fail "SearchCorporateActions made streaming" 'no unary rpc SearchCorporateActions' \
  "$service" 'returns   (fintekkers.requests.security.QueryCorporateActionsResponseProto)' \
  'returns   (stream fintekkers.requests.security.QueryCorporateActionsResponseProto)'

# Metric line 4 and guardrail 3: ABSOLUTE and MARKET.
expect_fail "ABSOLUTE loses its old meaning" 'no longer says "Price in local currency"' \
  "$price_type" '// Price in local currency (e.g. equity' '// Price in some currency (e.g. equity'
expect_fail "ABSOLUTE no longer the traded close" 'does not say it is the traded close' \
  "$price_type" 'the traded close:' 'the last print:'
fresh
# "traded close" only on another value's comment still fails: the rule reads ABSOLUTE's block.
swap "$price_type" 'the traded close:' 'the last print:'
swap "$price_type" '  PERCENTAGE = 2;' '  // traded close
  PERCENTAGE = 2;'
expect_status "traded close moved to PERCENTAGE" 'does not say it is the traded close'
expect_fail "MARKET no longer names CLOSE" 'MARKET with PriceKindProto.CLOSE' \
  "$price_source" 'Raw equity close rows are MARKET with PriceKindProto.CLOSE' 'Raw equity close rows are MARKET'

# Metric line 4: the dividend and split spec.
expect_fail "amount no longer gross" 'does not say gross' \
  "$dividend" 'The cash per share: gross, before any withholding tax,' 'The cash per share, net of withholding tax,'
expect_fail "amount no longer per pre-split share" 'per pre-split share as of ex_date, in settlement_currency' \
  "$dividend" 'per pre-split
  // share as of ex_date' 'per post-split
  // share as of ex_date'
expect_fail "pay_date unset no longer unknown" 'unset means unknown' \
  "$dividend" 'The date the cash is paid. Unset means unknown:' 'The date the cash is paid. Unset means today:'
expect_fail "dividend_type no longer REGULAR or SPECIAL" 'REGULAR or SPECIAL' \
  "$dividend" '// REGULAR or SPECIAL.' '// REGULAR only.'
expect_fail "DividendProto as_of no longer knowledge time" 'DividendProto as_of comment' \
  "$dividend" '// Knowledge time: when we learned' '// Effective time: when it applies'
expect_fail "SplitProto as_of no longer knowledge time" 'SplitProto as_of comment' \
  "$split" '// Knowledge time: when we learned' '// Effective time: when it applies'

# Metric line 4: the Readme.
fresh
printf '\nFor now, assume that stock splits will be applied to security reference data and positions.\n' >>"$tmp/root/$readme"
expect_status "old Readme split assumption restored" 'still assumes stock splits'
expect_fail "Readme no longer names SplitProto" 'does not name SplitProto' \
  "$readme" 'Splits are `SplitProto` records' 'Splits are records'

# Metric line 5: measure.proto and the catalogs.
expect_fail "equity block no longer restates lots" 'does not say a split restates lot quantity' \
  "$measure" 'a split restates lot quantity and
  //   per-share cost' 'a split changes nothing'
expect_fail "equity block no longer equal across a split" 'still equals UNADJUSTED_COST_BASIS across a split' \
  "$measure" 'Equity ADJUSTED_COST_BASIS
  //   still equals UNADJUSTED_COST_BASIS across a split' 'Equity ADJUSTED_COST_BASIS
  //   differs from UNADJUSTED_COST_BASIS after a split'
fresh
# The equity phrase only after "No lots:" is outside the equity rule: still fails.
swap "$measure" 'a split restates lot quantity and
  //   per-share cost' 'a split changes nothing'
swap "$measure" '  // No lots: the measure is absent' '  // No lots: the measure is absent; a split restates lot quantity and per-share cost.
  // No lots (again): the measure is absent'
expect_status "restate phrase moved after No lots" 'does not say a split restates lot quantity'
expect_fail "catalog line no longer restates lots" 'catalog equity line does not say a split restates' \
  "$catalog" 'a split restates lot quantity and per-share cost; total cost' 'a split changes nothing; total cost'
for c in ledger-models-java/src/main/resources/catalog/measures.json ledger-models-javascript/catalog/measures.json \
  ledger-models-python/fintekkers/catalog/measures.json ledger-models-rust/catalog/measures.json; do
  fresh
  printf ' ' >>"$tmp/root/$c"
  expect_status "$c differs" "$c differs"
done

# Guardrail 4: no maths in the wrappers.
for w in "$py_wrapper" "$rs_wrapper" "$ts_wrapper" "$java_split"; do
  fresh
  printf '\n// split ratio helper\n' >>"$tmp/root/$w"
  expect_status "ratio named in $w" "$w names ratio"
done
fresh
printf '\n# def total_return(self): ...\n' >>"$tmp/root/$py_wrapper"
expect_status "total return named in the Python wrapper" "$py_wrapper names ratio"
fresh
printf '\n// adjustedClose()\n' >>"$tmp/root/$ts_wrapper"
expect_status "adjustment named in the JS wrapper" "$ts_wrapper names ratio"

if [ "$failures" -ne 0 ]; then
  echo "$failures lm591-proto-comments test(s) failed" >&2
  exit 1
fi
