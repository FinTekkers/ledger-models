#!/usr/bin/env bash
# LM-685: the option contract's units and rules are stated where the spec
# lives. Fails when:
#   - security.proto: the comment right above OptionDetailsProto.strike no
#     longer says the strike is per share (never per contract), the one above
#     multiplier no longer says shares per contract, or the one above
#     underlier_product_type no longer says the validators do not resolve the
#     link;
#   - field_violation.proto: FieldViolationProto.code = 4 has no comment
#     calling it a stable, machine-readable rule id;
#   - docs/adr/option_contract.md is missing, or has no non_bond_details
#     rationale or no "How the underlier type is read" section;
#   - registry-versioning.md still says strike and expiry live on
#     SecurityProto directly, or that instrument fields belong on
#     SecurityProto itself;
#   - hierarchy-examples.md still says EQUITY_VANILLA covers SPX index
#     options, or no longer says SPX options are refused in step 1.
# Usage: lm685-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
security="$root/ledger-models-protos/fintekkers/models/security/security.proto"
violation="$root/ledger-models-protos/fintekkers/requests/util/errors/field_violation.proto"
adr="$root/docs/adr/option_contract.md"
registry="$root/ledger-models-protos/registry-versioning.md"
examples="$root/ledger-models-protos/hierarchy-examples.md"
fail=0

problem() { echo "lm685-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# join: comment lines joined into one line with the // markers dropped, so a
# sentence may wrap.
join() { sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr '\n' ' ' | tr -s ' '; }

# above <file> <regex>: the comment block right above the first line matching regex.
above() {
  awk -v re="$2" '
    /^[[:space:]]*\/\// { buf = buf $0 "\n"; next }
    $0 ~ re { printf "%s", buf; exit }
    { buf = "" }
  ' "$1" | join
}

for f in "$security" "$violation" "$registry" "$examples"; do
  [ -f "$f" ] || problem "${f#"$root"/} is missing"
done
[ "$fail" -eq 0 ] || exit 1

strike="$(above "$security" 'DecimalValueProto strike = 2;')"
need "$strike" 'Strike price per share of the underlier' 'the strike comment no longer says the strike is per share'
need "$strike" 'Per share, never per contract' 'the strike comment no longer says never per contract'

multiplier="$(above "$security" 'DecimalValueProto multiplier = 5;')"
need "$multiplier" 'Contract multiplier in shares per contract' \
  'the multiplier comment no longer says shares per contract'

underlier_type="$(above "$security" 'ProductTypeProto underlier_product_type = 9;')"
need "$underlier_type" 'without resolving the link' \
  'the underlier_product_type comment no longer says the validators do not resolve the link'

code="$(above "$violation" 'string code = 4;')"
need "$code" 'Stable, machine-readable id of the rule that failed' \
  'FieldViolationProto.code has no stable rule id comment'

if [ ! -f "$adr" ]; then
  problem 'docs/adr/option_contract.md is missing'
else
  text="$(cat "$adr")"
  need "$text" '**Why a `non_bond_details` case.**' 'the ADR has no non_bond_details rationale'
  need "$text" '### How the underlier type is read' 'the ADR has no "How the underlier type is read" section'
fi

grep -qF 'live on `SecurityProto` directly' "$registry" &&
  problem 'registry-versioning.md still says strike and expiry live on SecurityProto directly'
grep -qF 'They belong on `SecurityProto` (instrument fields)' "$registry" &&
  problem 'registry-versioning.md still says instrument fields belong on SecurityProto itself'
grep -qF 'strike and expiry on `OptionDetailsProto`' "$registry" ||
  problem 'registry-versioning.md does not say strike and expiry live on OptionDetailsProto'

grep -qF 'covers both AAPL options and SPX index options' "$examples" &&
  problem 'hierarchy-examples.md still says EQUITY_VANILLA covers SPX index options'
grep -qF 'SPX and other index options are **refused** in step 1' "$examples" ||
  problem 'hierarchy-examples.md does not say SPX index options are refused in step 1'

exit "$fail"
