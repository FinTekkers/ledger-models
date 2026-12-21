# Release note: `price_used` removed (21 Dec 2026)

- `PositionProto.price_used = 23` and `PriceUsedProto` (added by LM-585) are removed. Tag 23 and the name `price_used` are reserved. Nothing wrote or read them.
- The price behind a position's measures is the `FieldProto.PRICE` entry in `PositionProto.fields` (a `PriceProto`), and the valuation date is the `FieldProto.AS_OF` field. Both are returned only when the query asks for them in `QueryPositionRequestProto.fields`.
- `STALE_PRICE`: the `PRICE` field's `as_of` date is before the position's `AS_OF` date. `NO_PRICE`: no price, so no `PRICE` field.
- Consumers: ui-service's preview page reads the `PRICE` field; ledger-service fills it in Plan LS-131.
- See docs/adr/pnl_contract.md, "Amendment, 21 Dec 2026".
