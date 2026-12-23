#!/usr/bin/env bash
# Tests lm676-no-cusip.sh (LM-676) on throwaway copies of the files it scans:
# the real files pass; a planted CUSIP-shaped token in the fixture JSON or a
# doc fails; a Treasury CUSIP and a token with a wrong check digit pass; a
# missing scanned file fails; and the scan list names no deleted script.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
check="$here/lm676-no-cusip.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fixture=ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json
doc=docs/release-notes/lm-676.md
# The scanned file list, read from the check itself so the two stay in step.
mapfile -t files < <(awk '/^scanned=\(/ { inside = 1; next } inside && /^\)/ { exit } inside { gsub(/[[:space:]]/, ""); print }' "$check")
[ "${#files[@]}" -gt 0 ] || { echo "FAIL could not read the scanned list from $check" >&2; exit 1; }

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

# expect_status <name> <message grep>: the check fails on the current copy, naming it.
expect_status() {
  local out status=0
  out="$("$check" "$tmp/root" 2>&1)" || status=$?
  if [ "$status" -ne 0 ] && grep -qF -- "$2" <<<"$out"; then ok "fails: $1"; else bad "fails: $1 (exit $status)" "$out"; fi
}

# expect_pass <name>: the check passes on the current copy.
expect_pass() {
  local out
  if out="$("$check" "$tmp/root" 2>&1)"; then ok "passes: $1"; else bad "passes: $1" "$out"; fi
}

# The scan list names no script LM-678 deleted.
stale="$(printf '%s\n' "${files[@]}" | grep -F 'lm676-proto-comments' || true)"
if [ -z "$stale" ]; then ok "the scan list names no deleted script"; else bad "the scan list names a deleted script" "$stale"; fi

fresh
expect_pass "the real files"
if out="$("$check" "$repo" 2>&1)"; then ok "the real repo passes"; else bad "the real repo passes" "$out"; fi

# The token is built here so this file never holds one.
planted="ZZTEST01""9"
fresh
swap "$fixture" '"cases"' "\"note\": \"$planted\", \"cases\""
expect_status "a planted CUSIP-shaped token" "$fixture:"
fresh
echo "See $planted." >>"$tmp/root/$doc"
expect_status "a CUSIP-shaped token in a doc" "$planted"
fresh
echo "Treasury 91282CNV9 and wrong check digit ZZTEST010." >>"$tmp/root/$doc"
expect_pass "a Treasury CUSIP and a wrong check digit"
fresh
rm "$tmp/root/$fixture"
expect_status "a scanned file missing" 'cannot scan it for a CUSIP'

if [ "$failures" -gt 0 ]; then
  echo "lm676-no-cusip.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm676-no-cusip.test.sh: all passed"
