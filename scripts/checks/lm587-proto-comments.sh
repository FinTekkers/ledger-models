#!/usr/bin/env bash
# LM-587: the proto comments are the spec for ETF look-through on position
# queries (ledger-service codes to them), and the ADR records the fund
# composition and line identity. Fails when:
#   - index_composition.proto: index_security = 10 no longer accepts an ETF
#     owner; IndexConstituentProto.shares_held = 4 is gone, or its comment no
#     longer states the derived qty or that SHARES_OUTSTANDING is read at the
#     composition's effective_date, not the position date (guardrail 2);
#   - query_position_request.proto: lookthrough = 34 is gone, or its comment
#     no longer says it is off by default, or drops any part of the method:
#     the derived qty, shares outstanding at effective_date (guardrail 2),
#     cent rounding, both reconciling lines, the residual, the NAV fallback
#     and its warning, no P&L or cost basis because they belong to the ETF
#     lot (guardrail 3), absent not zero, per lot under TAX_LOT, never merged,
#     each missing-input warning, or the identifier SPY stands for;
#   - position.proto: PositionProto.lookthrough = 23 is gone or no longer says
#     derived lines carry no P&L or cost basis; LookthroughLineKindProto no
#     longer says those measures are absent, not zero; CASH_AND_OTHER or
#     PREMIUM_DISCOUNT no longer states its formula or its identity;
#   - docs/adr/etf_lookthrough.md: no "Fund composition" or "Line identity"
#     section, or no longer quotes the no-holdings warning.
# Usage: lm587-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
root="${1:-$repo}"
protos="$root/ledger-models-protos/fintekkers"
composition="$protos/models/security/index_composition.proto"
request="$protos/requests/position/query_position_request.proto"
position="$protos/models/position/position.proto"
adr="$root/docs/adr/etf_lookthrough.md"
fail=0

# above <file> <declaration regex> [block]: the `//` lines directly above the
# line declaring it (inside `message <block>` or `enum <block>`, when given),
# joined into one line with the markers dropped, so a sentence may wrap.
above() {
  awk -v decl="$2" -v blk="${3:-}" '
    blk != "" && $0 ~ "^(message|enum) " blk " \\{" { inside = 1; next }
    blk != "" && inside && /^\}/ { inside = 0 }
    blk != "" && !inside { next }
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

