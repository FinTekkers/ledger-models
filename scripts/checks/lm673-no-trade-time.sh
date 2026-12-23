#!/usr/bin/env bash
# LM-673: PriceProto.trade_time = 18 is removed and 18 and the name are
# reserved (owner ruling, 23 Dec 2026): as_of is the execution time. Scans
# every tracked or new text file outside generated bindings for trade_time,
# TradeTime or TRADE_TIME (case-sensitive), so the field, its accessors and
# the rules' TRADE_TIME constants don't come back.
#
# Skipped: generated bindings (*_pb2*, *_pb.js, *_pb.d.ts, Java generated-src,
# ledger-models-rust/fintekkers.models.*.rs), binary files (git grep -I),
# lockfiles and source maps. Ignored node_modules, target and build output
# are never scanned; new, not yet committed files are. Committed tsc output
# (.js, .d.ts) is scanned.
#
# Every hit must match a line of the allowlist: <path><TAB><text>, where the
# hit's line contains <text>, or <text> is * for the whole file. The
# allowlist holds only the reserved lines, the LM-673 removal test and
# declaration, the ADR and release notes, and LM-532's history.
#
# Usage: lm673-no-trade-time.sh [repo-dir] (default: this repo). ALLOW=<file>
# overrides the allowlist (default: <repo-dir>/scripts/checks/lm673-no-trade-time.allow).
set -euo pipefail

repo="${1:-$(git -C "$(dirname "$0")" rev-parse --show-toplevel)}"
allow="${ALLOW:-$repo/scripts/checks/lm673-no-trade-time.allow}"
pattern='trade_time|TradeTime|TRADE_TIME'

# git grep: 0 = hits, 1 = no hits, anything else is an error (never "clean").
# -E without -i: the match is case-sensitive.
status=0
hits="$(git -C "$repo" grep --untracked -I -n -E "$pattern" -- . \
  ':(exclude,glob)**/*_pb2*' ':(exclude,glob)**/*_pb.js' ':(exclude,glob)**/*_pb.d.ts' \
  ':(exclude,glob)**/generated-src/**' ':(exclude,glob)ledger-models-rust/fintekkers.models.*.rs' \
  ':(exclude,glob)**/*lock*' ':(exclude,glob)**/*.map')" || status=$?
if [ "$status" -gt 1 ]; then
  echo "lm673-no-trade-time: git grep failed (exit $status)" >&2
  exit 2
fi
if [ ! -f "$allow" ]; then
  echo "lm673-no-trade-time: allowlist $allow not found" >&2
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
            sys.exit(f"lm673-no-trade-time: bad allowlist line (want <path><TAB><text>): {line!r}")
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
  echo "lm673-no-trade-time: PriceProto.trade_time is removed; as_of is the execution time (LM-673). Not in $allow:" >&2
  echo "$bad" >&2
  exit 1
fi
echo "lm673-no-trade-time: $count allowlisted hits, 0 others"
