#!/usr/bin/env bash
# LM-574: the proto comments are the spec for the opt-in per-lot cost-basis
# breakdown (valuation-service codes to them), the ADR says why lots are keyed
# by index, and the weighted ADJUSTED_COST_BASIS is untouched. Fails when:
#   - measure.proto: the ADJUSTED_COST_BASIS block (its comment and
#     declaration, from the previous value's line) differs from the base's
#     (guardrail 2). Checked only while the base has no lot_cost_basis = 80:
#     the guardrail binds LM-574's own change, and a later item (e.g. LM-573)
#     may amend the measure;
#   - valuation_response.proto: LotCostBasisProto.lot_index no longer says it
#     is zero-based in request lot order; lot_cost_basis = 80 is gone, or its
#     comment no longer says lot_index is zero-based in request lot order,
#     that closed lots (open_quantity unset or zero) are left out, which
#     products it covers and that MbsInput is ignored (LM-596: the MBS
#     breakdown is not specified yet), the quantity-weighted
#     sum, or that the list is all-or-nothing, never partial;
#   - product_inputs.proto: the include_lot_breakdown = 3 comment no longer
#     names the products, or no longer says MbsInput.cost_basis lots are
#     accepted (LM-590 replaced "Ignored on MbsInput");
#   - docs/adr/per_lot_cost_basis.md: no "Why lots are keyed by index, not by
#     a new TaxLotProto id" section, or that section no longer names
#     TaxLotProto.
# Usage: lm574-proto-comments.sh [root [base]]. root defaults to the repo
# root; base, the commit the ADJUSTED_COST_BASIS block is compared to,
# defaults to the merge base of HEAD and origin/main (or main), read from this
# script's own repository. LM574_BASE_DIR, when set, is a directory holding
# the base's protos instead (for the tests).
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
root="${1:-$(git -C "$repo" rev-parse --show-toplevel)}"
base="${2:-$(git -C "$repo" merge-base HEAD origin/main 2>/dev/null || git -C "$repo" merge-base HEAD main)}"
protos="ledger-models-protos/fintekkers"
measure="$protos/models/position/measure.proto"
response_path="$protos/requests/valuation/valuation_response.proto"
response="$root/$response_path"
inputs="$root/$protos/requests/valuation/product_inputs.proto"
adr="$root/docs/adr/per_lot_cost_basis.md"
fail=0

# above <file> <declaration regex> [message]: the `//` lines directly above
# the line declaring it (inside `message`, when given), joined into one line
# with the markers dropped, so a sentence may wrap.
above() {
  awk -v decl="$2" -v msg="${3:-}" '
    msg != "" && $0 ~ "^message " msg " \\{" { inside = 1; next }
    msg != "" && inside && /^\}/ { inside = 0 }
    msg != "" && !inside { next }
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

# acb_block: every line after the previous value's declaration through the
# ADJUSTED_COST_BASIS declaration, verbatim, read from stdin.
acb_block() {
  awk '
    /^[[:space:]]*ADJUSTED_COST_BASIS = [0-9]+;/ { printf "%s%s\n", buf, $0; found = 1; exit }
    !/^[[:space:]]*\/\// && /= [0-9]+;/ { buf = ""; next }
    { buf = buf $0 "\n" }
    END { if (!found) exit 1 }
  '
}

