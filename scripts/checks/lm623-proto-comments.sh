#!/usr/bin/env bash
# LM-623: a fully closed position (quantity 0) reports REALIZED_PROFIT_LOSS in
# the TRANSACTION view and the measure is never absent there. The proto
# comment is the spec; the ADR and the catalogs say the same.
# Fails when:
#   - measure.proto: the REALIZED_PROFIT_LOSS comment no longer says
#     "TRANSACTION view" and "never absent" for a fully closed position, or
#     still says "Zero position quantity: absent";
#   - docs/adr/pnl_contract.md: the REALIZED_PROFIT_LOSS section no longer
#     says the same, or anything in the ADR still says "Zero position
#     quantity: absent";
#   - any of the 5 catalog/measures.json copies still says "Zero position
#     quantity: absent" (docs/release-notes/lm-585.md is history and is not
#     read);
#   - guardrail 1: the PROFIT_LOSS or PROFIT_LOSS_PERCENT comment, the
#     REALIZED_PROFIT_LOSS "TAX_LOT view" lines or the ADR's TAX_LOT bullet
#     differ, byte for byte, from the base's;
#   - guardrail 4: Python, Rust or JS code defines a realised P&L, reference
#     CPI or index ratio helper (the helper is Java only, RealizedProfitLoss).
# Usage: lm623-proto-comments.sh [root [base]]. root defaults to the repo
# root; base defaults to the merge base of HEAD and origin/main (or main),
# read from this script's own repository. LM623_BASE_DIR, when set, is a
# directory holding the base's measure.proto and pnl_contract.md instead
# (for the tests).
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
root="${1:-$(git -C "$repo" rev-parse --show-toplevel)}"
base="${2:-$(git -C "$repo" merge-base HEAD origin/main 2>/dev/null || git -C "$repo" merge-base HEAD main)}"
measure_path="ledger-models-protos/fintekkers/models/position/measure.proto"
adr_path="docs/adr/pnl_contract.md"
measure="$root/$measure_path"
adr="$root/$adr_path"
catalogs=(
  ledger-models-protos/catalog/measures.json
  ledger-models-java/src/main/resources/catalog/measures.json
  ledger-models-python/fintekkers/catalog/measures.json
  ledger-models-javascript/catalog/measures.json
  ledger-models-rust/catalog/measures.json
)
old_rule='Zero position quantity: absent'
fail=0

