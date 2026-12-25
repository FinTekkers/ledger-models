package common.requests;

import com.google.protobuf.InvalidProtocolBufferException;
import fintekkers.requests.transaction.QueryTransactionRequestProto;
import fintekkers.requests.transaction.TransactionOrderByProto;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * QueryTransactionRequestProto.order_by = 25 (LM-699): set through the generated
 * setter, it survives serialize and parse with {@code limit}. Parity with Python
 * test_transaction_order_by.py, Rust transaction_order_by_test.rs and JS
 * transaction-order-by.test.ts. See docs/adr/transaction_order_by.md.
 */
class TransactionOrderByTest {

    @Test
    void newestFirstWithLimitRoundTrips() throws InvalidProtocolBufferException {
        QueryTransactionRequestProto request = QueryTransactionRequestProto.newBuilder()
                .setOrderBy(TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST)
                .setLimit(10)
                .build();

        QueryTransactionRequestProto parsed = QueryTransactionRequestProto.parseFrom(request.toByteArray());

        assertEquals(TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST, parsed.getOrderBy());
        assertEquals(10, parsed.getLimit());
    }

    @Test
    void aRequestWithoutOrderByParsesAsUnset() throws InvalidProtocolBufferException {
        QueryTransactionRequestProto request = QueryTransactionRequestProto.newBuilder().setLimit(10).build();

        QueryTransactionRequestProto parsed = QueryTransactionRequestProto.parseFrom(request.toByteArray());

        assertEquals(TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET, parsed.getOrderBy());
        assertEquals(0, parsed.getOrderByValue());
    }

    @Test
    void theEnumValuesAreTheProtoNumbers() {
        assertEquals(0, TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET.getNumber());
        assertEquals(1, TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST.getNumber());
        assertEquals(2, TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST.getNumber());
    }
}
