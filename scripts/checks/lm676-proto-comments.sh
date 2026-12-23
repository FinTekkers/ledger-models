#!/usr/bin/env bash
# LM-676: the dividend income and return-of-capital rulings are in the proto
# comments and ADRs, and no file the item touches carries an equity or ELN
# CUSIP. Fails when:
#   - measure.proto: the comment right above DIVIDEND_INCOME = 42 loses the
#     five-term total return (PROFIT_LOSS + REALIZED_PROFIT_LOSS +
#     MATURITY_PROFIT_LOSS + COUPON_INCOME + DIVIDEND_INCOME) or the sentence
#     that it includes return of capital;
#   - measure.proto: the comment right above ADJUSTED_COST_BASIS = 4 loses
#     "never below zero", the excess-is-a-taxable-gain sentence, "already
#     counted as cash in DIVIDEND_INCOME", "not added to REALIZED_PROFIT_LOSS"
#     or "UNADJUSTED_COST_BASIS is unchanged";
#   - docs/adr/dividend.md: a Crediting rule, DIVIDEND_NS, Skip if the id
#     exists or Return of capital, as modelled section is missing or loses
#     its rule;
#   - docs/adr/etf_lookthrough.md: the EXCLUDED lines (LM-676) section or its
#     Stored excluded holdings section is missing or loses its rule;
#   - a hand-written file LM-676 adds or changes (the list below) is missing,
#     or holds a CUSIP-shaped token: 9 characters, [0-9A-Z]{8} and a valid
#     CUSIP check digit, not issued by the US Treasury (912...). Treasury
#     CUSIPs are allowed; equity and ELN CUSIPs never are
#     (docs/cusip-source.md). Match by ticker instead.
# Usage: lm676-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
proto="$root/ledger-models-protos/fintekkers/models/position/measure.proto"
dividend_adr="$root/docs/adr/dividend.md"
lookthrough_adr="$root/docs/adr/etf_lookthrough.md"
fail=0

# The hand-written files LM-676 adds or changes. Generated bindings and
# committed JS build output are left out: they come from the protos.
scanned=(
  docs/adr/cash_settlement_lifecycle.md
  docs/adr/dividend.md
  docs/adr/etf_lookthrough.md
  docs/adr/pnl_contract.md
  docs/release-notes/lm-676.md
  ledger-models-java/src/main/java/common/models/postion/Measure.java
  ledger-models-java/src/main/java/common/models/security/corporateaction/DividendRules.java
  ledger-models-java/src/main/java/common/models/transaction/TransactionRules.java
  ledger-models-java/src/main/resources/catalog/measures.json
  ledger-models-java/src/test/java/common/models/postion/MeasureTest.java
  ledger-models-java/src/test/java/common/models/security/CorporateActionRoundTripTest.java
  ledger-models-java/src/test/java/common/models/security/MeasureSupportTest.java
  ledger-models-java/src/test/java/common/models/security/corporateaction/DividendRulesTest.java
  ledger-models-java/src/test/java/common/models/transaction/TransactionRoundTripTest.java
  ledger-models-java/src/test/java/common/models/transaction/TransactionSettlementRulesTest.java
  ledger-models-java/src/test/java/protos/serializers/EtfLookthroughContractTest.java
  ledger-models-javascript/catalog/measures.json
  ledger-models-javascript/node/fintekkers/models/position/etf_lookthrough.test.ts
  ledger-models-javascript/node/wrappers/models/position/measure.test.ts
  ledger-models-javascript/node/wrappers/models/price/price_rules.ts
  ledger-models-javascript/node/wrappers/models/security/corporate-action-roundtrip.test.ts
  ledger-models-javascript/node/wrappers/models/security/dividend_rules.test.ts
  ledger-models-javascript/node/wrappers/models/security/dividend_rules.ts
  ledger-models-javascript/node/wrappers/models/security/measure_support.test.ts
  ledger-models-javascript/node/wrappers/models/transaction/dividend_link.test.ts
  ledger-models-javascript/node/wrappers/models/transaction/transaction_rules.ts
  ledger-models-javascript/node/wrappers/models/transaction/transaction_settlement.test.ts
  ledger-models-javascript/node/wrappers/models/utils/decimal.ts
  ledger-models-javascript/node/wrappers/util/object-types.test.ts
  ledger-models-protos/catalog/measures.json
  ledger-models-protos/fintekkers/models/position/measure.proto
  ledger-models-protos/fintekkers/models/position/position.proto
  ledger-models-protos/fintekkers/models/security/corporate_action/dividend.proto
  ledger-models-protos/fintekkers/models/security/index_composition.proto
  ledger-models-protos/fintekkers/models/transaction/transaction.proto
  ledger-models-protos/fintekkers/requests/position/query_position_request.proto
  ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json
  ledger-models-protos/fixtures/lm676_pre_change_payloads.json
  ledger-models-python/fintekkers/catalog/measures.json
  ledger-models-python/fintekkers/wrappers/models/dividend_rules.py
  ledger-models-python/fintekkers/wrappers/models/transaction_rules.py
  ledger-models-python/test/lm621_undo.py
  ledger-models-python/test/lm668_undo.py
  ledger-models-python/test/lm676_undo.py
  ledger-models-python/test/models/position/test_lm587_lookthrough.py
  ledger-models-python/test/requests/test_wire_diff_lm676.py
  ledger-models-python/test/test_lm584_credit_spreads.py
  ledger-models-python/test/test_lm668_maturity_coupon_income.py
  ledger-models-python/test/test_lm676_link_and_excluded.py
  ledger-models-python/test/wrappers/models/security/test_measure_support.py
  ledger-models-python/test/wrappers/models/test_corporate_action.py
  ledger-models-python/test/wrappers/models/test_dividend_rules.py
  ledger-models-python/test/wrappers/models/test_transaction_settlement.py
  ledger-models-python/test/wrappers/test_builders_stamp.py
  ledger-models-rust/catalog/measures.json
  ledger-models-rust/fintekkers/wrappers/models/corporate_action.rs
  ledger-models-rust/fintekkers/wrappers/models/price.rs
  ledger-models-rust/fintekkers/wrappers/models/transaction.rs
  ledger-models-rust/fintekkers/wrappers/models/utils/decimal.rs
  ledger-models-rust/tests/corporate_action_roundtrip_test.rs
  ledger-models-rust/tests/dividend_rules_test.rs
  ledger-models-rust/tests/etf_lookthrough_test.rs
  ledger-models-rust/tests/lm676_dividend_link_test.rs
  ledger-models-rust/tests/measure_support_test.rs
  ledger-models-rust/tests/transaction_settlement_rules_test.rs
  scripts/checks/lm596-proto-comments.sh
  scripts/checks/lm596-proto-comments.test.sh
  scripts/checks/lm676-proto-comments.sh
  scripts/checks/lm676-proto-comments.test.sh
  scripts/checks/test.sh
  scripts/checks/wire-diff.py
  test-fixtures/field-changes/lm-676.json
  test-fixtures/transaction-settlement/cases.json
)

