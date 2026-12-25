#!/usr/bin/env bash
# The repo's test check: what Horizon runs for every change (main's copy) and
# what to run locally. Same suites as .github/workflows/test.yml: unit tests
# for each language binding plus the broad-except scan. Needs Python 3,
# cargo, JDK 17 and Node.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [ -z "${JAVA_HOME:-}" ] && command -v java >/dev/null; then
  JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")"
  export JAVA_HOME
fi
# Horizon runs this without rustup on PATH.
export PATH="$HOME/.cargo/bin:$PATH"
# No debug info or incremental cache in test builds: keeps target/ small.
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0

echo "== broad-except scan"
bash .github/scripts/ban-broad-except.sh

echo "== hierarchy mirrors"
./sync-hierarchy-mirrors.sh

echo "== no api.fintekkers.org default"
# The host is switched off; clients find services via BROKER_HOST and
# friends (LM-278, LM-287). Docs, JS test files, source maps and lines that
# are only a comment don't count.
if git grep -n 'api\.fintekkers\.org' -- \
    ledger-models-java/src/main ledger-models-rust/fintekkers \
    ledger-models-javascript ledger-models-python \
    ':(exclude)*.md' ':(exclude)*.test.*' ':(exclude)*.map' ':(exclude)**/node_modules/**' \
  | grep -vE '^[^:]+:[0-9]+:[[:space:]]*(//|/?\*|#)'; then
  exit 1
fi

echo "== object type, version and decimal shape (LM-318)"
# Every stamped message declares ObjectTypeProto object_type = 1 and
# VersionProto version = 2; object_class, string version, fields 1001-1004
# and the decimal string are gone from protos, library and generated code.
scripts/checks/proto-shape.sh
scripts/checks/proto-shape.test.sh
# The ObjectTypeProto names come from the generated enum, never a
# hand-written list (R19). Generated code and tests don't count.
if git grep -nE "[\"']OBJECT_TYPE_" -- \
    ledger-models-java/src/main ledger-models-python/fintekkers ledger-models-javascript/node/wrappers \
    ledger-models-rust/fintekkers \
    ':(exclude)*_pb2*' ':(exclude)*.test.*' ':(exclude)*.map'; then
  echo "hand-written ObjectTypeProto name: use the generated enum" >&2
  exit 1
fi

echo "== maven central deployment report (LM-466)"
# Prints Sonatype's response body on a failed publish, never credentials.
scripts/ci/central-deployment.test.sh

echo "== python"
(
  cd ledger-models-python
  [ -x .venv/bin/python ] || python3 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt ruff
  .venv/bin/ruff check .
  .venv/bin/python -m pytest -m 'not integration' -x -q
)
# No wire change beyond the ones an item allowed in wire-diff.py (LM-318).
ledger-models-python/.venv/bin/python scripts/checks/wire-diff.py
# And none since the latest release tag (LM-585): what consumers have is the
# base. No tag means a shallow or tagless checkout: fail, never skip.
release_base="$(git tag --list 'v*' --sort=-v:refname | head -1)"
if [ -z "$release_base" ]; then
  echo "wire-diff: no v* release tag in this checkout; fetch tags (git fetch --tags) and rerun" >&2
  exit 1
fi
ledger-models-python/.venv/bin/python scripts/checks/wire-diff.py "$release_base"

echo "== no arm term (LM-418)"
# "input type", never "arm", outside the deprecated aliases (allowlisted).
scripts/checks/no-arm-term.sh
scripts/checks/no-arm-term.test.sh
echo "== no mid field (LM-531)"
# PriceProto field 10 is price again: no old field or accessor outside the
# release notes, field-change specs and their tests (allowlisted).
scripts/checks/no-mid-field.sh
scripts/checks/no-mid-field.test.sh
echo "== CI workflows: no PR runs, no GitHub npm publish (LM-542)"
# tests and compile.sh gate run on push to main only (Horizon tests every
# PR before merge); the JS package publishes to npmjs.org only.
scripts/checks/ci-workflows.sh
scripts/checks/ci-workflows.test.sh
bash -n release.sh
echo "== price source and kind comments (LM-532)"
# The proto comments state the TRADE_REPORT default exclusion, kind/source
# independence with its examples, and the TRADE and MARKET meanings.
scripts/checks/lm532-proto-comments.sh
scripts/checks/descriptor-identical.test.sh
# The LM-418 rename itself changes proto comments only and hierarchy.json
# key names only. Checked while the merge base still has the legacy
# valuation_arms key; later items change the wire through wire-diff.py.
lm418_base="$(git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main)"
if git show "$lm418_base:ledger-models-protos/hierarchy.json" | grep -q '"valuation_arms"'; then
  scripts/checks/descriptor-identical.sh "$lm418_base"
  ledger-models-python/.venv/bin/python scripts/checks/hierarchy-rename-only.py "$lm418_base"
