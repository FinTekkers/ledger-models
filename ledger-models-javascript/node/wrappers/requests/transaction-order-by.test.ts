// QueryTransactionRequestProto.order_by = 25 (LM-699): set through the
// generated setter, it survives serialize and parse with `limit`. Parity with
// Java TransactionOrderByTest, Python test_transaction_order_by.py and Rust
// transaction_order_by_test.rs. See docs/adr/transaction_order_by.md.
import { QueryTransactionRequestProto } from '../../fintekkers/requests/transaction/query_transaction_request_pb';
import { TransactionOrderByProto } from '../../fintekkers/requests/transaction/transaction_order_by_pb';

describe('QueryTransactionRequestProto.order_by (LM-699)', () => {
  test('newest first with limit survives serialize and parse', () => {
    const request = new QueryTransactionRequestProto()
      .setOrderBy(TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST)
      .setLimit(10);

    const parsed = QueryTransactionRequestProto.deserializeBinary(request.serializeBinary());

    expect(parsed.getOrderBy()).toBe(TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST);
    expect(parsed.getLimit()).toBe(10);
  });

  test('a request without order_by parses as unset', () => {
    const request = new QueryTransactionRequestProto().setLimit(10);

    const parsed = QueryTransactionRequestProto.deserializeBinary(request.serializeBinary());

    expect(parsed.getOrderBy()).toBe(TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET);
  });

  test('the enum values are the proto numbers', () => {
    expect(TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET).toBe(0);
    expect(TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST).toBe(1);
    expect(TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST).toBe(2);
  });
});
