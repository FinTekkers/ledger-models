# ADR: Transaction search order (`order_by`)

## Status

Accepted (LM-699). Proto field, comments, wrappers and wire tests only. The
sorting itself lives in ledger-service: **LS-335** honours `order_by` in
Transaction search. Until LS-335 ships, the server ignores the field and
returns today's order.

Additive only: one enum and one field. No existing
`QueryTransactionRequestProto` field changes number, name or meaning, and no
number is reused.

## Context

A client could not ask Transaction search for the latest N transactions. The
request has a `limit` (field 24) but no sort, so `limit = 20` returns 20 rows
in whatever order the server picks. Field 25 held only a TODO comment that
proposed `repeated FieldProto order_by = 25`.

## Decision

| Addition | Why |
| --- | --- |
| `TransactionOrderByProto` (`TRANSACTION_ORDER_BY_UNSET = 0`, `TRADE_DATE_NEWEST_FIRST = 1`, `TRADE_DATE_OLDEST_FIRST = 2`) in `fintekkers/requests/transaction/transaction_order_by.proto` | A closed set every wrapper can type. One file per enum, like the rest of the repo. |
| `QueryTransactionRequestProto.order_by = 25` | Replaces the TODO. 25 was free: it held only a comment. |

The comment on `order_by` in
`ledger-models-protos/fintekkers/requests/transaction/query_transaction_request.proto`
is the spec. It states the sort key (trade date), each direction, the order
when unset, the fixed order for ties, how it works with `limit` and how it
works with paging. This ADR does not restate it.

### One enum field, not a sort builder

- The TODO's `repeated FieldProto order_by` would let a client sort on any
  field and combination of fields. Every one of them would need a server
  index, a tie rule and a test. The need is "latest N by trade date", so the
  enum names exactly the orders the server supports.
- A new order is a new enum value: additive, and a server that doesn't know it
  yet can say so.

### Top-level enum, prefixed names

- The enum sits at package scope (`fintekkers.requests.transaction`), not
  inside the request message. Generated names stay short in every language:
  `TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST` in Java, JS and Python,
  `TransactionOrderByProto::TradeDateNewestFirst` in Rust. Another request in
  the package can reuse it without a breaking move.
- proto3 enum values share their package's scope, so the zero value is
  `TRANSACTION_ORDER_BY_UNSET`, not `UNSET`, and the others carry a
  `TRADE_DATE_` prefix.

### Unset is today's order

- `order_by` is a plain proto3 enum with no `optional` keyword. The zero value
  is never written to the wire, so a request that leaves it unset is
  byte-for-byte the request from before LM-699.
- Unset keeps today's server order. Clients must not rely on that order.

### Ties

Rows with the same trade date come back in a fixed order: the same on every
call and across pages, so paging neither repeats nor skips a row. The
tie-break key (for example the transaction UUID) is the server's choice and is
not named here; LS-335 chooses it.

### Paging

Send the same `order_by` on every page, as `page_token` already asks for the
other request fields (see `docs/adr/query_paging.md`).

## Wrappers

- JS: `TransactionService.searchTransaction(asOf, positionFilter, maxResults,
  orderBy?)` and `searchWithSecurityAndPortfolio(asOf, positionFilter,
  maxResults, linkResolver?, orderBy?)`. The new argument is last, so existing
  positional callers keep working; omitted, the field stays unset.
- Python: `QueryTransactionRequest.create_query_request(fields,
  order_by=None)`. `None` leaves the field unset.
- Java and Rust have no Transaction search helper. Clients use the generated
  `setOrderBy` and `set_order_by`.

## Tests

- Python `ledger-models-python/test/requests/test_transaction_order_by.py`:
  field 25 is a single `order_by` enum with exactly three values; round trip
  with `limit`; golden bytes for a request without `order_by` (captured on
  main at 750d75a0); every other field unchanged; the spec comment; the
  helper with and without `order_by`.
- Round trips: Java `TransactionOrderByTest.java`, Rust
  `tests/transaction_order_by_test.rs`, JS
  `node/wrappers/requests/transaction-order-by.test.ts`.
- JS helper: `node/wrappers/services/transaction_order_by.search.test.ts`
  calls the real `searchTransaction` with a stubbed `client.search`.
- `scripts/checks/wire-diff.py` rule `lm699` allows exactly these additions.

Sorting is server behaviour and cannot be tested in this repo. LS-335 should
cover ties on the same trade date, a second page, and a request with
`order_by` unset.
