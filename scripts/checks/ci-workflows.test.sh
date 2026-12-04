#!/usr/bin/env bash
# Tests ci-workflows.sh (LM-542) on throwaway git repos holding staged copies
# of this repo's test.yml and compile-sh-gate.yml: the copies pass, and each
# mutation fails with its own message. The deleted workflow's name and the
# GitHub npm registry host are built from parts, so the real-tree run never
# flags this file.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(git -C "$here" rev-parse --show-toplevel)"
check="$here/ci-workflows.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

old="npm-""publish.yml"
host="npm.pkg.""github.com"

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

repo="$tmp/repo"
wf="$repo/.github/workflows"

# fresh: a new repo with the real workflows copied in and staged.
fresh() {
  rm -rf "$repo"
  mkdir -p "$wf"
  git -C "$repo" init -q
  cp "$root/.github/workflows/test.yml" "$root/.github/workflows/compile-sh-gate.yml" "$wf/"
  git -C "$repo" add -A
}

# put <file> <content>: writes a file in the repo and stages it.
put() {
  mkdir -p "$(dirname "$repo/$1")"
  printf '%s\n' "$2" >"$repo/$1"
  git -C "$repo" add "$1"
}

# after_on <file> <line>...: inserts lines right after the file's on: line, staged.
after_on() {
  local file="$1"; shift
  awk -v add="$(printf '%s\n' "$@")" '{ print } /^on:/ { print add }' "$wf/$file" >"$tmp/edit"
  mv "$tmp/edit" "$wf/$file"
  git -C "$repo" add -A
}

expect_pass() {
  local out
  if out="$("$check" "$repo" 2>&1)"; then ok "$1"; else bad "$1" "$out"; fi
}

# expect_fail <name> <message>: the check exits 1 and prints the message.
expect_fail() {
  local out status=0
  out="$("$check" "$repo" 2>&1)" || status=$?
  if [ "$status" -eq 1 ] && grep -qF "ci-workflows: $2" <<<"$out"; then ok "$1"; else bad "$1 (exit $status)" "$out"; fi
}

fresh
expect_pass "baseline: staged copies of the real workflows"

fresh
after_on test.yml '  pull_request:' '    branches: [main]'
expect_fail "pull_request on test.yml" "test.yml triggers on pull_request"

fresh
after_on compile-sh-gate.yml '  pull_request_target:'
expect_fail "pull_request_target on compile-sh-gate.yml" "compile-sh-gate.yml triggers on pull_request"

fresh
sed 's/^on:.*$/on: [push, pull_request]/' "$root/.github/workflows/test.yml" >"$wf/test.yml"
git -C "$repo" add -A
expect_fail "flow-style on: fails closed" "test.yml: on: is not block style"

fresh
awk '/^  push:/ { skip = 1; next } skip && /^    / { next } { skip = 0; print }' \
  "$root/.github/workflows/compile-sh-gate.yml" >"$wf/compile-sh-gate.yml"
after_on compile-sh-gate.yml '  workflow_dispatch:'
expect_fail "push: block removed" "compile-sh-gate.yml does not run on push to main"

fresh
put ".github/workflows/$old" ''
expect_fail "deleted workflow re-created" ".github/workflows/$old exists"

fresh
put docs/release.md "The JS package also ships via $old."
expect_fail "a doc naming the deleted workflow" "docs/release.md names the deleted $old"

fresh
put ledger-models-javascript/.npmrc.example "@fintekkers:registry=https://$host"
expect_fail "@fintekkers pointed at the GitHub npm registry" \
  "ledger-models-javascript/.npmrc.example:1:@fintekkers:registry=https://$host: points at the GitHub npm registry"

fresh
put ledger-models-java/build.gradle 'url = "https://maven.pkg.github.com/FinTekkers/ledger-models"'
expect_pass "the Java GitHub Packages registry is allowed"

# The real tree passes, this test file included.
out=""
if out="$("$check" "$root" 2>&1)"; then ok "real tree"; else bad "real tree" "$out"; fi

if [ "$failures" -gt 0 ]; then
  echo "ci-workflows.test.sh: $failures failed" >&2
  exit 1
fi
echo "ci-workflows.test.sh: all passed"