problem() { echo "lm676-proto-comments: $1" >&2; fail=1; }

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

# section <file> <heading line>: the text from that heading to the next
# heading, joined into one line.
section() {
  HEADING="$2" awk '
    $0 == ENVIRON["HEADING"] { inside = 1; next }
    inside && /^#+ / { exit }
    inside { print }
  ' "$1" | tr '\n' ' ' | tr -s ' '
}

if [ ! -f "$proto" ]; then
  problem 'measure.proto is missing'
else
  income="$(above '^[[:space:]]*DIVIDEND_INCOME = 42;')"
  if [ -z "$income" ]; then
    problem 'DIVIDEND_INCOME = 42 has no comment'
  else
    need "$income" 'total return = PROFIT_LOSS + REALIZED_PROFIT_LOSS + MATURITY_PROFIT_LOSS + COUPON_INCOME + DIVIDEND_INCOME' \
      'the DIVIDEND_INCOME comment no longer states total return = PROFIT_LOSS + REALIZED_PROFIT_LOSS + MATURITY_PROFIT_LOSS + COUPON_INCOME + DIVIDEND_INCOME'
    need "$income" 'DIVIDEND_INCOME includes return of capital.' \
      'the DIVIDEND_INCOME comment no longer says it includes return of capital'
  fi

  basis="$(above '^[[:space:]]*ADJUSTED_COST_BASIS = 4;')"
  if [ -z "$basis" ]; then
    problem 'ADJUSTED_COST_BASIS = 4 has no comment'
  else
    need "$basis" 'lowers basis by its amount_per_share for each share held, never below zero' \
      'the ADJUSTED_COST_BASIS comment no longer says return of capital lowers basis, never below zero'
    need "$basis" 'The excess (return of capital above the remaining basis) is a taxable gain' \
      'the ADJUSTED_COST_BASIS comment no longer says the excess is a taxable gain'
    need "$basis" 'is already counted as cash in DIVIDEND_INCOME' \
      'the ADJUSTED_COST_BASIS comment no longer says the excess is already counted as cash in DIVIDEND_INCOME'
    need "$basis" 'is not added to REALIZED_PROFIT_LOSS' \
      'the ADJUSTED_COST_BASIS comment no longer says the excess is not added to REALIZED_PROFIT_LOSS'
    need "$basis" 'UNADJUSTED_COST_BASIS is unchanged.' \
      'the ADJUSTED_COST_BASIS comment no longer says UNADJUSTED_COST_BASIS is unchanged'
  fi