fi

echo "== adjusted cost basis comments (LM-536)"
# The ADJUSTED_COST_BASIS block cites §1283(b)(2) and §1286 and reads equity
# basis from position_input; field 13 says unset means RATABLE; the FED_FUNDS
# fixing units are stated and every T_BILL_13_WEEK sentence is unchanged.
scripts/checks/lm536-proto-comments.sh
scripts/checks/lm536-proto-comments.test.sh

echo "== call schedule comments (LM-550)"
# The proto comments state the street convention for pricing a call (bullet
# at the call price, MAKE_WHOLE excluded from worst, LM-556's notice-date rule
# for a call exercisable at settlement, and not the old settlement-date rule),
# call_date is deprecated and means the first PAR_CALL date, and
# the ADR supersedes the out-of-scope decision with a setter in every language.
scripts/checks/lm550-proto-comments.sh
scripts/checks/lm550-proto-comments.test.sh

echo "== call yields comments and no yield logic (LM-551)"
# YIELD_TO_NEXT_CALL is the first non-make-whole call after settlement, both
# measures say what is returned with no call left, CALLABLE_WITHOUT_SCHEDULE
# covers an empty and a make-whole-only schedule, the ADR covers fields 70
# and 71, and no wrapper names the new measures or fields (VS-199 owns them).
scripts/checks/lm551-proto-comments.sh
scripts/checks/lm551-proto-comments.test.sh

echo "== missing issue price (LM-573)"
# A fixed-coupon lot with no issue price: at or above 100 takes the §171
# premium path (§1272(c)(1), §1272(a)(7)), below 100 fails as today. The block
# names the four unset cases and says TBILL and STRIPS never read an issue
# price; TIPS and the Treasury FRN record the gap as by design; the ADR states
# the ruling and no longer says "not yet ruled".
scripts/checks/lm573-proto-comments.sh
scripts/checks/lm573-proto-comments.test.sh

echo "== lot cost basis comments (LM-574)"
# lot_index is zero-based in request lot order, closed lots (open_quantity
# unset or zero) are left out, the products are named and MbsInput is
# ignored, the weighted sum and the all-or-nothing rule are stated, the ADR
# says why lots are keyed by index, and, until LM-574 is on the merge base,
# the ADJUSTED_COST_BASIS block is the merge base's.
scripts/checks/lm574-proto-comments.sh
scripts/checks/lm574-proto-comments.test.sh

echo "== credit spread comments (LM-584)"
# Z_SPREAD, G_SPREAD and CS01 each state formula, units, sign, QuantLib
# reference and YIELD_TO_WORST's callable rule (CALLABLE_WITHOUT_SCHEDULE,
# never UNIMPLEMENTED); the SecurityBasedCurveInput comment is the full curve
# spec with its INVALID_ARGUMENT cases; the ADR says the stale branch was
# salvaged and closed; no comment holds an unresolved choice; and no wrapper
# names the new measures (valuation-service computes them).
scripts/checks/lm584-proto-comments.sh
scripts/checks/lm584-proto-comments.test.sh

echo "== dividend and split comments (LM-591)"
# The ADRs exist; Security has unary CreateOrUpdateCorporateActions and
# SearchCorporateActions; ABSOLUTE is still a price in local currency and is
# the traded close, raw rows are MARKET/CLOSE; amount is gross per pre-split
# share as of ex_date in settlement_currency, unset pay_date is unknown and
# as_of is knowledge time; the valuation Readme names SplitProto; the equity
# basis rule says a split restates lot quantity and per-share cost in
# measure.proto and the 5 identical catalogs; and no corporate-action wrapper
# names ratio, adjustment or total-return maths.
scripts/checks/lm591-proto-comments.sh
scripts/checks/lm591-proto-comments.test.sh

echo "== ETF look-through comments (LM-587)"
# lookthrough = 34 is off by default and states the method: derived qty,
# SHARES_OUTSTANDING read at effective_date (not the position date), cent
# rounding, both reconciling lines, the NAV fallback, no P&L or cost basis on
# look-through lines (absent, not zero) and every warning text; the line kinds
# state their formulas and identity; the ADR has the fund composition and line
# identity sections.
scripts/checks/lm587-proto-comments.sh
scripts/checks/lm587-proto-comments.test.sh

echo "== MBS lot and cost-basis comments (LM-596)"
# ADJUSTED_COST_BASIS states the six MBS rules (per 100 remaining face,
# constant yield at purchase at the history-derived speed, pro rata to
# principal repaid, current-period catch-up, 0 at full paydown, fewer than 3
# monthly factors before purchase is invalid), open_quantity is original face
# for MORTGAGE_BACKED, UNADJUSTED_COST_BASIS lists MBS, and the non-MBS
# sentences beside them are unchanged.
scripts/checks/lm596-proto-comments.sh
scripts/checks/lm596-proto-comments.test.sh

