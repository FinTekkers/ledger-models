#!/usr/bin/env bash
# LM-621 guardrail: LM-621 must not bring back WarningProto's removed field
# (reserved on 21 Dec 2026, LS-131). Fails when a line this branch adds, in
# any file changed since the merge base or any new untracked file, holds the
# removed field's name as a whole identifier. Lines the branch removes or
# leaves as context don't count, nor do longer identifiers that start with
# it (e.g. the undo module position_warnings_undo). This script and its
# test name the field on purpose, so they are not scanned.
#
# wire-diff.py already fails if the field itself comes back; this also
# catches comments, docs, catalogs and wrappers.
#
# Usage: lm621-no-position-warning.sh [repo-dir] [base] (default: this repo,
# and its merge base with origin/main, else main).
set -euo pipefail

repo="${1:-$(git -C "$(dirname "$0")" rev-parse --show-toplevel)}"
base="${2:-$(git -C "$repo" merge-base HEAD origin/main 2>/dev/null || git -C "$repo" merge-base HEAD main)}"

# The diff and the untracked list are read inside Python, from git's output:
# with regenerated bindings the diff is too large for an argument or an
# environment variable.
bad="$(python3 - "$repo" "$base" <<'PY'
import os
import re
import subprocess
import sys

repo, base = sys.argv[1], sys.argv[2]
name = "position" + "_warning"
pattern = re.compile(rf"(?<![A-Za-z0-9_]){name}(?![A-Za-z0-9_])")
skip = {"scripts/checks/lm621-no-position-warning.sh", "scripts/checks/lm621-no-position-warning.test.sh"}


def git(*args: str) -> str:
    return subprocess.run(["git", "-C", repo, *args], check=True, capture_output=True,
                          text=True, errors="replace").stdout


# git diff: base to the working tree, no context, no colour, no renames (a
# renamed file's lines read as added).
diff = git("diff", "--no-color", "--no-ext-diff", "--no-renames", "--unified=0", base, "--", ".")
untracked = git("ls-files", "--others", "--exclude-standard", "-z").split("\0")

path = None
for line in diff.splitlines():
    if line.startswith("+++ "):
        target = line[4:]
        path = target[2:] if target.startswith("b/") else None
        continue
    if line.startswith("+") and path and path not in skip and pattern.search(line[1:]):
        print(f"{path}: {line[1:].strip()}")

for path in filter(None, untracked):
    if path in skip:
        continue
    try:
        with open(os.path.join(repo, path), encoding="utf-8") as f:
            lines = f.read().splitlines()
    except (UnicodeDecodeError, OSError):
        continue
    for text in lines:
        if pattern.search(text):
            print(f"{path}: {text.strip()}")
PY
)"

if [ -n "$bad" ]; then
  echo "lm621-no-position-warning: an added line names WarningProto's removed field (reserved; P&L warnings are on PositionProto.warnings):" >&2
  echo "$bad" >&2
  exit 1
fi
echo "lm621-no-position-warning: no added line names it since ${base:0:12}"
