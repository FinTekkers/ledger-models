#!/usr/bin/env bash
# Tests lm673-no-trade-time.sh (LM-673) on throwaway git repos: each form of
# the removed field fails naming its file (a planted PriceRules.java hit
# included), lookalikes pass, generated bindings are skipped and committed tsc
# output is scanned, allowlisted hits pass, this repo's allowlist covers only
# allowlisted hits, and a git grep error fails instead of reading as
# "no hits".
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
check="$here/lm673-no-trade-time.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

failures=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; [ -z "${2:-}" ] || echo "$2" >&2; failures=$((failures + 1)); }

# fresh <file> <content>: a new repo holding one tracked file, and an empty allowlist.
fresh() {
  rm -rf "$tmp/repo"
  mkdir -p "$tmp/repo/$(dirname "$1")"
  git -C "$tmp/repo" init -q
  printf '%s\n' "$2" >"$tmp/repo/$1"
  git -C "$tmp/repo" add "$1"
  : >"$tmp/allow"
}

run() { ALLOW="$tmp/allow" "$check" "$tmp/repo" 2>&1; }

# expect_hit <name> <content> [file]: the scan fails and names the file.
expect_hit() {
  local file="${3:-src.txt}"
  fresh "$file" "$2"
  local out status=0
  out="$(run)" || status=$?
  if [ "$status" -eq 1 ] && grep -qF "$file:1:" <<<"$out"; then ok "hit: $1"; else bad "hit: $1 (exit $status)" "$out"; fi
}

# expect_clean <name> <content> [file]: the scan passes.
expect_clean() {
  fresh "${3:-src.txt}" "$2"
  local out
  if out="$(run)"; then ok "no hit: $1"; else bad "no hit: $1" "$out"; fi
}

expect_hit 'PriceRules.java check' '            if (p.hasTradeTime()) {' \
  ledger-models-java/src/main/java/common/models/price/PriceRules.java
expect_hit 'Java TRADE_TIME constant' '    public static final String TRADE_TIME = "trade_time";'
expect_hit 'setTradeTime' 'builder.setTradeTime(t);'
expect_hit 'getTradeTime' 'proto.getTradeTime()'
expect_hit 'Python field' 'p.trade_time.CopyFrom(t)'
expect_hit 'Python HasField' 'p.HasField("trade_time")'
expect_hit 'Rust field' '            (TRADE_TIME_FIELD, proto.trade_time.is_some()),'
expect_hit 'proto field' '  fintekkers.models.util.LocalTimestampProto trade_time = 18;'

expect_clean 'trade_size' 'p.trade_size.CopyFrom(s); TRADE_SIZE; getTradeSize()'
expect_clean 'other case' 'Trade_Time tradetime trade time'
expect_clean 'as_of' 'p.getAsOf(); p.as_of'

# Generated bindings are skipped; committed tsc output is scanned.
expect_clean 'generated JS' 'proto.fintekkers.models.price.PriceProto.prototype.getTradeTime = function() {};' \
  ledger-models-javascript/node/fintekkers/models/price/price_pb.js
expect_clean 'generated .d.ts' 'getTradeTime(): LocalTimestampProto | undefined;' \
  ledger-models-javascript/node/fintekkers/models/price/price_pb.d.ts
expect_clean 'generated Java' 'public boolean hasTradeTime() {' \
  ledger-models-java/generated-src/main/java/fintekkers/models/price/PriceProto.java
expect_clean 'generated Python stub' '    trade_time: _local_timestamp_pb2.LocalTimestampProto' \
  ledger-models-python/fintekkers/models/price/price_pb2.pyi
expect_clean 'generated Rust' '    pub trade_time: ::core::option::Option<super::util::LocalTimestampProto>,' \
  ledger-models-rust/fintekkers.models.price.rs
expect_hit 'committed tsc .js' "exports.TRADE_TIME = 'trade_time';" \
  ledger-models-javascript/node/wrappers/models/price/price_rules.js
expect_hit 'committed tsc .d.ts' 'export declare const TRADE_TIME = "trade_time";' \
  ledger-models-javascript/node/wrappers/models/price/price_rules.d.ts

