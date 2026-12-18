#!/usr/bin/env bash
# LM-573: the ADJUSTED_COST_BASIS comment is the spec for a fixed-coupon bond
# with no IssuanceProto.price_for_single_price_auction (VS-219 codes to it),
# and the ADR states the ruling. Fails when:
#   - measure.proto: the "Missing issue price (LM-573)" block is gone or no
#     longer sits between the fixed-rate "Accrual start:" line and "TIPS:", so
#     "the §171 premium path above" points the wrong way;
#   - the block loses the at-or-above-100 rule, §1272(c)(1), §1272(a)(7), the
#     below-100 failure, any of the four unset cases (each named on its own),
#     or the "TBILL and STRIPS never read an issue price" line;
#   - the block adds wording on ratable accrual: the accrual rule within a
#     period is restated by pointer, never changed (VS-203);
#   - the TIPS or Treasury FRN "by design" line is gone or outside its own
#     sub-section;
#   - docs/adr/amortisation_elections.md still says "not yet ruled", or has
#     no "Missing issue price (LM-573)" section.
# Usage: lm573-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
measure="$root/ledger-models-protos/fintekkers/models/position/measure.proto"
adr="$root/docs/adr/amortisation_elections.md"
fail=0

# above <file> <declaration regex>: the `//` lines directly above the line
# declaring it, joined into one line with the markers dropped, so a sentence
# may wrap.
above() {
  awk -v decl="$2" '
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

problem() { echo "lm573-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# span <text> <start> <end>: from the first <start> up to the first <end>
# after it; empty when either is missing.
span() {
  awk -v s="$2" -v e="$3" '{
    i = index($0, s); if (!i) exit
    rest = substr($0, i); j = index(substr(rest, length(s) + 1), e); if (!j) exit
    print substr(rest, 1, length(s) + j - 1)
  }' <<<"$1"
}

acb="$(above "$measure" 'ADJUSTED_COST_BASIS = 4;')" || { problem 'measure.proto has no ADJUSTED_COST_BASIS = 4'; exit 1; }

head='Missing issue price (LM-573):'
fixed_start="Accrual start: from each lot's open_date plus the product's settlement lag"
tips_start='TIPS: amortise in real terms'

block="$(span "$acb" "$head" "$tips_start")"
if [ -z "$block" ]; then
  problem 'the ADJUSTED_COST_BASIS comment has no "Missing issue price (LM-573)" block before TIPS'
else
  # Between the fixed-rate Accrual start line and TIPS: after the Premium and
  # Market discount lines it points to.
  between="$(span "$acb" "$fixed_start" "$tips_start")"
  grep -qF -- "$head" <<<"$between" \
    || problem 'the LM-573 block is not between the fixed-rate "Accrual start:" line and "TIPS:"'
  need "$block" 'Clean price per 100 (TaxLotProto.price) at or above 100: no issue price is needed. The lot takes the §171 premium path above' \
    'the LM-573 block no longer says a lot at or above 100 needs no issue price and takes the §171 premium path'
  need "$block" '§1272(c)(1)' 'the LM-573 block no longer cites §1272(c)(1)'
  need "$block" '§1272(a)(7)' 'the LM-573 block no longer cites §1272(a)(7)'
  need "$block" 'Below 100: an unset issue price makes the request invalid, as today.' \
    'the LM-573 block no longer says a lot below 100 with no issue price makes the request invalid'
  for case in 'multiple-price auctions' 'reopenings' 'corporates' 'munis'; do
    need "$block" "$case" "the LM-573 block no longer names $case as unset"
  done
  need "$block" 'TBILL and STRIPS never read an issue price' \
    'the LM-573 block no longer says TBILL and STRIPS never read an issue price'
  if grep -qi 'ratabl' <<<"$block"; then
    problem 'the LM-573 block adds ratable accrual wording: the accrual rule is restated by pointer, not changed'
  fi
fi

tips="$(span "$acb" "$tips_start" 'FRN: use the equivalent fixed rate')"
need "$tips" 'Missing issue price: by design, unchanged by LM-573.' \
  'the TIPS sub-section has no "Missing issue price: by design" line'
frn="$(span "$acb" 'Treasury FRN (frn_extension.reference_rate_index T_BILL_13_WEEK' 'SOFR and FED_FUNDS FRNs')"
need "$frn" 'Missing issue price: by design, unchanged by LM-573.' \
  'the Treasury FRN sub-section has no "Missing issue price: by design" line'

if grep -qF 'not yet ruled' "$adr"; then
  problem 'docs/adr/amortisation_elections.md still says "not yet ruled"'
fi
section="$(sed -n '/^## Missing issue price (LM-573)$/,/^## /p' "$adr")"
if [ -z "$section" ]; then
  problem 'docs/adr/amortisation_elections.md has no "Missing issue price (LM-573)" section'
else
  need "$section" '§1272(c)(1)' 'the ADR section no longer cites §1272(c)(1)'
  need "$section" 'Below 100 still fails.' 'the ADR section no longer says a lot below 100 still fails'
fi

exit "$fail"
