#!/usr/bin/env bash
# LM-652: the strategy role is defined in the proto comment, and the ADR and
# release notes point to it. Fails when:
#   - strategy.proto: StrategyRoleProto's values are not exactly
#     UNKNOWN_STRATEGY_ROLE=0, CUSTOMER_PRINCIPAL=1 and BUSINESS_INCOME=2, the
#     enum comment no longer says it is the only definition, a value has no
#     comment right above it or loses its defining sentence, or the comment
#     above role = 12 no longer says it is optional and unset is never read as
#     either role;
#   - docs/adr/strategy_role.md: there is no "Campaign strategies" section, or
#     it does not name both roles or point to the StrategyRoleProto comment;
#   - docs/release-notes/lm-652.md: it is missing, does not name
#     StrategyProto.role, or has no "First released in:" line (Deploy writes
#     the version there).
# Usage: lm652-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
proto="$root/ledger-models-protos/fintekkers/models/strategy/strategy.proto"
adr="$root/docs/adr/strategy_role.md"
notes="$root/docs/release-notes/lm-652.md"
fail=0

problem() { echo "lm652-proto-comments: $1" >&2; fail=1; }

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
  /^enum StrategyRoleProto/ { inside = 1; next }
  inside && /^}/ { exit }
  inside { sub(/\/\/.*/, ""); gsub(/[[:space:]]/, ""); if ($0 != "") print }
' "$proto" | tr '\n' ' ')"
[ "$values" = 'UNKNOWN_STRATEGY_ROLE=0; CUSTOMER_PRINCIPAL=1; BUSINESS_INCOME=2; ' ] ||
  problem "StrategyRoleProto values changed: $values"

spec="$(above '^enum StrategyRoleProto')"
need "$spec" 'This comment is the only definition of each value: wrappers, validators and docs must not redefine them.' \
  'the StrategyRoleProto comment no longer says it is the only definition'

unknown="$(above 'UNKNOWN_STRATEGY_ROLE = 0;')"
if [ -z "$unknown" ]; then
  problem 'UNKNOWN_STRATEGY_ROLE has no comment'
else
  need "$unknown" 'Unset. The strategy has no declared role. Not a third role: readers must not treat it as either role below.' \
    'the UNKNOWN_STRATEGY_ROLE comment no longer says unset is not a role'
fi
customer="$(above 'CUSTOMER_PRINCIPAL = 1;')"
if [ -z "$customer" ]; then
  problem 'CUSTOMER_PRINCIPAL has no comment'
else
  need "$customer" "Positions here belong to customers. The business holds them on the customers' behalf and owes them back. They are never business income." \
    'the CUSTOMER_PRINCIPAL comment no longer defines customer principal'
fi
income="$(above 'BUSINESS_INCOME = 2;')"
if [ -z "$income" ]; then
  problem 'BUSINESS_INCOME has no comment'
else
  need "$income" 'Positions here belong to the business: fees, margin and other earned income. No customer has a claim on them.' \
    'the BUSINESS_INCOME comment no longer defines business income'
fi

role="$(above 'StrategyRoleProto role = 12;')"
if [ -z "$role" ]; then
  problem 'strategy.proto has no comment above role = 12'
else
  need "$role" 'Optional. Unset (UNKNOWN_STRATEGY_ROLE) means no role was declared; it is never read as CUSTOMER_PRINCIPAL or BUSINESS_INCOME.' \
    'the role = 12 comment no longer says it is optional and unset is never read as either role'
fi

if [ ! -f "$adr" ]; then
  problem 'docs/adr/strategy_role.md is missing'
else
  # The "Campaign strategies" section: from its heading to the next "## ".
  campaign="$(awk '
    /^## Campaign strategies[[:space:]]*$/ { inside = 1; next }
    inside && /^## / { exit }
    inside { print }
  ' "$adr" | tr '\n' ' ' | tr -s ' ')"
  if [ -z "$campaign" ]; then
    problem 'the ADR has no "Campaign strategies" section'
  else
    need "$campaign" '`CUSTOMER_PRINCIPAL`' 'the Campaign strategies section does not name CUSTOMER_PRINCIPAL'
    need "$campaign" '`BUSINESS_INCOME`' 'the Campaign strategies section does not name BUSINESS_INCOME'
    need "$campaign" 'Each role means what the `StrategyRoleProto` comment says.' \
      'the Campaign strategies section no longer points to the StrategyRoleProto comment'
  fi
fi

if [ ! -f "$notes" ]; then
  problem 'docs/release-notes/lm-652.md is missing'
else
  grep -qF 'StrategyProto.role' "$notes" || problem 'the release notes do not name StrategyProto.role'
  grep -qE '^First released in: .+' "$notes" || problem 'the release notes have no "First released in:" line'
fi

exit "$fail"