problem() { echo "lm574-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

products='Products: Bond (TREASURY_NOTE, TREASURY_BOND, SOVEREIGN_BOND, CORP_BOND, AGENCY, MUNI_BOND, TBILL, STRIPS), TIPS, and FRN (TREASURY_FRN; SOFR and FED_FUNDS FRNs).'
mbs='Ignored on MbsInput: the MBS per-lot breakdown is not specified yet'
mbs_lots='MbsInput.cost_basis lots are accepted (LM-590)'

# base_show <path>: the file at the base, from LM574_BASE_DIR or git.
base_show() {
  if [ -n "${LM574_BASE_DIR:-}" ]; then cat "$LM574_BASE_DIR/$1"; else git -C "$repo" show "$base:$1"; fi
}

# Guardrail 2: the weighted measure is byte-for-byte the base's, while
# LM-574 is not yet on the base. Read the base files whole first: acb_block
# exits early, and a pipe from git show would then fail on SIGPIPE under
# pipefail.
if ! base_response="$(base_show "$response_path")"; then
  problem "valuation_response.proto is missing at ${base:0:12}"
elif grep -qF 'repeated LotCostBasisProto lot_cost_basis = 80;' <<<"$base_response"; then
  : # LM-574 is merged: later items own changes to ADJUSTED_COST_BASIS.
elif ! base_measure="$(base_show "$measure")"; then
  problem "measure.proto is missing at ${base:0:12}"
elif ! before="$(acb_block <<<"$base_measure")"; then
  problem "measure.proto at ${base:0:12} has no ADJUSTED_COST_BASIS"
elif ! after="$(acb_block <"$root/$measure")"; then
  problem 'measure.proto has no ADJUSTED_COST_BASIS'
elif [ "$before" != "$after" ]; then
  problem "the ADJUSTED_COST_BASIS block in measure.proto differs from ${base:0:12}"
  diff <(echo "$before") <(echo "$after") >&2 || true
fi

index="$(above "$response" 'uint32 lot_index = 1;' LotCostBasisProto)" \
  || problem 'LotCostBasisProto.lot_index = 1 is gone'
need "$index" 'Zero-based position of the lot in CostBasisInput.lots, in request lot order.' \
  'the lot_index comment no longer says it is zero-based in request lot order'

lots="$(above "$response" 'repeated LotCostBasisProto lot_cost_basis = 80;' ValuationResponseProto)" \
  || problem 'ValuationResponseProto.lot_cost_basis = 80 is gone'
need "$lots" 'lot_index is zero-based in request lot order' \
  'the lot_cost_basis comment no longer says lot_index is zero-based in request lot order'
need "$lots" 'Closed lots (open_quantity unset or zero) are left out.' \
  'the lot_cost_basis comment no longer says closed lots (open_quantity unset or zero) are left out'
need "$lots" "$products" 'the lot_cost_basis comment no longer names the products'
need "$lots" "$mbs" 'the lot_cost_basis comment no longer says MbsInput is ignored'
need "$lots" 'ADJUSTED_COST_BASIS in measure_results equals the quantity-weighted sum of the entries: sum(open_quantity_i * adjusted_cost_basis_i) / sum(open_quantity_i)' \
  'the lot_cost_basis comment no longer states the quantity-weighted sum'
need "$lots" 'All-or-nothing: every open lot when ADJUSTED_COST_BASIS is present, never partial.' \
  'the lot_cost_basis comment no longer says the list is all-or-nothing'

flag="$(above "$inputs" 'bool include_lot_breakdown = 3;' CostBasisInput)" \
  || problem 'CostBasisInput.include_lot_breakdown = 3 is gone'
need "$flag" "$products" 'the include_lot_breakdown comment no longer names the products'
need "$flag" "$mbs_lots" 'the include_lot_breakdown comment no longer says MbsInput.cost_basis lots are accepted'

section="$(sed -n '/^### Why lots are keyed by index, not by a new TaxLotProto id$/,/^##/{/^### Why/!{/^##/!p}}' "$adr" 2>/dev/null)"
if ! grep -qx '### Why lots are keyed by index, not by a new TaxLotProto id' "$adr" 2>/dev/null; then
  problem 'docs/adr/per_lot_cost_basis.md has no "Why lots are keyed by index, not by a new TaxLotProto id" section'
else
  need "$section" 'TaxLotProto' 'the ADR section on keying by index no longer names TaxLotProto'
fi

exit "$fail"
