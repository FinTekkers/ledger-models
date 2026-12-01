#!/usr/bin/env bash
# LM-532: the proto comments are the spec for price source and kind. Fails
# when a .proto loses one of these statements:
#   - query_price_request.proto: with price_sources empty, TRADE_REPORT prices
#     are excluded (the default-exclusion rule);
#   - price_kind.proto: kind is independent of source, with the iFAST
#     QUOTE + CLOSE and TRACE TRADE_REPORT + INTRADAY examples;
#   - price_source.proto: TRADE is our own ledger transaction, never a market
#     print; MARKET is an unspecified market price.
# Usage: lm532-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
price="$root/ledger-models-protos/fintekkers/models/price"
query="$root/ledger-models-protos/fintekkers/requests/price/query_price_request.proto"
fail=0

# Comment text only, joined into one line so a sentence may wrap.
comments() { grep -oE '//.*' "$1" | sed -E 's#^//[[:space:]]*##' | tr '\n' ' ' | tr -s ' '; }

need() {
  local file="$1" pattern="$2" what="$3"
  if ! comments "$file" | grep -qiE "$pattern"; then
    echo "lm532-proto-comments: $(basename "$file") no longer states $what" >&2
    fail=1
  fi
}

need "$query" 'with price_sources empty, TRADE_REPORT prices are excluded' 'the TRADE_REPORT default-exclusion rule'
need "$price/price_kind.proto" 'kind is independent of source' 'that kind is independent of source'
need "$price/price_kind.proto" 'iFAST end-of-day quote is QUOTE \+ CLOSE' 'the iFAST QUOTE + CLOSE example'
need "$price/price_kind.proto" 'TRACE print is TRADE_REPORT \+ INTRADAY' 'the TRACE TRADE_REPORT + INTRADAY example'
need "$price/price_source.proto" 'our own ledger transaction executed at\. Never a market print' 'the TRADE meaning'
need "$price/price_source.proto" 'An unspecified market price' 'the MARKET meaning'
need "$price/price_source.proto" 'Readers exclude TRADE_REPORT by default' 'the TRADE_REPORT default-exclusion rule'

exit "$fail"