problem() { echo "lm587-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

derived_qty='ETF qty × shares_held ÷ SHARES_OUTSTANDING'
effective="read at the composition's effective_date, not the position date"
cash='ETF qty × NAV − Σ derived MV'
premium='ETF qty × (price − NAV)'
no_pnl='Derived lines never carry P&L or cost basis: they belong to the ETF lot.'
absent='absent, not zero'
no_holdings='"no holdings for SPY on or before <date>"'
stale_nav='"NAV for SPY on <nav date> used for <position date>"'

# index_composition.proto
owner="$(above "$composition" 'fintekkers.models.security.SecurityProto index_security = 10;' IndexCompositionProto)" \
  || problem 'IndexCompositionProto.index_security = 10 is gone'
need "$owner" 'or a fund (ETF type, ProductTypeProto.ETF)' 'the index_security comment no longer accepts an ETF owner'

held="$(above "$composition" 'fintekkers.models.util.DecimalValueProto shares_held = 4;' IndexConstituentProto)" \
  || problem 'IndexConstituentProto.shares_held = 4 is gone'
need "$held" "Shares of this constituent the fund held at the composition's effective_date." \
  'the shares_held comment no longer says what it holds'
need "$held" "derived qty = $derived_qty" 'the shares_held comment no longer states the derived qty'
need "$held" "$effective" 'the shares_held comment no longer says SHARES_OUTSTANDING is read at effective_date, not the position date'

# query_position_request.proto
flag="$(above "$request" 'bool lookthrough = 34;' QueryPositionRequestProto)" \
  || problem 'QueryPositionRequestProto.lookthrough = 34 is gone'
need "$flag" 'Off by default: when false, the response is exactly as before and no row sets PositionProto.lookthrough.' \
  'the lookthrough comment no longer says it is off by default'
need "$flag" 'one DERIVED line per constituent, one CASH_AND_OTHER line and one PREMIUM_DISCOUNT line' \
  'the lookthrough comment no longer names the lines that replace an ETF row'
need "$flag" 'Every other row is tagged DIRECT.' 'the lookthrough comment no longer tags other rows DIRECT'
need "$flag" 'so per lot when position_type is TAX_LOT' 'the lookthrough comment no longer says lines are per lot under TAX_LOT'
need "$flag" 'stays on separate rows, never merged' 'the lookthrough comment no longer says direct and derived rows are never merged'
need "$flag" "Derived qty = $derived_qty, at 12 decimal places, half-even." 'the lookthrough comment no longer states the derived qty'
need "$flag" "$effective" 'the lookthrough comment no longer says SHARES_OUTSTANDING is read at effective_date, not the position date'
need "$flag" 'Derived MV = derived qty × constituent price, rounded to the cent (half-even).' \
  'the lookthrough comment no longer states the derived MV and its rounding'
need "$flag" 'ETF MV = ETF qty × price, rounded to the cent (half-even)' 'the lookthrough comment no longer states the ETF MV rounding'
need "$flag" "Premium/discount = $premium, rounded to the cent (half-even)." \
  'the lookthrough comment no longer states the premium/discount line'
need "$flag" "Cash & other = $cash" 'the lookthrough comment no longer states the Cash & other line'
need "$flag" 'So Cash & other is the residual and all lines sum to the ETF MV to the cent' \
  'the lookthrough comment no longer says Cash & other is the residual and the lines sum to the ETF MV'
need "$flag" 'NAV fallback: NAV is the latest NAV_PER_SHARE on or before D.' 'the lookthrough comment no longer states the NAV fallback'
need "$flag" "$stale_nav" 'the lookthrough comment no longer quotes the stale-NAV warning'
need "$flag" "$no_pnl" 'the lookthrough comment no longer says derived lines carry no P&L or cost basis'
need "$flag" "requested P&L and cost-basis measures (and any measure but DIRECTED_QUANTITY and MARKET_VALUE) are $absent." \
  'the lookthrough comment no longer says P&L and cost basis are absent, not zero'
need "$flag" 'the ETF row is kept as one DIRECT row and a warning is added' \
  'the lookthrough comment no longer says a missing input keeps the ETF row DIRECT'
need "$flag" "no composition on or before D: $no_holdings" 'the lookthrough comment no longer quotes the no-holdings warning'
need "$flag" '"no SHARES_OUTSTANDING for SPY on or before <effective date>"' \
  'the lookthrough comment no longer quotes the missing SHARES_OUTSTANDING warning'
need "$flag" 'no NAV_PER_SHARE on or before D: "no NAV for SPY on or before <date>"' \
  'the lookthrough comment no longer quotes the missing NAV warning'
need "$flag" 'no ETF price on D: "no price for SPY on <date>"' 'the lookthrough comment no longer quotes the missing price warning'
need "$flag" "SPY stands for the ETF's EXCH_TICKER identifier value" 'the lookthrough comment no longer names the identifier SPY stands for'

# position.proto
tag="$(above "$position" 'PositionLookthroughProto lookthrough = 23;' PositionProto)" \
  || problem 'PositionProto.lookthrough = 23 is gone'
need "$tag" "$no_pnl" 'the PositionProto.lookthrough comment no longer says derived lines carry no P&L or cost basis'

kinds="$(above "$position" 'enum LookthroughLineKindProto ')" || problem 'enum LookthroughLineKindProto is gone'
need "$kinds" "P&L and cost-basis measures are $absent." 'the LookthroughLineKindProto comment no longer says P&L and cost basis are absent, not zero'

identity='SECURITY field and DIRECTED_QUANTITY unset; MARKET_VALUE only.'
residual="$(above "$position" 'CASH_AND_OTHER = 3;' LookthroughLineKindProto)" || problem 'CASH_AND_OTHER = 3 is gone'
need "$residual" "$cash, the residual." 'the CASH_AND_OTHER comment no longer states its formula'
need "$residual" "$identity" 'the CASH_AND_OTHER comment no longer states its identity'
pd="$(above "$position" 'PREMIUM_DISCOUNT = 4;' LookthroughLineKindProto)" || problem 'PREMIUM_DISCOUNT = 4 is gone'
need "$pd" "$premium." 'the PREMIUM_DISCOUNT comment no longer states its formula'
need "$pd" "$identity" 'the PREMIUM_DISCOUNT comment no longer states its identity'

# The ADR
for section in 'Fund composition' 'Line identity'; do
  grep -qx "### $section" "$adr" 2>/dev/null || problem "docs/adr/etf_lookthrough.md has no \"$section\" section"
done
grep -qF -- '`no holdings for SPY on or before <date>`' "$adr" 2>/dev/null \
  || problem 'docs/adr/etf_lookthrough.md no longer quotes the no-holdings warning'

exit "$fail"
