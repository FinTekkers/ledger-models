# Registry versioning

Compatibility rules for changes to [`hierarchy.json`](./hierarchy.json) — the single source of truth for the FinTekkers product registry.

The registry is loaded by every consumer language at startup (Java / Rust / Python / JS-TS) and exposed via identical helpers (`parentOf`, `descendantsOf`, `isDescendantOf`, `assetClassOf`, `instrumentTypeOf`, `labelOf`). Changes to the registry have the same blast radius as changes to a public API — sometimes additive, sometimes breaking.

## Compatibility table

| Change | Compatibility | ledger-models bump |
| --- | --- | --- |
| Add a `status: active` leaf | Additive | minor (`0.x.0`) |
| Add a `status: planned` leaf | Additive — no proto enum value yet | none (patch ok) |
| Promote a leaf from `planned` → `active` (and ship its `ProductTypeProto` enum value) | Additive | minor |
| Add an abstract intermediate node | Additive only if it sits between an existing leaf and a different parent that the leaf already had — see "Reparenting" below | minor in the easy case |
| Remove a leaf | Breaking — drops a serialized proto enum value | major (`x.0.0`) |
| Reparent a leaf in the **productType** tree | Breaking — `descendantsOf` walkers and "all X" queries change result sets | major |
| Reparent an asset class in the **asset_class** tree | Breaking — same reason | major |
| Change `asset_class` on an existing leaf | Breaking — asset-class queries return different results | major |
| Change `instrument_type` on an existing leaf | Breaking — `instrumentTypeOf` queries return different results | major |
| Rename a leaf (string identity) | Breaking — proto enum value name changes; on-the-wire payloads referencing the old name fail to deserialize | major |
| Rename an abstract intermediate node | Breaking — `parentOf` / `descendantsOf` callers using the old name break | major |
| Change a `label` (display string) | Additive — labels are advisory, not load-bearing | none |
| Add `index_type` field to existing leaves when the dimension lands | Additive **if defaulted** — every existing leaf gets `index_type: "single_name"` (or a documented default) without opt-in | minor |
| Drop the `index_type` field after it's been added | Breaking | major |
| Add an `aliases` entry to an asset class | Additive — more stored values resolve; `schema_version` minor bump | minor |
| Remove an asset-class alias | Breaking — stored values that resolved through it stop matching filters | major |
| Add or change an `enum_labels` label or placeholder | Additive — labels are advisory, not load-bearing | none |
| Add the `aliases` / `enum_labels` keys themselves (`schema_version` 1.1, LM-275) | Additive — loaders that don't know them ignore them | minor |
| Change `instrument_types` from a list of codes to a map of code → `{ "label": ... }` (`schema_version` 1.2, LM-282) | Breaking for anything that reads the raw `instrument_types` key; `allInstrumentTypes` / `instrumentTypeLabelOf` keep their signatures and results. Read codes and labels through the helpers (`allInstrumentTypes`, `instrumentTypeCodeLabelOf`) | patch (helpers unchanged) |
| Add an instrument type | Needs a matching `INSTRUMENT_TYPE_<CODE>` `InstrumentTypeProto` value; every loader fails at load if it is missing | minor |
| Add the valuation input types key itself (`schema_version` 1.3, LM-409) | Additive — loaders that don't know it ignore it | minor |
| Rename `valuation_arms` → `valuation_input_types` and each entry's `arm` → `input_type` (`schema_version` 1.4, LM-418) | Breaking for anything that reads the raw keys. The helpers in every language read both names for one release and reject a file with both, so their results are unchanged. See [`docs/release-notes/lm-418.md`](../docs/release-notes/lm-418.md) | patch (helpers unchanged) |
| Add a `valuation_input_types` entry or an `unpriced` value | Additive — a type that raised `UnmappedProductTypeError` now resolves (or stays unpriced). Every loader fails at load on an unknown node, input type, coupon type or `requires` value. See [`docs/adr/valuation_input_types.md`](../docs/adr/valuation_input_types.md) | minor |
| Add the optional `accepts` key to a `valuation_input_types` entry, or a kind to it (`schema_version` 1.8, LM-691) | Additive — `accepts` is never enforced, so no check starts failing. Every loader fails at load on an unknown kind or a kind listed in both `requires` and `accepts`. See [`docs/adr/option_market_data_inputs.md`](../docs/adr/option_market_data_inputs.md) | minor |
| Change an existing entry's `input_type` or `requires`, or move a node into `unpriced` | Breaking — callers build a different `ProductInput` input type, fetch different market data, or start getting `UnmappedProductTypeError` | major |
| Add a leaf under a node that has a `valuation_input_types` entry | The leaf inherits that input type. Decide in review whether it should, or list it as `unpriced` | as for the leaf |
| Add the `default_price_types` key itself (`schema_version` 1.5, LM-461) | Additive — loaders that don't know it ignore it | minor |
| Add a `default_price_types` entry | Additive — a product whose create-transaction wrapper raised `NoDefaultPriceTypeError` now gets a default trade-price type. Every loader fails at load on an unknown node or `PriceTypeProto` name, or an `UNKNOWN_PRICE_TYPE` value. See [`docs/adr/default_price_types.md`](../docs/adr/default_price_types.md) | minor |
| Change or remove a `default_price_types` entry | Breaking — new trades on that product are tagged with a different type, or start raising | major |
| Add the `default_day_count` key itself (`schema_version` 1.6, LM-498) | Additive — loaders that don't know it ignore it | minor |
| Add a `default_day_count` entry | Additive — a bond product whose day-count getter returned `UNKNOWN_DAY_COUNT` now resolves to a convention. Every loader fails at load on an unknown node or `DayCountConventionProto` name, or an `UNKNOWN_DAY_COUNT` value. Keep entries on leaf products. See [`docs/adr/day_count_convention.md`](../docs/adr/day_count_convention.md) | minor |
| Change or remove a `default_day_count` entry | Breaking — accrued interest and yields change for every bond of that product with no explicit `day_count` | major |
| Add the `mbs_program_conventions` key itself (`schema_version` 1.7, LM-588) | Additive — loaders that don't know it ignore it | minor |
| Add an `mbs_program_conventions` row | Additive — an MBS whose `program` raised the typed input error now resolves. Every loader fails at load on a key that is not an `MbsProgramProto` name (or is `UNKNOWN_MBS_PROGRAM`), a non-positive delay, an unknown `record_date_rule` or an unknown or `UNKNOWN_DAY_COUNT` day count. See [`docs/adr/mbs_program_conventions.md`](../docs/adr/mbs_program_conventions.md) | minor |
| Change or remove an `mbs_program_conventions` row | Breaking — payment dates, holders of record or accrual change for every pool of that program, or lookups start raising | major |
| Add a field to an `mbs_program_conventions` row | Breaking — every loader rejects a row with a field it does not know | major |