echo "== MBS speed used comments (LM-597)"
# psa_speed_used is a percent (150 = 150% PSA), equals MbsInput.prepayment's
# PSA speed and never mbs_extension.psa_speed or a default, is set whenever
# the model runs and unset for CPR, with no model price and for non-MBS
# products, names WEIGHTED_AVERAGE_LIFE in years; MbsInput.prepayment names
# the override; MbsExtensionProto.wac is the merge base's; the ADR covers the
# units and the reuse of LM-590's prepayment (11) and model_yield (15).
scripts/checks/lm597-proto-comments.sh
scripts/checks/lm597-proto-comments.test.sh

echo "== no removed WarningProto field brought back (LM-621)"
# No line added since the merge base names WarningProto's reserved field
# (removed 21 Dec 2026, LS-131): P&L warnings stay on PositionProto.warnings.
scripts/checks/lm621-no-position-warning.sh
scripts/checks/lm621-no-position-warning.test.sh

echo "== realised P&L closed-position comments (LM-623)"
# REALIZED_PROFIT_LOSS: a fully closed position (quantity 0) reports in the
# TRANSACTION view and is never absent there, in measure.proto,
# pnl_contract.md and all 5 catalogs; the PROFIT_LOSS and
# PROFIT_LOSS_PERCENT comments and the TAX_LOT rule are the merge base's;
# the RealizedProfitLoss helper has no Python, Rust or JS port.
scripts/checks/lm623-proto-comments.sh
scripts/checks/lm623-proto-comments.test.sh

echo "== market price reader comments (LM-632)"
# The PriceProto LM-508 comment and the ADR's "Market price vs resolved
# price" section name marketPriceDecimal for market prices and
# resolvedPriceDecimal for pricer and trade inputs, the ADR in all four
# languages.
scripts/checks/lm632-proto-comments.sh
scripts/checks/lm632-proto-comments.test.sh

echo "== cash settlement lifecycle comments (LM-644)"
# settlement_date is the estimate while PENDING and the actual payout date
# once SETTLED; SettlementStatusProto and the ADR state the allowed moves
# (pending -> settled -> cancelled, none back to pending or out of
# cancelled); the ADR says the original estimate needs an as_of query;
# DEPOSIT is a cash receipt, WITHDRAWAL and FEE cash payouts; and
# PositionStatusProto keeps exactly its four values.
scripts/checks/lm644-proto-comments.sh
scripts/checks/lm644-proto-comments.test.sh

echo "== shares_held units comments (LM-647)"
# The shares_held comment and the ADR's "Units" section: a PERCENTAGE (per
# 100 face) constituent holds face ÷ 100, derived qty uses the same unit and
# is not the MARKET_VALUE unit; the TBILL golden case's numbers, pinned once;
# the five LM-587 cases unchanged; the cases live once.
scripts/checks/lm647-proto-comments.sh
scripts/checks/lm647-proto-comments.test.sh

echo "== strategy role comments (LM-652)"
# StrategyRoleProto has exactly UNKNOWN_STRATEGY_ROLE, CUSTOMER_PRINCIPAL and
# BUSINESS_INCOME, each defined in its proto comment (the only definition);
# role = 12 is optional and unset is never read as either role; the ADR's
# Campaign strategies section names both roles and points to the comment; the
# release notes name StrategyProto.role and have a "First released in:" line.
scripts/checks/lm652-proto-comments.sh
scripts/checks/lm652-proto-comments.test.sh

echo "== price source PLACEHOLDER and NYFED_OPERATION comments (LM-667)"
# PriceSourceProto keeps values 0 to 5 and adds PLACEHOLDER = 6 and
# NYFED_OPERATION = 7; unset still reads as MARKET; both new comments say
# is_market_price is false in every language and NYFED_OPERATION states
# 100 × (1 − d × days / 360); the ADR has the LM-667 section; and Java, Rust
# and JS have no copy of the Python bill rate helper.
scripts/checks/lm667-proto-comments.sh
scripts/checks/lm667-proto-comments.test.sh

echo "== removed PriceProto field 18 (LM-673)"
# PriceProto field 18 is removed and reserved; as_of is the execution time.
# Outside generated bindings, its name appears only in the reserved lines, the
# removal test and declaration, the ADR, release notes and LM-532's history
# (allowlisted).
scripts/checks/lm673-no-trade-time.sh
scripts/checks/lm673-no-trade-time.test.sh

echo "== no CUSIP in LM-676 files (LM-676)"
# No file LM-676 adds or changes holds a non-Treasury CUSIP-shaped token.
scripts/checks/lm676-no-cusip.sh
scripts/checks/lm676-no-cusip.test.sh

