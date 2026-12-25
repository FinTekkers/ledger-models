#!/usr/bin/env bash
# Tests lm687-proto-comments.sh (LM-687) on throwaway copies of the files it
# reads: the real files pass, and one broken copy of each checked text fails,
# naming what broke: the OptionDetailsProto comment (no OptionExpiry.classify,
# no LM-684 short-lot reuse, comment not above the message), the ADR (missing,
# no Expiry states section, each of the four states dropped from its table)
# and each binding's classify doc comment (no raw traded close, no "never an
# adjusted close").
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm687-proto-comments.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

security=ledger-models-protos/fintekkers/models/security/security.proto
adr=docs/adr/option_contract.md
java=ledger-models-java/src/main/java/common/models/security/OptionExpiry.java
python=ledger-models-python/fintekkers/wrappers/models/security/option_expiry.py
js=ledger-models-javascript/node/wrappers/models/security/option_expiry.ts
rust=ledger-models-rust/fintekkers/wrappers/models/option_expiry.rs
files=("$security" "$adr" "$java" "$python" "$js" "$rust")

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

fresh() {
  rm -rf "$tmp/root"
  for f in "${files[@]}"; do
    mkdir -p "$(dirname "$tmp/root/$f")"
    cp "$repo/$f" "$tmp/root/$f"
  done
}

# swap <file> <old> <new>: replace the one occurrence of a literal string.
swap() {
  OLD="$2" NEW="$3" perl -0pi -e '
    my $n = () = /\Q$ENV{OLD}\E/g;
    die "expected one match of: $ENV{OLD} (got $n)\n" unless $n == 1;
    s/\Q$ENV{OLD}\E/$ENV{NEW}/;
  ' "$tmp/root/$1"
}

# swap_all <file> <old> <new>: replace every occurrence (at least one).
swap_all() {
  OLD="$2" NEW="$3" perl -0pi -e '
    my $n = s/\Q$ENV{OLD}\E/$ENV{NEW}/g;
    die "expected a match of: $ENV{OLD}\n" unless $n;
  ' "$tmp/root/$1"
}

# expect_status <name> <message grep>: the check fails on the current copy, naming it.
expect_status() {
  local out status=0
  out="$("$check" "$tmp/root" 2>&1)" || status=$?
  if [ "$status" -ne 0 ] && grep -qF -- "$2" <<<"$out"; then ok "fails: $1"; else bad "fails: $1 (exit $status)" "$out"; fi
}

# expect_fail <name> <message grep> <file> <old> <new>
expect_fail() {
  fresh
  swap "$3" "$4" "$5"
  expect_status "$1" "$2"
}

fresh
if out="$("$check" "$tmp/root" 2>&1)"; then ok "the real files pass"; else bad "the real files pass" "$out"; fi
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

fresh
swap_all "$security" 'OptionExpiry.classify' 'the expiry rule'
expect_status "OptionDetailsProto comment drops OptionExpiry.classify" 'no longer names OptionExpiry.classify'
expect_fail "OptionDetailsProto comment drops LM-684 short-lot reuse" 'LM-684 reuses OptionExpiry.classify for short lots' \
  "$security" 'LM-684 reuses OptionExpiry.classify
// for short lots.' 'LM-684 has its own rule.'
# The wording moved away from the message: the line right above it is code.
expect_fail "OptionDetailsProto comment not above the message" 'no longer names OptionExpiry.classify' "$security" \
  '// CASH is already an InstrumentTypeProto value.
message OptionDetailsProto {' '// CASH is already an InstrumentTypeProto value.
message SpacerProto {}
message OptionDetailsProto {'

fresh
rm "$tmp/root/$adr"
expect_status "the ADR missing" 'option_contract.md is missing'
expect_fail "ADR loses the Expiry states section" 'no "Expiry states" section' "$adr" \
  '### Expiry states' '### Expiry'
expect_fail "ADR drops EVENT_RECORDED" 'does not list EVENT_RECORDED' "$adr" \
  '| 1 | `EVENT_RECORDED` |' '| 1 | `RECORDED` |'
expect_fail "ADR drops CLOSE_MISSING" 'does not list CLOSE_MISSING' "$adr" \
  '| 2 | `CLOSE_MISSING` |' '| 2 | `NO_CLOSE` |'
expect_fail "ADR drops IN_THE_MONEY" 'does not list IN_THE_MONEY' "$adr" \
  '| 3 | `IN_THE_MONEY` |' '| 3 | `ITM` |'
expect_fail "ADR drops OUT_OF_THE_MONEY" 'does not list OUT_OF_THE_MONEY' "$adr" \
  '| 4 | `OUT_OF_THE_MONEY` |' '| 4 | `OTM` |'

for binding in Java Python JS Rust; do
  case "$binding" in
    Java) file="$java" ;; Python) file="$python" ;; JS) file="$js" ;; Rust) file="$rust" ;;
  esac
  expect_fail "$binding classify doc drops raw traded close" "the $binding classify doc comment no longer says the close is the raw traded close" \
    "$file" "underlier's raw" "underlier's"
  expect_fail "$binding classify doc drops never an adjusted close" "the $binding classify doc comment no longer says never an adjusted close" \
    "$file" 'never an adjusted close' 'any close'
done

if [ "$failures" -gt 0 ]; then
  echo "lm687-proto-comments.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm687-proto-comments.test.sh: all passed"