## Asset-class aliases and labels must be unambiguous

`assetClassMatches` resolves a stored value by its code, label or alias, after trimming, upper-casing and turning whitespace or hyphens into `_` (see [`docs/adr/asset_class_vocabulary.md`](../docs/adr/asset_class_vocabulary.md)). **An alias or label must not resolve to two codes.** Every loader throws at load time if one does, so a clash fails CI rather than silently matching the wrong class.

## Why "reparenting" is breaking

`descendantsOf` walks the productType (or asset_class) tree to answer queries like "all credit bonds" or "all fixed income". If `MUNI_BOND` moves from `BOND` → `CREDIT_BOND`, then:

- `descendantsOf("BOND")` still includes `MUNI_BOND` transitively — but the path now goes through `CREDIT_BOND`. Existing callers that do shallow-only lookups (or that traverse one level expecting children to be leaves) misbehave.
- `descendantsOf("CREDIT_BOND")` previously returned `{CORP_BOND}` and now returns `{CORP_BOND, MUNI_BOND}`. Any caller depending on the old result set sees a behavioral change.

Either kind of change is breaking semantics, even though the JSON change is "small". Same applies to asset-class reparents: moving `RATES` to a different `FIXED_INCOME` ancestor changes "all FIXED_INCOME" results.

## Why renames are breaking

Leaf names are the string identity that `ProductTypeProto` enum values mirror. A rename means:

1. The proto enum value name changes (Java/Rust/Python/JS-TS callers using the old name fail to compile).
2. Persisted proto bytes referencing the old enum-value-by-number still deserialize — the underlying number is preserved — but text-based serializations (JSON, gRPC reflection clients, debug logs) break.
3. CI guard fails until every consumer updates.

If a rename is unavoidable, the safe sequence is:

1. Add the new name as a `status: planned` leaf with the same shape.
2. In a follow-up release, mark the old name `deprecated: true` and the new name `status: active`. Ship both proto enum values; consumers can read both, write the new one.
3. After all consumers are confirmed migrated, remove the old name in a subsequent major bump.

## Adding a new leaf — the easy path

For most cases (a new instrument type, a new option underlying, a new commodity) the addition is straightforward:

1. Edit **`ledger-models-protos/hierarchy.json`** — the **canonical** registry. Add the entry under the appropriate parent.
2. Pick `status: planned` if the proto enum value isn't being added in the same PR; pick `status: active` if it is.
3. If `status: active`: add the `ProductTypeProto` enum value with the next available number. The CI guard verifies that every active leaf has a matching proto enum value; the test fails until both sides are updated.
4. Run **`./sync-hierarchy-mirrors.sh`** from the repo root. This refreshes the three language-package mirrors (Rust / JS / Python) so they ship in their respective tarballs. `compile.sh` calls this automatically at the start of every build; running it manually is the right move if you only edited the canonical and want to verify the mirrors before running the full build.
5. Update any worked example in [`hierarchy-examples.md`](./hierarchy-examples.md) that exemplifies the new leaf.
6. Ship as a minor version bump.

Loaders in market-data-inputs (separate repo) consume the leaf when they encounter the upstream code that maps to it. That mapping work is loader-side, not registry-side.