echo "== option contract comments and docs (LM-685)"
# OptionDetailsProto.strike is per share (never per contract), multiplier is
# shares per contract, underlier_product_type is read without resolving the
# link, FieldViolationProto.code is a stable rule id; the ADR has the
# non_bond_details rationale and the underlier section; registry-versioning
# puts strike and expiry on OptionDetailsProto; hierarchy-examples says SPX
# index options are refused in step 1.
scripts/checks/lm685-proto-comments.sh
scripts/checks/lm685-proto-comments.test.sh

echo "== option expiry comments and docs (LM-687)"
# The OptionDetailsProto comment names OptionExpiry.classify and says LM-684
# reuses it for short lots; the ADR's Expiry states table lists the four
# states; each binding's classify doc says the close is the raw traded close.
scripts/checks/lm687-proto-comments.sh
scripts/checks/lm687-proto-comments.test.sh

echo "== rust"
(
  cd ledger-models-rust
  # Library code uses no deprecated item.
  cargo rustc --lib --quiet -- -D deprecated
  cargo test --lib --quiet
  # Unit tests and every tests/*.rs file, with the test-utils helpers
  # (LM-312) some of them need (LM-318).
  cargo test --tests --features test-utils --quiet
  # Default features never pull in the test-utils dependencies.
  default_deps="$(cargo tree -e normal --prefix none)"
  if grep -q '^prost-reflect ' <<<"$default_deps"; then
    echo "prost-reflect is in the default build: keep it behind the test-utils feature" >&2
    exit 1
  fi
)

echo "== rust clippy"
# Enforces the #![deny(clippy::unwrap_used, ...)] no-panic rules in
# position_filter_parser.rs (LM-299). Warnings elsewhere don't fail it.
(cd ledger-models-rust && cargo clippy --lib --quiet && cargo clippy --lib --features test-utils --quiet)

echo "== java"
(cd ledger-models-java && ./gradlew test --quiet --no-daemon --console=plain)
# GitHub Packages is a publish target only with the workflow's token; with no
# token, publish writes staging-deploy only (LM-469).
scripts/checks/java-publish-targets.test.sh

echo "== javascript"
(
  # tsc imports the git-ignored hierarchy.json mirror; the publish workflows
  # create it the same way before building.
  ./sync-hierarchy-mirrors.sh
  cd ledger-models-javascript
  npm ci --ignore-scripts --no-audit --no-fund
  # npm publish ships the committed .js with no build step, and jest loads
  # the .js before the .ts: the committed output must match tsc (LM-306).
  # The mirrored hierarchy.json is a build artifact, never committed.
  npx tsc -p tsconfig.json
  stale="$(git status --porcelain --untracked-files=all -- . ':(exclude)hierarchy.json')"
  if [ -n "$stale" ]; then
    echo "Committed JS is out of date with tsc output. Run 'npx tsc -p tsconfig.json' in ledger-models-javascript and commit:"
    echo "$stale"
    exit 1
  fi
  # The wrappers ship as .ts and consumers' svelte-check compiles them with
  # importsNotUsedAsValues: error, isolatedModules and preserveValueImports, so
  # a type-only plain import (LM-473), or a type name without an inline `type`
  # in a mixed import (LM-475), fails here first. The check must cover the
  # wrappers...
  npx tsc -p tsconfig.check.json
  if ! npx tsc -p tsconfig.check.json --listFilesOnly | grep -q 'node/wrappers/models/security/default_price_types.ts'; then
    echo "tsconfig.check.json no longer compiles node/wrappers" >&2
    exit 1
  fi
  # ...and must be able to fail: a fixture with a type-only plain import...
  if out="$(node_modules/.bin/tsc -p ../scripts/checks/fixtures/type-only-import 2>&1)"; then
    echo "tsconfig.check.json accepted a type-only plain import" >&2
    exit 1
  fi
  if ! grep -q 'TS1371' <<<"$out"; then
    echo "type-only-import fixture failed for another reason:" >&2
    echo "$out" >&2
    exit 1
  fi
  # ...and one with a mixed import whose type name has no inline `type`.
  if out="$(node_modules/.bin/tsc -p ../scripts/checks/fixtures/mixed-type-import 2>&1)"; then
    echo "tsconfig.check.json accepted a type name without inline type in a mixed import" >&2
    exit 1
  fi
  if ! grep -q 'TS1444' <<<"$out"; then
    echo "mixed-type-import fixture failed for another reason:" >&2
    echo "$out" >&2
    exit 1
  fi
  # Consumers install production dependencies only: pack the package, install
  # it that way and compile its shipped .ts with their settings (LM-475).
  ../scripts/checks/js-pack-consume.test.sh
  npm test --silent
)
