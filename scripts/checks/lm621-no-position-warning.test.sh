#!/usr/bin/env bash
# Tests lm621-no-position-warning.sh (LM-621) on throwaway git repos: the
# removed field's name on an added line fails, naming the file; on a removed
# or context line it passes; a clean diff passes; a new untracked file is
# scanned; a longer identifier passes; and the script's own files are not
# scanned.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
check="$here/lm621-no-position-warning.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

field="position""_warning"

# fresh <content>: a new repo whose base commit holds src.txt with <content>.
fresh() {
  rm -rf "$tmp/repo"
  mkdir -p "$tmp/repo"
  git -C "$tmp/repo" init -q
  git -C "$tmp/repo" config user.email t@example.com
  git -C "$tmp/repo" config user.name t
  printf '%s\n' "$1" >"$tmp/repo/src.txt"
  git -C "$tmp/repo" add src.txt
  git -C "$tmp/repo" commit -q -m base
  base="$(git -C "$tmp/repo" rev-parse HEAD)"
}

run() { "$check" "$tmp/repo" "$base" 2>&1; }

# expect <fail|pass> <name>: run the check and compare.
expect() {
  local out status=0
  out="$(run)" || status=$?
  if [ "$1" = fail ]; then
    if [ "$status" -eq 1 ] && grep -qF "${3:-src.txt}:" <<<"$out"; then ok "$2"; else bad "$2 (exit $status)" "$out"; fi
  else
    if [ "$status" -eq 0 ]; then ok "$2"; else bad "$2 (exit $status)" "$out"; fi
  fi
}

fresh 'line one'
printf 'WarningProto.%s = 3\n' "$field" >>"$tmp/repo/src.txt"
expect fail 'added line in the working tree'

fresh 'line one'
printf '// %s comes back\n' "$field" >>"$tmp/repo/src.txt"
git -C "$tmp/repo" commit -q -am added
expect fail 'added line in a commit since the base'

fresh "reserved \"$field\";"
printf 'other\n' >"$tmp/repo/src.txt"
expect pass 'removed line'

fresh "$(printf 'reserved "%s";\nkeep' "$field")"
printf 'reserved "%s";\nkeep\nnew line\n' "$field" >"$tmp/repo/src.txt"
expect pass 'context line'

fresh 'line one'
expect pass 'clean diff'

fresh 'line one'
printf 'import %ss_undo\n' "$field" >>"$tmp/repo/src.txt"
expect pass 'longer identifier'

# A diff larger than the argument and environment limit (regenerated
# bindings): still scanned, never "Argument list too long".
fresh 'line one'
python3 -c 'for i in range(60000): print("generated line %d %s" % (i, "y" * 60))' >>"$tmp/repo/src.txt"
expect pass 'diff larger than the argument limit'
printf 'WarningProto.%s = 3\n' "$field" >>"$tmp/repo/src.txt"
expect fail 'hit in a diff larger than the argument limit'

fresh 'line one'
printf '%s\n' "$field" >"$tmp/repo/new.txt"
expect fail 'new untracked file' new.txt

fresh 'line one'
mkdir -p "$tmp/repo/scripts/checks"
printf 'name="%s"\n' "$field" >"$tmp/repo/scripts/checks/lm621-no-position-warning.sh"
printf 'name="%s"\n' "$field" >"$tmp/repo/scripts/checks/lm621-no-position-warning.test.sh"
git -C "$tmp/repo" add scripts
expect pass 'its own files'

if [ "$failures" -gt 0 ]; then
  echo "lm621-no-position-warning.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm621-no-position-warning.test.sh: all passed"