# The same hit passes once allowlisted, by line text or for the whole file.
fresh src.txt 'reserved "trade_time";'
printf 'src.txt\treserved "trade_time";\n' >"$tmp/allow"
if out="$(run)"; then ok "allowlisted by text"; else bad "allowlisted by text" "$out"; fi
printf 'src.txt\t*\n' >"$tmp/allow"
if out="$(run)"; then ok "allowlisted by file"; else bad "allowlisted by file" "$out"; fi
printf 'other.txt\t*\n' >"$tmp/allow"
if out="$(run)"; then bad "an entry for another file does not allow the hit" "$out"; else ok "an entry for another file does not allow the hit"; fi

# A new, not yet committed file is scanned; an ignored one is not.
fresh .gitignore 'ignored/'
mkdir -p "$tmp/repo/ignored"
echo 'p.getTradeTime()' >"$tmp/repo/ignored/x.ts"
if out="$(run)"; then ok "ignored file skipped"; else bad "ignored file skipped" "$out"; fi
echo 'p.getTradeTime()' >"$tmp/repo/new.ts"
if out="$(run)"; then bad "untracked file scanned" "$out"; else ok "untracked file scanned"; fi

# Lockfiles, source maps and binary files are skipped.
fresh package-lock.json '"trade_time": 1'
echo 'getTradeTime' >"$tmp/repo/a.js.map"
printf 'trade_time\000TRADE_TIME\000' >"$tmp/repo/blob.bin"
git -C "$tmp/repo" add -A
if out="$(run)"; then ok "lockfiles, maps and binaries skipped"; else bad "lockfiles, maps and binaries skipped" "$out"; fi

# With this repo's allowlist, the allowlisted files alone pass and a planted
# PriceRules.java hit fails.
repo="$(git -C "$here" rev-parse --show-toplevel)"
rm -rf "$tmp/repo"
mkdir -p "$tmp/repo"
git -C "$tmp/repo" init -q
while IFS=$'\t' read -r path _; do
  case "$path" in ''|'#'*) continue ;; esac
  if [ -f "$repo/$path" ] && [ ! -f "$tmp/repo/$path" ]; then
    mkdir -p "$tmp/repo/$(dirname "$path")"
    cp "$repo/$path" "$tmp/repo/$path"
  fi
done <"$here/lm673-no-trade-time.allow"
git -C "$tmp/repo" add -A
cp "$here/lm673-no-trade-time.allow" "$tmp/allow"
if out="$(run)"; then ok "repo allowlist: allowlisted files only pass"; else bad "repo allowlist: allowlisted files only pass" "$out"; fi
rules=ledger-models-java/src/main/java/common/models/price/PriceRules.java
mkdir -p "$tmp/repo/$(dirname "$rules")"
cp "$repo/$rules" "$tmp/repo/$rules"
echo '    public static final String TRADE_TIME = "trade_time";' >>"$tmp/repo/$rules"
git -C "$tmp/repo" add -A
status=0
out="$(run)" || status=$?
if [ "$status" -eq 1 ] && grep -qF "$rules:" <<<"$out"; then ok "repo allowlist: planted PriceRules.java hit fails"; else bad "repo allowlist: planted PriceRules.java hit fails (exit $status)" "$out"; fi

# A git grep error fails; it never reads as "no hits".
mkdir -p "$tmp/not-a-repo"
: >"$tmp/allow"
status=0
out="$(ALLOW="$tmp/allow" "$check" "$tmp/not-a-repo" 2>&1)" || status=$?
if [ "$status" -ne 0 ] && grep -q 'git grep failed' <<<"$out"; then ok "git grep error fails"; else bad "git grep error fails (exit $status)" "$out"; fi

# A missing allowlist fails.
fresh src.txt 'clean'
status=0
out="$(ALLOW="$tmp/missing" "$check" "$tmp/repo" 2>&1)" || status=$?
if [ "$status" -ne 0 ]; then ok "missing allowlist fails"; else bad "missing allowlist fails" "$out"; fi

if [ "$failures" -gt 0 ]; then
  echo "lm673-no-trade-time.test.sh: $failures failed" >&2
  exit 1
fi
echo "lm673-no-trade-time.test.sh: all passed"
