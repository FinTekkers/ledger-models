#!/usr/bin/env bash
# LM-531: PriceProto field 10 is named price again (LM-508 had named it mid).
# Scans every tracked or new text file, generated bindings and committed tsc
# output included, for the old field and its accessors: getMid, setMid,
# hasMid, clearMid, get_mid, set_mid, has_mid, clear_mid, try_mid, MID_FIELD,
# .mid, a mid field or keyword (mid: / mid=), a "mid" or 'mid' string,
# Kind.MID and PriceKind::Mid. Case-sensitive, identifiers only: prose such as
# "the mid (bid/ask midpoint)", DERIVED_MID, midpoint and Python's
# PriceSide.MID (LM-518, a request-side choice) don't count.
#
# Skipped: binary files (git grep -I), lockfiles and source maps. Ignored
# node_modules, target and build output are never scanned; new, not yet
# committed files are.
#
# Every hit must match a line of the allowlist: <path><TAB><text>, where the
# hit's line contains <text>, or <text> is * for the whole file. The
# allowlist holds only the LM-508 and LM-531 release notes and field-change
# specs, the fixture provenance, and the tests that name the old field.
#
# Usage: no-mid-field.sh [repo-dir] (default: this repo). ALLOW=<file>
# overrides the allowlist (default: <repo-dir>/scripts/checks/no-mid-field.allow).
set -euo pipefail

repo="${1:-$(git -C "$(dirname "$0")" rev-parse --show-toplevel)}"
allow="${ALLOW:-$repo/scripts/checks/no-mid-field.allow}"
pattern='\b(get|set|has|clear)Mid\b|\b(get|set|has|clear|try)_mid\b|\bMID_FIELD\b|\.mid\b|\bmid\s*[:=]|["'"'"']mid["'"'"']|Kind\.MID\b|\bPriceKind::Mid\b'

# git grep: 0 = hits, 1 = no hits, anything else is an error (never "clean").
# -P without -i: the match is case-sensitive.
status=0
hits="$(git -C "$repo" grep --untracked -I -n -P "$pattern" -- . \
  ':(exclude,glob)**/*lock*' ':(exclude,glob)**/*.map')" || status=$?
if [ "$status" -gt 1 ]; then
  echo "no-mid-field: git grep failed (exit $status)" >&2
  exit 2
fi
if [ ! -f "$allow" ]; then
  echo "no-mid-field: allowlist $allow not found" >&2
  exit 2
fi

bad="$(HITS="$hits" python3 - "$allow" <<'PY'
import os
import sys

allow = {}
with open(sys.argv[1], encoding="utf-8") as f:
    for raw in f:
        line = raw.rstrip("\n")
        if not line.strip() or line.startswith("#"):
            continue
        path, sep, text = line.partition("\t")
        if not sep or not text:
            sys.exit(f"no-mid-field: bad allowlist line (want <path><TAB><text>): {line!r}")
        allow.setdefault(path, []).append(text)

for hit in os.environ["HITS"].splitlines():
    path, _, rest = hit.partition(":")
    _, _, content = rest.partition(":")
    if not any(text == "*" or text in content for text in allow.get(path, [])):
        print(hit)
PY
)"

count="$(grep -c . <<<"$hits" || true)"
if [ -n "$bad" ]; then
  echo "no-mid-field: PriceProto field 10 is price, not mid (LM-531). Not in $allow:" >&2
  echo "$bad" >&2
  exit 1
fi
echo "no-mid-field: $count allowlisted hits, 0 others"
