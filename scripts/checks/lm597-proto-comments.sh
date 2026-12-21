#!/usr/bin/env bash
# LM-597: the proto comments are the spec for the PSA speed the MBS model ran
# at (valuation-service codes to them under VS-71), and the ADR records the
# units and why LM-597 reuses LM-590's MbsInput fields.
# Fails when:
#   - product_inputs.proto: the MbsInput header no longer says the override
#     and model yield are prepayment (11, PSA, USER) and model_yield (15),
#     that LM-597 adds no MbsInput field, that a missing history, factor,
#     speed, term or price is INVALID_ARGUMENT, or that nothing falls back to
#     bullet pricing;
#   - prepayment = 11 or model_yield = 15 is gone, or the prepayment comment
#     no longer names the override (PSA, USER), says percent (150 = 150% PSA),
#     points to psa_speed_used, or names WEIGHTED_AVERAGE_LIFE in years;
#   - valuation_response.proto: psa_speed_used = 90 is gone, or its comment
#     no longer says percent (150 = 150% PSA), not a fraction or multiplier,
#     equals prepayment.speed for PSA, never mbs_extension.psa_speed or a
#     default, set whenever the model runs (clean_price too), unset for CPR,
#     with no model price (INVALID_ARGUMENT, never a default or bullet
#     pricing) and for products other than MBS, or WEIGHTED_AVERAGE_LIFE in
#     years;
#   - security.proto: the MbsExtensionProto.wac line differs from the base's
#     (guardrail: wac and its units are not changed);
#   - docs/adr/mbs_prepayment_inputs.md: missing, or no longer names
#     psa_speed_used, prepayment, model_yield, MbsExtensionProto.wac, percent
#     and fraction, or the reuse of LM-590's fields.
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

wal='WEIGHTED_AVERAGE_LIFE measure (LM-595), in years.'

header="$(above "$inputs" 'message MbsInput [{]')" || problem 'message MbsInput is gone'
need "$header" 'prepayment (11) with convention PSA and source USER, and model_yield (15).' \
  'the MbsInput header no longer says the override and model yield are prepayment (11) and model_yield (15)'
need "$header" 'LM-597 adds no MbsInput field.' 'the MbsInput header no longer says LM-597 adds no MbsInput field'
need "$header" 'missing history, factor, speed, term or price fails with INVALID_ARGUMENT' \
  'the MbsInput header no longer says a missing history, factor, speed, term or price is INVALID_ARGUMENT'
need "$header" 'nothing falls back to bullet pricing' 'the MbsInput header no longer says nothing falls back to bullet pricing'

above "$inputs" 'fintekkers.models.util.DecimalValueProto model_yield = 15;' MbsInput >/dev/null \
  || problem 'MbsInput.model_yield = 15 is gone'
speed="$(above "$inputs" 'PrepaymentAssumptionProto prepayment = 11;' MbsInput)" \
  || problem 'MbsInput.prepayment = 11 is gone'
need "$speed" 'PSA speed override (LM-597): convention PSA, source USER.' \
  'the prepayment comment no longer names the PSA speed override (PSA, USER)'
need "$speed" 'a percent of the PSA benchmark: 150 = 150% PSA, not 1.5.' \
  'the prepayment comment no longer says percent (150 = 150% PSA)'
need "$speed" 'comes back as ValuationResponseProto.psa_speed_used' \
  'the prepayment comment no longer points to psa_speed_used'
need "$speed" "$wal" 'the prepayment comment no longer names WEIGHTED_AVERAGE_LIFE in years'

used="$(above "$response" 'fintekkers.models.util.DecimalValueProto psa_speed_used = 90;' ValuationResponseProto)" \
  || problem 'ValuationResponseProto.psa_speed_used = 90 is gone'
need "$used" 'in percent of the PSA benchmark: 150 = 150% PSA.' \
  'the psa_speed_used comment no longer says percent (150 = 150% PSA)'
need "$used" 'A percent, not a decimal fraction and not a multiplier.' \
  'the psa_speed_used comment no longer says it is not a fraction or multiplier'
need "$used" 'Equals MbsInput.prepayment.speed (11) when its convention is PSA' \
  'the psa_speed_used comment no longer says it equals prepayment.speed for PSA'
need "$used" 'Never read from mbs_extension.psa_speed and never a default speed.' \
  'the psa_speed_used comment no longer says never mbs_extension.psa_speed or a default speed'
need "$used" 'Set whenever the MBS model runs, including when the price comes from clean_price' \
  'the psa_speed_used comment no longer says it is set whenever the model runs'
need "$used" 'Unset when the prepayment convention is CPR' 'the psa_speed_used comment no longer says unset for CPR'
need "$used" 'Unset when no model price was produced' 'the psa_speed_used comment no longer says unset with no model price'
need "$used" 'is INVALID_ARGUMENT, never a default or bullet pricing.' \
  'the psa_speed_used comment no longer says INVALID_ARGUMENT, never a default or bullet pricing'
need "$used" 'Always unset for products other than MBS.' 'the psa_speed_used comment no longer says unset for non-MBS products'
need "$used" 'WEIGHTED_AVERAGE_LIFE, LM-595, in years' 'the psa_speed_used comment no longer names WEIGHTED_AVERAGE_LIFE in years'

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
  for name in psa_speed_used prepayment model_yield MbsExtensionProto.wac percent fraction; do
    need "$text" "$name" "docs/adr/mbs_prepayment_inputs.md no longer names $name"
  done
  need "$text" "So LM-597 reuses LM-590's fields, keeps their numbers, names, types and units, and adds only the output." \
    "docs/adr/mbs_prepayment_inputs.md no longer states the reuse of LM-590's fields"
fi

exit "$fail"
