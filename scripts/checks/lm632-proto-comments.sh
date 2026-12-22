#!/usr/bin/env bash
# LM-632: the PriceProto comment and the ADR say which reader is for market
# prices. Fails when:
#   - price.proto: the LM-508 block (from "LM-508: a PriceProto carries" to
#     the next blank line) no longer names resolvedPriceDecimal for pricer
#     and trade inputs, or marketPriceDecimal for market prices;
#   - docs/adr/price_bid_ask_mid.md: the "### Market price vs resolved price"
#     section is gone, no longer names the readers in all four languages
#     (resolvedPriceDecimal, resolved_price_decimal, marketPriceDecimal,
#     market_price_decimal, PriceQuote.marketPriceDecimal), or no longer says
#     which is for pricer and trade inputs and which is for market prices.
# Usage: lm632-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
proto="$root/ledger-models-protos/fintekkers/models/price/price.proto"
adr="$root/docs/adr/price_bid_ask_mid.md"
fail=0

problem() { echo "lm632-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# The LM-508 comment block, joined into one line with the markers dropped, so
# a sentence may wrap.
block="$(awk '
  /\/\/ LM-508: a PriceProto carries/ { inside = 1 }
  inside && /^[[:space:]]*$/ { exit }
  inside { print }
' "$proto" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr '\n' ' ' | tr -s ' ')"
if [ -z "$block" ]; then
  problem "price.proto has no LM-508 comment block"
else
  need "$block" 'resolvedPriceDecimal (and getPrice) is for pricer and trade inputs' \
    'the price.proto comment no longer names resolvedPriceDecimal for pricer and trade inputs'
  need "$block" 'marketPriceDecimal is for market prices' \
    'the price.proto comment no longer names marketPriceDecimal for market prices'
fi

# The ADR section, joined into one line.
section="$(awk '
  /^### Market price vs resolved price$/ { inside = 1; next }
  inside && /^##/ { exit }
  inside { print }
' "$adr" | tr '\n' ' ' | tr -s ' ')"
if [ -z "$section" ]; then
  problem 'the ADR has no "### Market price vs resolved price" section'
else
  for name in resolvedPriceDecimal resolved_price_decimal marketPriceDecimal market_price_decimal \
      PriceQuote.marketPriceDecimal; do
    need "$section" "\`$name\`" "the ADR section no longer names $name"
  done
  need "$section" 'Use `resolvedPriceDecimal` for pricer and trade inputs' \
    'the ADR section no longer says resolvedPriceDecimal is for pricer and trade inputs'
  need "$section" 'Use `marketPriceDecimal` for market prices' \
    'the ADR section no longer says marketPriceDecimal is for market prices'
fi

exit "$fail"
