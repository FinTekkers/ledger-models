"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// QueryTransactionRequestProto.order_by = 25 (LM-699): set through the
// generated setter, it survives serialize and parse with `limit`. Parity with
// Java TransactionOrderByTest, Python test_transaction_order_by.py and Rust
// transaction_order_by_test.rs. See docs/adr/transaction_order_by.md.
const query_transaction_request_pb_1 = require("../../fintekkers/requests/transaction/query_transaction_request_pb");
const transaction_order_by_pb_1 = require("../../fintekkers/requests/transaction/transaction_order_by_pb");
describe('QueryTransactionRequestProto.order_by (LM-699)', () => {
    test('newest first with limit survives serialize and parse', () => {
        const request = new query_transaction_request_pb_1.QueryTransactionRequestProto()
            .setOrderBy(transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST)
            .setLimit(10);
        const parsed = query_transaction_request_pb_1.QueryTransactionRequestProto.deserializeBinary(request.serializeBinary());
        expect(parsed.getOrderBy()).toBe(transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST);
        expect(parsed.getLimit()).toBe(10);
    });
    test('a request without order_by parses as unset', () => {
        const request = new query_transaction_request_pb_1.QueryTransactionRequestProto().setLimit(10);
        const parsed = query_transaction_request_pb_1.QueryTransactionRequestProto.deserializeBinary(request.serializeBinary());
        expect(parsed.getOrderBy()).toBe(transaction_order_by_pb_1.TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET);
    });
    test('the enum values are the proto numbers', () => {
        expect(transaction_order_by_pb_1.TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET).toBe(0);
        expect(transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST).toBe(1);
        expect(transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST).toBe(2);
    });
});
//# sourceMappingURL=transaction-order-by.test.js.map