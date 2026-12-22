#!/usr/bin/env bash
# LM-667: PLACEHOLDER and NYFED_OPERATION are defined in the proto comments,
# and the bill rate helper is Python only. Fails when:
#   - price_source.proto: PriceSourceProto's values are not exactly 0 to 7 as
#     named below (a renumber or a removal), UNKNOWN_PRICE_SOURCE no longer
#     says it reads as MARKET, PLACEHOLDER or NYFED_OPERATION has no comment
#     right above it or loses its non-market sentence, or NYFED_OPERATION's
#     comment loses the formula 100 × (1 − d × days / 360);
#   - docs/adr/price_source.md: there is no "LM-667: PLACEHOLDER and
#     NYFED_OPERATION" section, or it does not name both values or the Python
#     helper;
#   - Java, Rust or JS hand-written source names a bill-price-from-discount-
#     rate helper (bill_price, billPrice, price_from_discount, ...).
# Usage: lm667-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
proto="$root/ledger-models-protos/fintekkers/models/price/price_source.proto"
adr="$root/docs/adr/price_source.md"
fail=0

problem() { echo "lm667-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# join: comment lines joined into one line with the // markers dropped, so a
# sentence may wrap.
join() { sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr '\n' ' ' | tr -s ' '; }

# above <regex>: the comment block right above the first line matching regex.
above() {
  awk -v re="$1" '
    /^[[:space:]]*\/\// { buf = buf $0 "\n"; next }
    $0 ~ re { printf "%s", buf; exit }
    { buf = "" }
  ' "$proto" | join
}

values="$(awk '
  /^enum PriceSourceProto/ { inside = 1; next }
  inside && /^}/ { exit }
  inside { sub(/\/\/.*/, ""); gsub(/[[:space:]]/, ""); if ($0 != "") print }
' "$proto" | tr '\n' ' ')"
[ "$values" = 'UNKNOWN_PRICE_SOURCE=0; MARKET=1; TRADE=2; QUOTE=3; TRADE_REPORT=4; EVALUATED=5; PLACEHOLDER=6; NYFED_OPERATION=7; ' ] ||
  problem "PriceSourceProto values changed: $values"

grep -qE '^[[:space:]]*UNKNOWN_PRICE_SOURCE = 0;.*Read as MARKET' "$proto" ||
  problem 'the UNKNOWN_PRICE_SOURCE comment no longer says unset reads as MARKET'

placeholder="$(above 'PLACEHOLDER = 6;')"
if [ -z "$placeholder" ]; then
  problem 'PLACEHOLDER has no comment'
else
  need "$placeholder" 'a stand-in price, entered so a position can be valued when no observed price exists' \
    'the PLACEHOLDER comment no longer defines a stand-in price'
  need "$placeholder" 'Never an observed market price: is_market_price is false in every language.' \
    'the PLACEHOLDER comment no longer says it is not a market price'
fi

nyfed="$(above 'NYFED_OPERATION = 7;')"
if [ -z "$nyfed" ]; then
  problem 'NYFED_OPERATION has no comment'
else
  need "$nyfed" 'a price from a Federal Reserve Bank of New York open-market operation result' \
    'the NYFED_OPERATION comment no longer defines a NY Fed operation price'
  need "$nyfed" '100 × (1 − d × days / 360)' \
    'the NYFED_OPERATION comment no longer states the formula 100 × (1 − d × days / 360)'
  need "$nyfed" 'Not MARKET: is_market_price is false in every language.' \
    'the NYFED_OPERATION comment no longer says it is not a market price'
fi

if [ ! -f "$adr" ]; then
  problem 'docs/adr/price_source.md is missing'
else
  # The LM-667 section: from its heading to the next "## " or "### ".
  section="$(awk '
    /^### LM-667: PLACEHOLDER and NYFED_OPERATION[[:space:]]*$/ { inside = 1; next }
    inside && /^##+ / { exit }
    inside { print }
  ' "$adr" | tr '\n' ' ' | tr -s ' ')"
  if [ -z "$section" ]; then
    problem 'the ADR has no "LM-667: PLACEHOLDER and NYFED_OPERATION" section'
  else
    need "$section" '`PLACEHOLDER`' 'the LM-667 ADR section does not name PLACEHOLDER'
    need "$section" '`NYFED_OPERATION`' 'the LM-667 ADR section does not name NYFED_OPERATION'
    need "$section" 'fintekkers.wrappers.models.security.bill_rate' \
      'the LM-667 ADR section does not name the Python helper module'
  fi
fi

# Python only: no rate helper in Java, Rust or JS hand-written source.
# Generated bindings live outside these directories.
sources=("$root/ledger-models-java/src/main" "$root/ledger-models-rust/fintekkers" "$root/ledger-models-javascript/node/wrappers")
for dir in "${sources[@]}"; do
  [ -d "$dir" ] || problem "${dir#"$root"/} is missing: cannot check for a rate helper copy"
done
copies="$(grep -rnIiE --exclude='*.map' 'bill_?price|price_?from_?discount' "${sources[@]}" 2>/dev/null || true)"
[ -z "$copies" ] || problem "bill rate helper outside Python (it is Python only):
$copies"

exit "$fail"
