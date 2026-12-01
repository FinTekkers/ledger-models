#!/usr/bin/env bash
# Tests no-mid-field.sh (LM-531) on throwaway git repos: each old accessor
# form fails naming its file, prose and lookalikes pass, generated bindings
# and committed tsc output are scanned, an allowlisted hit passes, and a git
# grep error fails instead of reading as "no hits".
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
check="$here/no-mid-field.sh"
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

# expect_clean <name> <content>: the scan passes.
expect_clean() {
  fresh src.txt "$2"
  local out
  if out="$(run)"; then ok "no hit: $1"; else bad "no hit: $1" "$out"; fi
}

expect_hit 'getMid' 'BigDecimal m = price.getMid();'
expect_hit 'setMid' 'builder.setMid(d);'
expect_hit 'hasMid' 'if (p.hasMid()) {}'
expect_hit 'clearMid' 'p.clearMid();'
expect_hit 'get_mid' 'value = price.get_mid()'
expect_hit 'has_mid' 'if proto.has_mid():'
expect_hit 'try_mid' 'let v = price.try_mid()?;'
expect_hit '.mid' 'decode_decimal(proto.mid)'
expect_hit 'mid=' 'PriceProto(mid=encode_decimal(d))'
expect_hit 'mid =' 'DecimalValueProto mid = 10;'
expect_hit 'mid:' 'PriceProto { mid: Some(d), ..Default::default() }'
expect_hit '"mid"' 'p.HasField("mid")'
expect_hit "'mid'" "this.side('mid')"
expect_hit 'MID_FIELD' 'violation(MID_FIELD, "x")'
expect_hit 'PriceKind::Mid' 'PriceKind::Mid => 1,'
expect_hit 'Kind.MID' 'assert price.get_price_kind() is PriceKind.MID'
expect_hit 'PriceQuote.Kind.MID' 'return new PriceQuote(v, Kind.MID);'

expect_clean 'DERIVED_MID' 'kind == PriceKind.DERIVED_MID'
expect_clean 'DerivedMid' 'PriceKind::DerivedMid => 2,'
expect_clean 'prose' '// For a quote: the mid (bid/ask midpoint) when published.'
expect_clean 'PriceSide.MID (case-sensitive)' 'price_side: PriceSide = PriceSide.MID'
expect_clean 'PriceSide MID value' '    MID = "MID"'
expect_clean 'midpoint' 'return midpoint(bid, ask)'
expect_clean 'mid-flight' 'observe a fetcher mid-flight'
expect_clean 'filename' 'See docs/adr/price_bid_ask_mid.md.'
expect_clean 'new names' 'p.getPrice(); price.getRawPrice(); price.try_raw_price(); PriceKind.PRICE'

# Generated bindings and committed tsc output are scanned.
expect_hit 'generated JS' 'proto.fintekkers.models.price.PriceProto.prototype.getMid = function() {};' \
  ledger-models-javascript/node/fintekkers/models/price/price_pb.js
expect_hit 'generated .d.ts' 'getMid(): DecimalValueProto | undefined;' \
  ledger-models-javascript/node/fintekkers/models/price/price_pb.d.ts
expect_hit 'committed tsc .js' '    getMid() { return this.side("price"); }' \
  ledger-models-javascript/node/wrappers/models/price/Price.js
expect_hit 'committed tsc .d.ts' '    getMid(): Decimal | undefined;' \
  ledger-models-javascript/node/wrappers/models/price/Price.d.ts
expect_hit 'generated Java' 'public fintekkers.models.util.DecimalValue.DecimalValueProto getMid() {' \
  ledger-models-java/generated-src/main/java/fintekkers/models/price/PriceProto.java
expect_hit 'generated Python stub' '    mid: _decimal_value_pb2.DecimalValueProto' \
  ledger-models-python/fintekkers/models/price/price_pb2.pyi
expect_hit 'generated Rust' '    pub mid: ::core::option::Option<super::util::DecimalValueProto>,' \
  ledger-models-rust/fintekkers.models.price.rs

# The same hit passes once allowlisted, by line text or for the whole file.
fresh src.txt 'old: getMid()'
printf 'src.txt\told: getMid(\n' >"$tmp/allow"
if out="$(run)"; then ok "allowlisted by text"; else bad "allowlisted by text" "$out"; fi
printf 'src.txt\t*\n' >"$tmp/allow"
if out="$(run)"; then ok "allowlisted by file"; else bad "allowlisted by file" "$out"; fi
printf 'other.txt\t*\n' >"$tmp/allow"
if out="$(run)"; then bad "an entry for another file does not allow the hit" "$out"; else ok "an entry for another file does not allow the hit"; fi

# A new, not yet committed file is scanned; an ignored one is not.
fresh .gitignore 'ignored/'
mkdir -p "$tmp/repo/ignored"
echo 'p.getMid()' >"$tmp/repo/ignored/x.ts"
if out="$(run)"; then ok "ignored file skipped"; else bad "ignored file skipped" "$out"; fi
echo 'p.getMid()' >"$tmp/repo/new.ts"
if out="$(run)"; then bad "untracked file scanned" "$out"; else ok "untracked file scanned"; fi

# Lockfiles, source maps and binary files are skipped.
fresh package-lock.json '"mid": 1'
echo 'getMid' >"$tmp/repo/a.js.map"
printf 'getMid\000.mid\000' >"$tmp/repo/blob.bin"
git -C "$tmp/repo" add -A
if out="$(run)"; then ok "lockfiles, maps and binaries skipped"; else bad "lockfiles, maps and binaries skipped" "$out"; fi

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
  echo "no-mid-field.test.sh: $failures failed" >&2
  exit 1
fi
echo "no-mid-field.test.sh: all passed"
