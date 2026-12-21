# Release note: P&L warnings on the position (21 Dec 2026)

**Wire change.** Owner ruling, ledger-service issue #131 (Plan LS-131).

- New `PositionProto.warnings = 25` (`repeated WarningProto`): the P&L warnings about that position.
- New `WarningProto.measure = 4` (`MeasureProto`): the measure a warning on a position is about. Unset when the warning is about the whole position (e.g. `NO_PRICE`), and on warnings not attached to a position.
- Removed `WarningProto.position_warning = 3` and message `PositionWarningProto` (added by LM-585). Tag 3 and the name `position_warning` are reserved. Nothing wrote or read them.
- `ErrorCode` `STALE_PRICE = 4`, `NO_PRICE = 5`, `ZERO_COST = 6`, `UNSUPPORTED_IN_VIEW = 7` and `TIPS_NO_CPI = 8` are unchanged. They now appear on `PositionProto.warnings` of the position they are about, not in the response's `errors_or_warnings`.
- `position.proto` imports `fintekkers/requests/util/errors/error.proto`. The error types are shared by models and requests and will move out of `requests/` later; no package or path changes now.
- **Rust:** `WarningProto` and `PositionProto` struct literals that list every field need `..Default::default()`.
- **Consumers:** ledger-service writes the warnings on each position in Plan LS-131; readers look at `position.warnings` instead of matching `errors_or_warnings` by index.
- See docs/adr/pnl_contract.md, "Amendment, 21 Dec 2026 (2)".
