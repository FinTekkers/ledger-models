#!/usr/bin/env bash
# LM-597: the proto comments are the spec for the MBS prepayment speed
# override, the model yield and the speed used (valuation-service codes to
# them under VS-71), and the ADR records the units and the 10-19 split.
# Fails when:
#   - product_inputs.proto: the MbsInput header no longer says 10-11 are
#     taken by LM-597 and 12-19 are still free, no longer maps speed, factor,
#     term and price to their fields, no longer says a missing one is
#     INVALID_ARGUMENT with never a default speed and never bullet pricing,
#     or no longer names WEIGHTED_AVERAGE_LIFE in years;
#   - psa_speed_override = 10 is gone, or its comment no longer says percent
#     (150 = 150% PSA), that it takes precedence over mbs_extension.psa_speed,
#     that psa_speed is never read as a fallback, never a default speed or
#     bullet pricing, or WEIGHTED_AVERAGE_LIFE in years;
#   - model_yield = 11 is gone, or its comment no longer says decimal
#     fraction, bond-equivalent with semi-annual compounding, what happens
#     when clean_price is also set, or INVALID_ARGUMENT with neither set;
#   - valuation_response.proto: psa_speed_used = 90 is gone, or its comment
#     no longer says percent, set whenever the model runs (clean_price-only
#     too), unset with no model price and for products other than MBS, never
#     a default speed, or WEIGHTED_AVERAGE_LIFE;
#   - security.proto: the MbsExtensionProto.wac line differs from the base's
#     (guardrail: wac and its units are not changed);
#   - docs/adr/mbs_prepayment_inputs.md: missing, or no longer names the
#     three fields, MbsExtensionProto.wac, percent and fraction, or the 10/11
#     versus 12+ split.
# Usage: lm597-proto-comments.sh [root [base]]. root defaults to the repo
# root; base, the commit the wac line is compared to, defaults to the merge
# base of HEAD and origin/main (or main), read from this script's own
# repository. LM597_BASE_DIR, when set, is a directory holding the base's
# protos instead (for the tests).
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
root="${1:-$(git -C "$repo" rev-parse --show-toplevel)}"
base="${2:-$(git -C "$repo" merge-base HEAD origin/main 2>/dev/null || git -C "$repo" merge-base HEAD main)}"
protos="ledger-models-protos/fintekkers"
security_path="$protos/models/security/security.proto"
inputs="$root/$protos/requests/valuation/product_inputs.proto"
response="$root/$protos/requests/valuation/valuation_response.proto"
adr="$root/docs/adr/mbs_prepayment_inputs.md"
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