problem() { echo "lm623-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# block <declaration regex>: the `//` lines directly above the enum value,
# as they are (stdin is measure.proto).
block() {
  awk -v decl="$1" '
    /^[[:space:]]*\/\// { buf = buf $0 "\n"; next }
    $0 ~ "^[[:space:]]*" decl { printf "%s", buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  '
}

# joined <block>: the comment joined into one line with the markers dropped,
# so a sentence may wrap.
joined() { sed -E 's#[[:space:]]*//[[:space:]]*# #g' <<<"$1" | tr '\n' ' ' | tr -s ' '; }

# tax_lot_lines: the REALIZED_PROFIT_LOSS lines from "TAX_LOT view" up to
# the end of that rule (stdin is the block).
tax_lot_lines() { awk '/\/\/ TAX_LOT view:/ { on = 1 } on && /^[[:space:]]*\/\/[[:space:]]*$/ { exit } on { print }'; }

# section <heading>: the ADR section under that ### heading (stdin is the ADR).
section() { awk -v h="$1" '$0 == h { on = 1; next } on && /^#/ { exit } on { print }'; }

realized="$(block 'REALIZED_PROFIT_LOSS = ' <"$measure")" || problem 'REALIZED_PROFIT_LOSS is gone from measure.proto'
text="$(joined "$realized")"
# The closed-position rule only, up to the TAX_LOT rule, which also names the
# TRANSACTION view.
closed="$(grep -oE 'Fully closed position \(quantity 0.*' <<<"$text" | sed 's/ TAX_LOT view:.*//' || true)"
need "$closed" 'Fully closed position (quantity 0' 'the REALIZED_PROFIT_LOSS comment no longer states the fully closed position rule'
need "$closed" 'TRANSACTION view' 'the REALIZED_PROFIT_LOSS comment no longer says a closed position reports in the TRANSACTION view'
need "$closed" 'never absent' 'the REALIZED_PROFIT_LOSS comment no longer says the measure is never absent there'
if grep -qF -- "$old_rule" <<<"$text"; then
  problem "the REALIZED_PROFIT_LOSS comment still says \"$old_rule\""
fi

if [ ! -f "$adr" ]; then
  problem "$adr_path is missing"
else
  # The closed-position bullet only: the TAX_LOT bullet also names the
  # TRANSACTION view.
  adr_rule="$(section '### `REALIZED_PROFIT_LOSS`' <"$adr" | tr -d '`' | grep -F -- '- **Fully closed position' || true)"
  need "$adr_rule" 'Fully closed position (quantity 0' "$adr_path no longer states the fully closed position rule"
  need "$adr_rule" 'TRANSACTION view' "$adr_path no longer says a closed position reports in the TRANSACTION view"
  need "$adr_rule" 'never absent' "$adr_path no longer says the measure is never absent there"
  if grep -qF -- "$old_rule" "$adr"; then
    problem "$adr_path still says \"$old_rule\""
  fi
fi

for c in "${catalogs[@]}"; do
  if [ ! -f "$root/$c" ]; then
    problem "$c is missing"
  elif grep -qF -- "$old_rule" "$root/$c"; then
    problem "$c still says \"$old_rule\""
  fi
done

# base_show <path>: the file at the base, from LM623_BASE_DIR or git.
base_show() {
  if [ -n "${LM623_BASE_DIR:-}" ]; then cat "$LM623_BASE_DIR/$1"; else git -C "$repo" show "$base:$1"; fi
}

# same <what> <before> <after>
same() {
  if [ -z "$2" ]; then
    problem "$1 is missing at the base ${base:0:12}"
  elif [ "$2" != "$3" ]; then
    problem "$1 differs from the base ${base:0:12}"
    diff <(echo "$2") <(echo "$3") >&2 || true
  fi
}

# Guardrail 1: PROFIT_LOSS, PROFIT_LOSS_PERCENT and the TAX_LOT rule keep
# their text.
if ! base_measure="$(base_show "$measure_path")"; then
  problem "measure.proto is missing at ${base:0:12}"
else
  for name in PROFIT_LOSS PROFIT_LOSS_PERCENT; do
    same "the $name comment" "$(block "$name = " <<<"$base_measure" || true)" "$(block "$name = " <"$measure" || true)"
  done
  same 'the REALIZED_PROFIT_LOSS TAX_LOT view lines' \
    "$(block 'REALIZED_PROFIT_LOSS = ' <<<"$base_measure" | tax_lot_lines || true)" \
    "$(tax_lot_lines <<<"$realized")"
fi
if [ -f "$adr" ]; then
  if ! base_adr="$(base_show "$adr_path")"; then
    problem "$adr_path is missing at ${base:0:12}"
  else
    tax_lot_bullet() { grep -E '^- \*\*`TAX_LOT` view: absent\*\*' || true; }
    same "the $adr_path TAX_LOT bullet" "$(tax_lot_bullet <<<"$base_adr")" "$(tax_lot_bullet <"$adr")"
  fi
fi

# Guardrail 4: Java only. No Python, Rust or JS realised P&L, reference CPI
# or index ratio helper.
defines='(class|def|fn|function|struct|enum|const|let|var|interface|type)[[:space:]]+_*(realized_?profit_?loss|reference_?cpi|index_?ratio)[[:alnum:]_]*'
calls='(^|[^[:alnum:]_.])(realizedProfitLoss|referenceCpi|indexRatio|RealizedProfitLoss|ReferenceCpi|IndexRatio)[[:space:]]*\('
code=(
  "$root/ledger-models-python/fintekkers"
  "$root/ledger-models-rust/fintekkers"
  "$root/ledger-models-rust/lib.rs"
  "$root/ledger-models-javascript/node"
  "$root/ledger-models-javascript/index.ts"
)
existing=()
for p in "${code[@]}"; do [ -e "$p" ] && existing+=("$p"); done
if [ "${#existing[@]}" -gt 0 ]; then
  ports="$( {
    grep -rniE --include='*.py' --include='*.rs' --include='*.ts' --include='*.js' -- "$defines" "${existing[@]}" || true
    grep -rnE --include='*.py' --include='*.rs' --include='*.ts' --include='*.js' -- "$calls" "${existing[@]}" || true
  } )"
  if [ -n "$ports" ]; then
    problem 'a Python, Rust or JS realised P&L, reference CPI or index ratio helper exists; the helper is Java only (LS-282 is its only caller)'
    echo "$ports" >&2
  fi
fi

exit "$fail"
