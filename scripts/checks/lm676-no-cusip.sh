#!/usr/bin/env bash
# LM-676: no hand-written file the item adds or changes (the list below)
# holds an equity or ELN CUSIP. Fails when a listed file is missing, or holds
# a CUSIP-shaped token: 9 characters, [0-9A-Z]{8} and a valid CUSIP check
# digit, not issued by the US Treasury (912...). Treasury CUSIPs are allowed;
# equity and ELN CUSIPs never are (docs/cusip-source.md). Match by ticker
# instead.
# Usage: lm676-no-cusip.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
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
  scripts/checks/lm676-no-cusip.sh
  scripts/checks/lm676-no-cusip.test.sh
  scripts/checks/test.sh
  scripts/checks/wire-diff.py
  test-fixtures/field-changes/lm-676.json
  test-fixtures/transaction-settlement/cases.json
)

problem() { echo "lm676-no-cusip: $1" >&2; fail=1; }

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