problem() { echo "lm597-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

never='never a default speed and never a fallback to bullet pricing'
wal='WEIGHTED_AVERAGE_LIFE measure (LM-595), in years'

header="$(above "$inputs" 'message MbsInput [{]')" || problem 'message MbsInput is gone'
need "$header" 'Taken: 10-11 (LM-597: psa_speed_override, model_yield).' \
  'the MbsInput header no longer says 10-11 are taken by LM-597'
need "$header" 'Still free: 12-19, kept for LM-596 and later curve inputs.' \
  'the MbsInput header no longer says 12-19 are still free for LM-596'
need "$header" '- speed: psa_speed_override;' 'the MbsInput header no longer maps speed to psa_speed_override'
need "$header" '- factor: security.mbs_extension.current_factor;' \
  'the MbsInput header no longer maps factor to mbs_extension.current_factor'
need "$header" '- term: security.mbs_extension.wam and security.bond_details.maturity_date;' \
  'the MbsInput header no longer maps term to wam and maturity_date'
need "$header" '- price: clean_price or model_yield.' 'the MbsInput header no longer maps price to clean_price or model_yield'
need "$header" 'A missing speed, factor, term or price is INVALID_ARGUMENT' \
  'the MbsInput header no longer says a missing speed, factor, term or price is INVALID_ARGUMENT'
need "$header" "There is $never" 'the MbsInput header no longer says never a default speed and never bullet pricing'
need "$header" "$wal" 'the MbsInput header no longer names WEIGHTED_AVERAGE_LIFE in years'

speed="$(above "$inputs" 'fintekkers.models.util.DecimalValueProto psa_speed_override = 10;' MbsInput)" \
  || problem 'MbsInput.psa_speed_override = 10 is gone'
need "$speed" 'in percent of the PSA benchmark: 150 = 150% PSA' \
  'the psa_speed_override comment no longer says percent (150 = 150% PSA)'
need "$speed" 'A percent, not a decimal fraction and not a multiplier' \
  'the psa_speed_override comment no longer says it is not a fraction or multiplier'
need "$speed" 'Takes precedence over security.mbs_extension.psa_speed' \
  'the psa_speed_override comment no longer says it takes precedence over mbs_extension.psa_speed'
need "$speed" 'never read as a fallback' 'the psa_speed_override comment no longer says psa_speed is never read as a fallback'
need "$speed" 'Unset is INVALID_ARGUMENT' 'the psa_speed_override comment no longer says unset is INVALID_ARGUMENT'
need "$speed" "$never" 'the psa_speed_override comment no longer says never a default speed and never bullet pricing'
need "$speed" "$wal" 'the psa_speed_override comment no longer names WEIGHTED_AVERAGE_LIFE in years'

yld="$(above "$inputs" 'fintekkers.models.util.DecimalValueProto model_yield = 11;' MbsInput)" \
  || problem 'MbsInput.model_yield = 11 is gone'
need "$yld" 'as a decimal fraction (0.045 = 4.5%)' 'the model_yield comment no longer says decimal fraction (0.045 = 4.5%)'
need "$yld" 'Bond-equivalent yield: semi-annual compounding' \
  'the model_yield comment no longer names the bond-equivalent, semi-annual convention'
need "$yld" 'When both clean_price and model_yield are set, model_yield drives the model price and clean_price stays the market price' \
  'the model_yield comment no longer says what happens when clean_price is also set'
need "$yld" 'With neither set the request is INVALID_ARGUMENT' \
  'the model_yield comment no longer says neither set is INVALID_ARGUMENT'
need "$yld" 'never a fallback to bullet pricing' 'the model_yield comment no longer says never bullet pricing'

used="$(above "$response" 'fintekkers.models.util.DecimalValueProto psa_speed_used = 90;' ValuationResponseProto)" \
  || problem 'ValuationResponseProto.psa_speed_used = 90 is gone'
need "$used" 'in percent of the PSA benchmark: 150 = 150% PSA' \
  'the psa_speed_used comment no longer says percent (150 = 150% PSA)'
need "$used" 'Set whenever the MBS model runs, including on a clean_price-only request' \
  'the psa_speed_used comment no longer says it is set whenever the model runs'
need "$used" 'Unset when no model price was produced' 'the psa_speed_used comment no longer says unset with no model price'
need "$used" 'Always unset for products other than MBS.' 'the psa_speed_used comment no longer says unset for non-MBS products'
need "$used" 'never a default speed' 'the psa_speed_used comment no longer says never a default speed'
need "$used" 'WEIGHTED_AVERAGE_LIFE' 'the psa_speed_used comment no longer names WEIGHTED_AVERAGE_LIFE'

# base_show <path>: the file at the base, from LM597_BASE_DIR or git.
base_show() {
  if [ -n "${LM597_BASE_DIR:-}" ]; then cat "$LM597_BASE_DIR/$1"; else git -C "$repo" show "$base:$1"; fi
}

# Guardrail: MbsExtensionProto.wac, its comment and units, is the base's.
wac_line() { grep -E '^[[:space:]]*fintekkers\.models\.util\.DecimalValueProto wac = 3;' || true; }
if ! base_security="$(base_show "$security_path")"; then
  problem "security.proto is missing at ${base:0:12}"
else
  before="$(wac_line <<<"$base_security")"
  after="$(wac_line <"$root/$security_path")"
  if [ -z "$before" ]; then
    problem "security.proto at ${base:0:12} has no MbsExtensionProto.wac = 3"
  elif [ "$before" != "$after" ]; then
    problem "the MbsExtensionProto.wac line in security.proto differs from ${base:0:12}"
    diff <(echo "$before") <(echo "$after") >&2 || true
  fi
fi

if [ ! -f "$adr" ]; then
  problem 'docs/adr/mbs_prepayment_inputs.md is missing'
else
  text="$(cat "$adr")"
  for name in psa_speed_override model_yield psa_speed_used MbsExtensionProto.wac percent fraction; do
    need "$text" "$name" "docs/adr/mbs_prepayment_inputs.md no longer names $name"
  done
  need "$text" 'LM-597 takes `10` and `11` only; LM-596 takes `12` upward.' \
    'docs/adr/mbs_prepayment_inputs.md no longer states the 10/11 versus 12+ split'
fi

exit "$fail"
