#!/usr/bin/env bash
# LM-591: the proto comments are the spec for dividends, splits and the
# corporate-action RPCs. Fails when:
#   - docs/adr/dividend.md, split.md or corporate_action_requests.md is missing
#     (metric line 1);
#   - security_service.proto has no `rpc CreateOrUpdateCorporateActions` or
#     `rpc SearchCorporateActions` with the planned request and response types,
#     or either streams (metric line 4);
#   - price_type.proto: the ABSOLUTE comment no longer says "Price in local
#     currency" (its meaning is kept, guardrail 3) or does not say "traded
#     close"; price_source.proto: the MARKET comment does not name
#     PriceKindProto.CLOSE (metric line 4);
#   - dividend.proto: the amount comment does not say gross, per pre-split
#     share as of ex_date, in settlement_currency; the pay_date comment does
#     not say unset means unknown; the as_of comment of DividendProto or
#     SplitProto does not say knowledge time (metric line 4);
#   - requests/valuation/Readme.md still has the old split assumption or does
#     not name SplitProto (metric line 4);
#   - measure.proto's equity ADJUSTED_COST_BASIS rule, or the catalog's equity
#     line, does not say a split restates lot quantity and per-share cost and
#     that ADJUSTED_COST_BASIS still equals UNADJUSTED_COST_BASIS across a
#     split, or the 5 catalog copies differ (metric line 5);
#   - a corporate-action wrapper file names ratio, adjustment or total-return
#     maths (guardrail 4: that maths is Valuation.RunPriceSeries's only).
# Usage: lm591-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
protos="$root/ledger-models-protos"
fk="$protos/fintekkers"
service="$fk/services/security-service/security_service.proto"
price_type="$fk/models/price/price_type.proto"
price_source="$fk/models/price/price_source.proto"
dividend="$fk/models/security/corporate_action/dividend.proto"
split="$fk/models/security/corporate_action/split.proto"
readme="$fk/requests/valuation/Readme.md"
measure="$fk/models/position/measure.proto"
catalogs=(
  "$protos/catalog/measures.json"
  "$root/ledger-models-java/src/main/resources/catalog/measures.json"
  "$root/ledger-models-javascript/catalog/measures.json"
  "$root/ledger-models-python/fintekkers/catalog/measures.json"
  "$root/ledger-models-rust/catalog/measures.json"
)
wrappers=(
  "$root/ledger-models-python/fintekkers/wrappers/models/security/corporate_action.py"
  "$root/ledger-models-rust/fintekkers/wrappers/models/corporate_action.rs"
  "$root/ledger-models-javascript/node/wrappers/models/security/corporate_action.ts"
  "$root/ledger-models-javascript/node/wrappers/models/security/corporate_action.js"
  "$root/ledger-models-javascript/node/wrappers/models/security/corporate_action.d.ts"
  "$root/ledger-models-java/src/main/java/common/models/security/corporateaction/Dividend.java"
  "$root/ledger-models-java/src/main/java/common/models/security/corporateaction/Split.java"
  "$root/ledger-models-java/src/main/java/common/models/security/corporateaction/CorporateActionFields.java"
)
fail=0

# above <file> <declaration regex> [message]: the `//` lines directly above
# the line declaring it (inside `message`, when given), joined into one line
# with the markers dropped, so a sentence may wrap.
above() {
  awk -v decl="$2" -v msg="${3:-}" '
    msg != "" && $0 ~ "^(message|enum) " msg " \\{" { inside = 1; next }
    msg != "" && inside && /^\}/ { inside = 0 }
    msg != "" && !inside { next }
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