## The single-source-of-truth rule

**`hierarchy.json` exists exactly once in source control:**

```
ledger-models-protos/hierarchy.json
```

The three language-package mirrors are **gitignored build artifacts**, not committed files:

```
ledger-models-rust/hierarchy.json                                       (gitignored)
ledger-models-javascript/hierarchy.json                                 (gitignored)
ledger-models-python/fintekkers/wrappers/models/security/hierarchy.json (gitignored)
```

They exist on disk at build/publish time only, materialized from the canonical by `sync-hierarchy-mirrors.sh`. (Java is the exception — Gradle's `processResources` task reads the canonical directly via `../ledger-models-protos/` and copies it into the jar at build time, so no script-generated mirror is needed there.)

Why mirrors are still needed at all: cargo publish / npm publish / pip wheel each require bundled assets to live inside their package root. The canonical at `ledger-models-protos/hierarchy.json` is OUTSIDE all three package roots, so each language must ship an in-package copy in its registry tarball. The copies just don't need to live in git — they're generated on demand.

**Only edit the canonical.** The mirror paths are gitignored; the file you actually edit lives in exactly one place. Two scripts at the repo root drive the lifecycle:

- **`./sync-hierarchy-mirrors.sh`** — materializes all three mirrors from the canonical. Idempotent. Called automatically:
  - At the top of `compile.sh` (every local build).
  - In each of the three publish workflows (`cargo-publish.yml`, `pypi-publish.yml`, `npmjs-publish.yml`) right after `actions/checkout`, before the language-specific publish step reads its package manifest's bundled-assets list.
- **`./check-hierarchy-mirrors.sh`** — defensive guard. Diffs each mirror against the canonical and exits non-zero if any is missing or has drifted. Useful for CI workflows that want pre-publish enforcement.

Net effect: one file in git, three transient mirrors at build/publish time, zero opportunity for committed drift.

### Bundling the mirror in each language's tarball

Materializing the mirror to the right path on disk isn't enough — each language's package manifest also has to **bundle** the file into the published artifact:

| Language | Where bundling is declared | Notes |
| --- | --- | --- |
| Rust | `ledger-models-rust/Cargo.toml` → `include = [..., "hierarchy.json"]` | Without the include list entry, `cargo publish` skips the file. Verified with `cargo package --list`. |
| Python | `ledger-models-python/MANIFEST.in` → `recursive-include fintekkers *.json` | Without the recursive-include, `bdist_wheel` skips `*.json` even with `include_package_data=True`. This is the v0.2.1 regression that forced market-data-inputs to vendor the file. Guard: `./check-python-wheel-hierarchy.sh` builds + inspects. |
| JS | `ledger-models-javascript/package.json` (default `npm pack` behavior with no `files` array) | `npm pack` bundles non-gitignored files at the package root by default; the repo-root `.gitignore` doesn't propagate into npm. Verified with `npm pack --dry-run`. |
| Java | `ledger-models-java/build.gradle` → `processResources` from `../ledger-models-protos` | Java reads the canonical directly at build time; no mirror needed. |

If you change any of these manifests, run the language-specific dry-run (`cargo package --list`, `unzip -l dist/*.whl`, `npm pack --dry-run`) and grep for `hierarchy.json` before merging.

## What is *not* a registry change

The registry classifies **legal form**. It does not classify:

- Economic substance / risk look-through (a bond ETF is `STOCK › ETF` even though its risk is fixed-income — see "Look-through" in [hierarchy-examples.md](./hierarchy-examples.md)).
- Instrument-specific fields (coupon rate, maturity date, strike, expiry — those live on the product's details message on `SecurityProto`, not in the registry: coupon rate and maturity date on `BondDetailsProto` (`SecurityProto.bond_details`), strike and expiry on `OptionDetailsProto` (`SecurityProto.option_details`, LM-685, see [docs/adr/option_contract.md](../docs/adr/option_contract.md))).
- Auction status (on-the-run vs off-the-run — lives elsewhere).
- Issuer or underlying identity (`AAPL` vs `MSFT` is a Security identity question, not a productType question).

Adding any of those concerns to the registry is **not** a registry change. They belong on the product's details message on `SecurityProto` (instrument fields, e.g. `bond_details` or `option_details`), in the position service (look-through), or in dedicated reference-data services (auction calendar, issuer master).

## Quick decision flow

```
Is the change to hierarchy.json…

  …purely additive (new leaf, new abstract, new label string)?
    YES → minor bump (or none, for status:planned)

  …a rename of an existing leaf?
    YES → breaking, major bump. Use the deprecate-then-remove sequence.

  …a parent change for an existing leaf?
    YES → breaking, major bump. descendantsOf result sets change.

  …a (asset_class | instrument_type) change for an existing leaf?
    YES → breaking, major bump. Query results change.

  …a removal?
    YES → breaking, major bump.

Otherwise → review against the table above.
```

Reach for `status: planned` early when you're not sure — it lets the design land in the registry without committing to a proto enum value yet, which is the cheapest way to gather feedback.
