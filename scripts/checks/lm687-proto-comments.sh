#!/usr/bin/env bash
# LM-687: the option expiry rule is stated where the spec lives. Fails when:
#   - security.proto: the comment right above OptionDetailsProto no longer
#     names OptionExpiry.classify, or no longer says LM-684 reuses it for
#     short lots;
#   - docs/adr/option_contract.md is missing, has no "Expiry states" section,
#     or that section's table no longer lists each of EVENT_RECORDED,
#     OUT_OF_THE_MONEY, IN_THE_MONEY and CLOSE_MISSING;
#   - the classify doc comment in any binding (Java, Python, JS, Rust) no
#     longer says the close is the raw traded close, never an adjusted close.
# Usage: lm687-proto-comments.sh [root]. root defaults to the repo root.
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
security="$root/ledger-models-protos/fintekkers/models/security/security.proto"
adr="$root/docs/adr/option_contract.md"
java="$root/ledger-models-java/src/main/java/common/models/security/OptionExpiry.java"
python="$root/ledger-models-python/fintekkers/wrappers/models/security/option_expiry.py"
js="$root/ledger-models-javascript/node/wrappers/models/security/option_expiry.ts"
rust="$root/ledger-models-rust/fintekkers/wrappers/models/option_expiry.rs"
fail=0

problem() { echo "lm687-proto-comments: $1" >&2; fail=1; }

# need <text> <fixed string> <what>
need() { grep -qF -- "$2" <<<"$1" || problem "$3"; }

# flat: comment text joined into one line with the comment markers
# (//, ///, /**, *, */, """) dropped, so a sentence may wrap.
flat() {
  sed -E 's#^[[:space:]]*(///?|/\*\*|\*/|\*|""")?##; s#(\*/|""")[[:space:]]*$##' |
    tr '\n' ' ' | tr -s ' '
}

# above <file> <regex>: the // comment block right above the first line matching regex.
above() {
  awk -v re="$2" '
    /^[[:space:]]*\/\// { buf = buf $0 "\n"; next }
    $0 ~ re { printf "%s", buf; exit }
    { buf = "" }
  ' "$1" | flat
}

# doc_above <file> <regex>: the /** ... */ block right above the first line matching regex.
doc_above() {
  awk -v re="$2" '
    /^[[:space:]]*\/\*\*/ { buf = ""; indoc = 1 }
    indoc { buf = buf $0 "\n"; if ($0 ~ /\*\//) { indoc = 0; done = 1 }; next }
    $0 ~ re { if (done) printf "%s", buf; exit }
    /^[[:space:]]*$/ { next }
    { buf = ""; done = 0 }
  ' "$1" | flat
}

# docstring <file> <regex>: the """ docstring right after the line matching regex.
docstring() {
  awk -v re="$2" '
    !found && $0 ~ re { found = 1; next }
    found && !indoc && /"""/ {
      indoc = 1; print
      if (gsub(/"""/, "&") >= 2) exit
      next
    }
    indoc { print; if ($0 ~ /"""/) exit }
  ' "$1" | flat
}

for f in "$security" "$java" "$python" "$js" "$rust"; do
  [ -f "$f" ] || problem "${f#"$root"/} is missing"
done
[ "$fail" -eq 0 ] || exit 1

details="$(above "$security" '^message OptionDetailsProto [{]')"
need "$details" 'OptionExpiry.classify' 'the OptionDetailsProto comment no longer names OptionExpiry.classify'
need "$details" 'LM-684 reuses OptionExpiry.classify for short lots' \
  'the OptionDetailsProto comment no longer says LM-684 reuses OptionExpiry.classify for short lots'

if [ ! -f "$adr" ]; then
  problem 'docs/adr/option_contract.md is missing'
else
  section="$(awk '/^### Expiry states/ { on = 1; print; next } on && /^##/ { exit } on' "$adr")"
  if [ -z "$section" ]; then
    problem 'the ADR has no "Expiry states" section'
  else
    for state in EVENT_RECORDED OUT_OF_THE_MONEY IN_THE_MONEY CLOSE_MISSING; do
      grep -qE "^\| [0-9]+ \| \`$state\` \|" <<<"$section" ||
        problem "the ADR's Expiry states table does not list $state"
    done
  fi
fi

# raw_close_doc <binding> <doc text>
raw_close_doc() {
  need "$2" 'raw traded close' "the $1 classify doc comment no longer says the close is the raw traded close"
  need "$2" 'never an adjusted close' "the $1 classify doc comment no longer says never an adjusted close"
}
raw_close_doc Java "$(doc_above "$java" 'public static Result classify[(]')"
raw_close_doc Python "$(docstring "$python" '^def classify[(]')"
raw_close_doc JS "$(doc_above "$js" '^export function classify[(]')"
raw_close_doc Rust "$(above "$rust" '^pub fn classify[(]')"

exit "$fail"
