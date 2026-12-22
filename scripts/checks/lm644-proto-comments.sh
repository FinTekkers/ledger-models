#!/usr/bin/env bash
# LM-644: the cash settlement lifecycle is stated in the proto comments and
# the ADR. Fails when:
#   - transaction.proto: the comment right above settlement_date = 16 no
#     longer says it holds the estimated payout date while PENDING and the
#     actual payout date once SETTLED, or no longer names the as_of query;
#   - settlement_status.proto: the SettlementStatusProto comment no longer
#     states the allowed moves (pending -> settled -> cancelled, nothing back
#     to PENDING, nothing out of cancelled) or that UNSPECIFIED reads as today;
#   - transaction_type.proto: DEPOSIT is no longer commented as a cash
#     receipt, WITHDRAWAL as a cash payout, or FEE=9 as a cash payout;
#   - position_status.proto: the PositionStatusProto values are not exactly
#     UNKNOWN=0, HYPOTHETICAL=1, INTENDED=2 and EXECUTED=3, or the comment
#     pointing to SettlementStatusProto is gone;
#   - docs/adr/cash_settlement_lifecycle.md: the allowed moves, the no-move
#     back sentence or the as_of sentence is gone.
# Usage: lm644-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
models="$root/ledger-models-protos/fintekkers/models"
transaction="$models/transaction/transaction.proto"
status="$models/transaction/settlement_status.proto"
types="$models/transaction/transaction_type.proto"
position_status="$models/position/position_status.proto"
adr="$root/docs/adr/cash_settlement_lifecycle.md"
fail=0

problem() { echo "lm644-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# join: comment lines joined into one line with the // markers dropped, so a
# sentence may wrap.
join() { sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr '\n' ' ' | tr -s ' '; }

# The comment block right above settlement_date = 16.
block="$(awk '
  /^[[:space:]]*\/\// { buf = buf $0 "\n"; next }
  /settlement_date = 16;/ { printf "%s", buf; exit }
  { buf = "" }
' "$transaction" | join)"
if [ -z "$block" ]; then
  problem "transaction.proto has no comment above settlement_date = 16"
else
  need "$block" 'While settlement_status is PENDING, settlement_date holds the estimated payout date.' \
    'the settlement_date comment no longer says it holds the estimated payout date while PENDING'
  need "$block" 'Once SETTLED, it holds the actual payout date.' \
    'the settlement_date comment no longer says it holds the actual payout date once SETTLED'
  need "$block" 'Reading the original estimate after settlement needs an as_of query.' \
    'the settlement_date comment no longer says reading the original estimate needs an as_of query'
fi

# The SettlementStatusProto comment, from the first comment line to the enum.
spec="$(awk '
  /^enum SettlementStatusProto/ { exit }
  /^\/\// { print }
' "$status" 2>/dev/null | join)"
if [ -z "$spec" ]; then
  problem "settlement_status.proto has no SettlementStatusProto comment"
else
  need "$spec" 'The allowed moves are pending -> settled -> cancelled.' \
    'the SettlementStatusProto comment no longer states the allowed moves'
  need "$spec" 'Nothing moves back to PENDING, and nothing leaves cancelled.' \
    'the SettlementStatusProto comment no longer says nothing moves back to PENDING or leaves cancelled'
  need "$spec" 'UNSPECIFIED is what every transaction written before LM-644 decodes to. It reads and counts exactly as rows do today' \
    'the SettlementStatusProto comment no longer says UNSPECIFIED reads and counts as today'
fi

grep -qE '^[[:space:]]*DEPOSIT=3; // A cash receipt' "$types" ||
  problem 'DEPOSIT=3 is no longer commented as a cash receipt'
grep -qE '^[[:space:]]*WITHDRAWAL=4; // A cash payout' "$types" ||
  problem 'WITHDRAWAL=4 is no longer commented as a cash payout'
fee="$(awk '
  /^[[:space:]]*\/\// { buf = buf $0 "\n"; next }
  /^[[:space:]]*FEE=9;/ { printf "%s", buf; exit }
  { buf = "" }
' "$types" | join)"
need "$fee" 'A fee paid: a cash payout, so its direction is -1.' \
  'FEE=9 is gone or no longer commented as a cash payout with direction -1'

# PositionStatusProto keeps exactly its four values (LM-644 guardrail 1).
values="$(awk '
  /^enum PositionStatusProto/ { inside = 1; next }
  inside && /^}/ { exit }
  inside { sub(/\/\/.*/, ""); gsub(/[[:space:]]/, ""); if ($0 != "") print }
' "$position_status" | tr '\n' ' ')"
[ "$values" = 'UNKNOWN=0; HYPOTHETICAL=1; INTENDED=2; EXECUTED=3; ' ] ||
  problem "PositionStatusProto values changed: $values"
grep -qF 'for settlement see fintekkers.models.transaction.SettlementStatusProto' "$position_status" ||
  problem 'PositionStatusProto no longer points to SettlementStatusProto'

if [ ! -f "$adr" ]; then
  problem 'docs/adr/cash_settlement_lifecycle.md is missing'
else
  text="$(tr '\n' ' ' <"$adr" | tr -s ' ')"
  need "$text" 'The allowed moves are pending → settled → cancelled' \
    'the ADR no longer states the allowed moves'
  need "$text" 'There is no move back to pending, and none out of cancelled.' \
    'the ADR no longer says there is no move back to pending and none out of cancelled'
  need "$text" 'Reading the original estimate needs an `as_of` query' \
    'the ADR no longer says reading the original estimate needs an as_of query'
fi

exit "$fail"