problem() { echo "lm591-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# Metric line 1: the ADRs.
for adr in dividend split corporate_action_requests; do
  [ -f "$root/docs/adr/$adr.md" ] || problem "docs/adr/$adr.md is missing"
done

# Metric line 4: the two RPCs, unary, with the planned types.
rpcs="$(tr -s '[:space:]' ' ' <"$service")"
need "$rpcs" 'rpc CreateOrUpdateCorporateActions (fintekkers.requests.security.CreateCorporateActionsRequestProto) returns (fintekkers.requests.security.CreateCorporateActionsResponseProto);' \
  'security_service.proto has no unary rpc CreateOrUpdateCorporateActions with the planned types'
need "$rpcs" 'rpc SearchCorporateActions (fintekkers.requests.security.QueryCorporateActionsRequestProto) returns (fintekkers.requests.security.QueryCorporateActionsResponseProto);' \
  'security_service.proto has no unary rpc SearchCorporateActions with the planned types'

# Metric line 4 and guardrail 3: ABSOLUTE keeps its meaning and is the traded close.
absolute="$(above "$price_type" 'ABSOLUTE = 1;' PriceTypeProto)" || problem 'price_type.proto has no ABSOLUTE = 1'
need "$absolute" 'Price in local currency' 'the ABSOLUTE comment no longer says "Price in local currency"'
need "$absolute" 'traded close' 'the ABSOLUTE comment does not say it is the traded close'
market="$(above "$price_source" 'MARKET = 1;' PriceSourceProto)" || problem 'price_source.proto has no MARKET = 1'
need "$market" 'Raw equity close rows are MARKET with PriceKindProto.CLOSE' \
  'the MARKET comment does not say raw equity close rows are MARKET with PriceKindProto.CLOSE'

# Metric line 4: the dividend and split spec.
amount="$(above "$dividend" '[^ ]+ amount = ' DividendProto)" || problem 'DividendProto has no amount'
need "$amount" 'gross' 'the amount comment does not say gross'
need "$amount" 'per pre-split share as of ex_date, in settlement_currency' \
  'the amount comment does not say per pre-split share as of ex_date, in settlement_currency'
pay="$(above "$dividend" '[^ ]+ pay_date = ' DividendProto)" || problem 'DividendProto has no pay_date'
need "$pay" 'Unset means unknown' 'the pay_date comment does not say unset means unknown'
types="$(above "$dividend" 'DividendTypeProto dividend_type = ' DividendProto)" || problem 'DividendProto has no dividend_type'
need "$types" 'REGULAR or SPECIAL' 'the dividend_type comment does not say REGULAR or SPECIAL'
for pair in "$dividend:DividendProto" "$split:SplitProto"; do
  as_of="$(above "${pair%:*}" '[^ ]+ as_of = ' "${pair##*:}")" || problem "${pair##*:} has no as_of"
  need "$as_of" 'Knowledge time' "the ${pair##*:} as_of comment does not say knowledge time"
done

# Metric line 4: the valuation Readme's split assumption is replaced.
if grep -qF 'assume that stock splits will be applied to security reference data and positions' "$readme"; then
  problem 'requests/valuation/Readme.md still assumes stock splits are applied to reference data and positions'
fi
grep -qF 'SplitProto' "$readme" || problem 'requests/valuation/Readme.md does not name SplitProto'

# Metric line 5: the equity basis rule, in measure.proto and the catalogs.
restates='a split restates lot quantity and per-share cost'
equal='Equity ADJUSTED_COST_BASIS still equals UNADJUSTED_COST_BASIS across a split'
acb="$(above "$measure" 'ADJUSTED_COST_BASIS = ')" || problem 'measure.proto has no ADJUSTED_COST_BASIS'
equity="$(sed -nE 's/.*(Equities \(COMMON_STOCK.*)No lots:.*/\1/p' <<<"$acb")"
need "$equity" "$restates" 'the equity ADJUSTED_COST_BASIS rule does not say a split restates lot quantity and per-share cost'
need "$equity" "$equal" 'the equity ADJUSTED_COST_BASIS rule does not say it still equals UNADJUSTED_COST_BASIS across a split'
for c in "${catalogs[@]}"; do
  if [ ! -f "$c" ]; then problem "${c#"$root"/} is missing"; continue; fi
  cmp -s "${catalogs[0]}" "$c" || problem "${c#"$root"/} differs from ledger-models-protos/catalog/measures.json"
done
line="$(grep -F '"Equities (COMMON_STOCK' "${catalogs[0]}" || true)"
need "$line" "$restates" 'the catalog equity line does not say a split restates lot quantity and per-share cost'
need "$line" "$equal" 'the catalog equity line does not say ADJUSTED_COST_BASIS still equals UNADJUSTED_COST_BASIS across a split'

# Guardrail 4: no ratio, adjustment or total-return maths in the wrappers.
for w in "${wrappers[@]}"; do
  if [ ! -f "$w" ]; then problem "${w#"$root"/} is missing"; continue; fi
  if hits="$(grep -niE 'ratio|adjust|total_?return|totalReturn' "$w")"; then
    problem "${w#"$root"/} names ratio, adjustment or total-return maths: $(head -1 <<<"$hits")"
  fi
done

exit "$fail"
