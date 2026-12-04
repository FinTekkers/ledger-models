#!/usr/bin/env bash
# Checks each change runs only the workflows something uses (LM-542):
# - test.yml and compile-sh-gate.yml trigger on push to main, never on
#   pull_request or pull_request_target (Horizon's pre-merge check already
#   tests every PR). Their top-level on: must be block style; a flow or scalar
#   form (on: [push, pull_request]) fails closed, and so does any line in the
#   block naming pull_request, comments included;
# - npm-publish.yml (the JS package to GitHub Packages) is gone, and no
#   tracked file but this one names it;
# - no tracked file points at the GitHub npm registry. The Java one
#   (maven.pkg.github.com) is allowed.
# Usage: ci-workflows.sh [ROOT]   (ROOT defaults to this git repo)
set -euo pipefail
root="${1:-$(git rev-parse --show-toplevel)}"
self=scripts/checks/ci-workflows.sh

errors=0
err() { echo "ci-workflows: $1" >&2; errors=$((errors + 1)); }

# Prints the lines of the top-level on: block, the on: line excluded.
on_block() {
  awk '
    /^(on|"on"|\047on\047):/ { on = 1; next }
    on && /^[^[:space:]#]/ { exit }
    on { print }
  ' "$1"
}

# Prints the branches of the push: trigger in an on: block, one per line,
# from either branches: [a, b] or a "- a" list.
push_branches() {
  awk -v q="'" '
    function indent(s) { match(s, /^ */); return RLENGTH }
    /^[[:space:]]*(#.*)?$/ { next }
    {
      i = indent($0); line = substr($0, i + 1)
      if (in_push && i <= push_i) in_push = 0
      if (in_br && i <= br_i) in_br = 0
      if (!in_push && line ~ /^push:[[:space:]]*(#.*)?$/) { in_push = 1; push_i = i; next }
      if (in_push && line ~ /^branches:/) {
        br_i = i; v = line
        sub(/^branches:[[:space:]]*/, "", v); sub(/[[:space:]]*#.*$/, "", v)
        if (v == "") { in_br = 1; next }
        if (v ~ /^\[.*\]$/) {
          gsub(/[][ "]/, "", v); gsub(q, "", v)
          n = split(v, b, ","); for (k = 1; k <= n; k++) print b[k]
        }
        next
      }
      if (in_br && line ~ /^- /) {
        v = substr(line, 3); sub(/[[:space:]]*#.*$/, "", v)
        gsub(/[ "]/, "", v); gsub(q, "", v); print v
      }
    }
  '
}

for name in test.yml compile-sh-gate.yml; do
  f="$root/.github/workflows/$name"
  if [ ! -f "$f" ]; then
    err "$name is missing"
    continue
  fi
  on_line="$(grep -E "^(on|\"on\"|'on'):" "$f" || true)"
  if [ "$(grep -c . <<<"$on_line")" -ne 1 ]; then
    err "$name has no single top-level on: block"
    continue
  fi
  rest="$(sed -E "s/^[^:]*:[[:space:]]*//; s/[[:space:]]*#.*$//" <<<"$on_line")"
  if [ -n "$rest" ]; then
    err "$name: on: is not block style ($on_line); write each trigger as a key under on:"
    continue
  fi
  block="$(on_block "$f")"
  if grep -n 'pull_request' <<<"$block" >&2; then
    err "$name triggers on pull_request or pull_request_target: Horizon's pre-merge check already tests every PR"
  fi
  if ! grep -qx main <<<"$(push_branches <<<"$block")"; then
    err "$name does not run on push to main"
  fi
done

if [ -e "$root/.github/workflows/npm-publish.yml" ]; then
  err ".github/workflows/npm-publish.yml exists: the JS package is published to npmjs.org only (npmjs-publish.yml)"
fi

# git grep exits 1 for no hits; any other failure must not read as "no hits".
status=0
named="$(git -C "$root" grep -l 'npm-publish\.yml')" || status=$?
if [ "$status" -gt 1 ]; then
  err "git grep failed in $root (exit $status)"
fi
while IFS= read -r file; do
  [ -z "$file" ] || [ "$file" = "$self" ] || err "$file names the deleted npm-publish.yml"
done <<<"$named"

# Keep this pattern escaped: written out plainly, it would match this file.
status=0
hits="$(git -C "$root" grep -n 'npm\.pkg\.github\.com')" || status=$?
if [ "$status" -gt 1 ]; then
  err "git grep failed in $root (exit $status)"
fi
while IFS= read -r hit; do
  [ -z "$hit" ] || err "$hit: points at the GitHub npm registry; @fintekkers installs from npmjs.org"
done <<<"$hits"

[ "$errors" -eq 0 ] || exit 1
echo "ci-workflows: ok"
