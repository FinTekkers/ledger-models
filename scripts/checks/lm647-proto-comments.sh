#!/usr/bin/env bash
# LM-647: one unit rule for IndexConstituentProto.shares_held. A constituent
# priced per 100 face (PERCENTAGE, e.g. a TBILL) holds face ÷ 100; derived qty
# uses the same unit, so qty × price is market value. Fails when:
#   - index_composition.proto: the shares_held = 4 comment no longer states
#     the rule, that derived qty uses the same unit with no extra divisor, or
#     that derived qty is not the MARKET_VALUE position-quantity unit;
#   - docs/adr/etf_lookthrough.md: no "Units" section, or it no longer states
#     the rule, that equity shares_held is unchanged, the MARKET_VALUE
#     warning, or names the TBILL golden case;
#   - etf_lookthrough_golden_cases.json: the TBILL case no longer holds face
#     1000000 at 99.5 as shares_held 10000 and fund_mv 995000 (the metric
#     numbers, pinned only here), or the five LM-587 cases changed;
#   - a loader repeats an expected unit value, or another fixture file holds
#     the TBILL case (the cases live once).
# Usage: lm647-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
root="${1:-$repo}"
composition="$root/ledger-models-protos/fintekkers/models/security/index_composition.proto"
adr="$root/docs/adr/etf_lookthrough.md"
fixtures="$root/ledger-models-protos/fixtures"
golden="$fixtures/etf_lookthrough_golden_cases.json"
loaders=(
  ledger-models-java/src/test/java/protos/serializers/EtfLookthroughContractTest.java
  ledger-models-python/test/models/position/test_lm587_lookthrough.py
  ledger-models-rust/tests/etf_lookthrough_test.rs
  ledger-models-javascript/node/fintekkers/models/position/etf_lookthrough.test.ts
  ledger-models-javascript/node/fintekkers/models/position/etf_lookthrough.test.js
)
tbill='BIL TBILL per 100 face'
# sha256 of the five LM-587 cases as canonical JSON (sorted keys, no spaces).
lm587_cases=63be6ab61dee8847c75c5ba16f7e516bc26f1556e5421022350d951d38478295
fail=0

# above <file> <declaration regex> [block]: as in lm587-proto-comments.sh.
above() {
  awk -v decl="$2" -v blk="${3:-}" '
    blk != "" && $0 ~ "^(message|enum) " blk " \\{" { inside = 1; next }
    blk != "" && inside && /^\}/ { inside = 0 }
    blk != "" && !inside { next }
    /^[[:space:]]*\/\// { buf = buf " " $0; next }
    $0 ~ "^[[:space:]]*" decl { print buf; found = 1; exit }
    { buf = "" }
    END { if (!found) exit 1 }
  ' "$1" | sed -E 's#[[:space:]]*//[[:space:]]*# #g' | tr -s ' '
}

problem() { echo "lm647-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

rule='shares_held = face held ÷ 100'
not_mv_unit='not the bond position-quantity unit (face) that MARKET_VALUE in measure.proto uses'

# index_composition.proto
held="$(above "$composition" 'fintekkers.models.util.DecimalValueProto shares_held = 4;' IndexConstituentProto)" \
  || problem 'IndexConstituentProto.shares_held = 4 is gone'
need "$held" 'priced per 100 face (PriceTypeProto PERCENTAGE' 'the shares_held comment no longer scopes the rule to PERCENTAGE constituents'
need "$held" "$rule" 'the shares_held comment no longer says shares_held = face held ÷ 100'
need "$held" 'Derived qty uses the same unit' 'the shares_held comment no longer says derived qty uses the same unit'
need "$held" 'no extra divisor' 'the shares_held comment no longer says there is no extra divisor'
need "$held" "$not_mv_unit" 'the shares_held comment no longer warns derived qty is not the MARKET_VALUE unit'

# The ADR: the "### Units" section, up to the next heading.
if grep -qx '### Units' "$adr" 2>/dev/null; then
  units="$(awk '/^#/ { inside = ($0 == "### Units"); next } inside' "$adr" | tr '\n' ' ' | tr -d '`')"
  need "$units" "$rule" 'the ADR Units section no longer says shares_held = face held ÷ 100'
  need "$units" 'Equity shares_held is unchanged' 'the ADR Units section no longer says equity shares_held is unchanged'
  need "$units" "$not_mv_unit" 'the ADR Units section no longer warns derived qty is not the MARKET_VALUE unit'
  need "$units" "$tbill" 'the ADR Units section no longer names the TBILL golden case'
else
  problem 'docs/adr/etf_lookthrough.md has no "Units" section'
fi

# The golden cases: the metric numbers and the five LM-587 cases.
if ! out="$(python3 - "$golden" "$tbill" "$lm587_cases" <<'PY' 2>&1
import hashlib, json, sys
from decimal import Decimal

path, name, digest = sys.argv[1:]
cases = json.load(open(path, encoding="utf-8"))["cases"]
canonical = json.dumps(cases[:5], sort_keys=True, separators=(",", ":"), ensure_ascii=False)
if hashlib.sha256(canonical.encode("utf-8")).hexdigest() != digest:
    print("the five LM-587 golden cases changed")
found = [c for c in cases if c.get("name") == name]
if len(found) != 1:
    print(f"expected one golden case named {name!r}, got {len(found)}")
    sys.exit(1)
[k] = found[0]["constituents"]
want = {"price_type": "PERCENTAGE", "face_held": "1000000", "price": "99.5",
        "shares_held": "10000", "fund_mv": "995000"}
for key, value in want.items():
    got = k.get(key)
    same = got == value if key == "price_type" else got is not None and Decimal(got) == Decimal(value)
    if not same:
        print(f"the TBILL case {key} is {got!r}, not {value}")
PY
)"; then
  problem "cannot check $golden: $out"
elif [ -n "$out" ]; then
  while IFS= read -r line; do problem "$line"; done <<<"$out"
fi

# The cases live once: no loader repeats an expected unit value, and no other
# fixture holds the TBILL case.
for f in "${loaders[@]}"; do
  [ -f "$root/$f" ] || continue
  if grep -qE '995000|4000000' "$root/$f"; then
    problem "$f repeats an expected unit value: read it from the golden cases"
  fi
done
while IFS= read -r f; do
  [ "$f" = "$golden" ] || problem "${f#"$root"/} holds the TBILL case: it lives only in etf_lookthrough_golden_cases.json"
done < <(grep -rlF -- "$tbill" "$fixtures" 2>/dev/null || true)

exit "$fail"