fi

# adr_section <file> <heading> <what> [<fixed string> <what>]...
adr_section() {
  local file="$1" heading="$2" name="$3" text
  shift 3
  text="$(section "$file" "$heading")"
  if [ -z "$text" ]; then
    problem "${file#"$root"/} has no \"$heading\" section"
    return
  fi
  while [ "$#" -gt 0 ]; do
    need "$text" "$1" "the $name section $2"
    shift 2
  done
}

if [ ! -f "$dividend_adr" ]; then
  problem 'docs/adr/dividend.md is missing'
else
  adr_section "$dividend_adr" '### Crediting rule' 'dividend ADR Crediting rule' \
    'one `DEPOSIT` transaction per portfolio holding the security on `record_date`' 'no longer says one DEPOSIT per holding on record_date' \
    'owed versus paid is `settlement_status`, with no new state' 'no longer says owed versus paid uses settlement_status with no new state'
  adr_section "$dividend_adr" '### `DIVIDEND_NS`' 'dividend ADR DIVIDEND_NS' \
    'credit uuid = uuidv5(DIVIDEND_NS, <dividend uuid> + <portfolio uuid>)' 'no longer gives the credit uuid formula'
  grep -qE '^DIVIDEND_NS = [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' "$dividend_adr" ||
    problem 'the dividend ADR no longer records the DIVIDEND_NS namespace value'
  adr_section "$dividend_adr" '### Skip if the id exists' 'dividend ADR Skip if the id exists' \
    'does nothing when a transaction with that `uuid` already exists' 'no longer says the job skips an existing credit uuid'
  adr_section "$dividend_adr" '### Return of capital, as modelled' 'dividend ADR Return of capital' \
    '`DIVIDEND_INCOME` includes return of capital.' 'no longer says DIVIDEND_INCOME includes return of capital' \
    'never below zero' 'no longer says basis never goes below zero' \
    'is not added to `REALIZED_PROFIT_LOSS`' 'no longer says the excess is not added to REALIZED_PROFIT_LOSS' \
    '`UNADJUSTED_COST_BASIS` is unchanged.' 'no longer says UNADJUSTED_COST_BASIS is unchanged'
fi

if [ ! -f "$lookthrough_adr" ]; then
  problem 'docs/adr/etf_lookthrough.md is missing'
else
  adr_section "$lookthrough_adr" '### EXCLUDED lines (LM-676)' 'look-through ADR EXCLUDED lines' \
    'Excluded value is never folded into it.' 'no longer says excluded value is never folded into Cash & other' \
    '**Clients must include `EXCLUDED` lines to reconcile.**' 'no longer says clients must include EXCLUDED lines' \
    'LS-314 must not emit `EXCLUDED` lines until every client has raised' 'no longer gates LS-314 on client minimum versions'
  adr_section "$lookthrough_adr" '#### Stored excluded holdings (LM-676, ruling 23 Dec)' 'look-through ADR Stored excluded holdings' \
    '`IndexCompositionProto.excluded_holdings = 22`' 'no longer names IndexCompositionProto.excluded_holdings = 22' \
    '`market_value` × ETF qty ÷ `SHARES_OUTSTANDING`' 'no longer gives an ETF row'"'"'s share of market_value'
fi

# CUSIP-shaped tokens: [0-9A-Z]{8} plus the CUSIP check digit, standing
# alone. US Treasury CUSIPs (issuer 912...) are allowed.
present=()
for f in "${scanned[@]}"; do
  if [ -f "$root/$f" ]; then present+=("$root/$f"); else problem "$f is missing: cannot scan it for a CUSIP"; fi
done
if [ "${#present[@]}" -gt 0 ]; then
  hits="$(perl -ne '
    sub check_digit {
      my ($t) = @_;
      my $sum = 0;
      for my $i (0 .. 7) {
        my $c = substr($t, $i, 1);
        my $v = $c =~ /\d/ ? $c : ord($c) - 55;
        $v *= 2 if $i % 2;
        $sum += int($v / 10) + $v % 10;
      }
      return (10 - $sum % 10) % 10;
    }
    while (/(?<![0-9A-Za-z])([0-9A-Z]{8}[0-9])(?![0-9A-Za-z])/g) {
      my $t = $1;
      next if $t =~ /^912/;
      print "$ARGV:$.: $t\n" if check_digit($t) == substr($t, 8, 1);
    }
  } continue { close ARGV if eof' "${present[@]}")"
  [ -z "$hits" ] || problem "CUSIP-shaped token in a file LM-676 touches (match by ticker instead):
${hits//"$root"\//}"
fi

exit "$fail"
