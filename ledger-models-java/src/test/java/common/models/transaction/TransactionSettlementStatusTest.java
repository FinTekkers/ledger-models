package common.models.transaction;

import fintekkers.models.transaction.SettlementStatusProto;
import fintekkers.models.transaction.TransactionProto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;

import static org.junit.jupiter.api.Assertions.*;

/**
 * LM-644 metric 2: a TransactionProto written before field 17 existed reads
 * settlement_status as UNSPECIFIED and re-serialises to the same bytes. The
 * fixtures are the LM-444 golden bytes, captured long before LM-644.
 * Metric 4 (Java): FEE has direction -1.
 */
class TransactionSettlementStatusTest {

    @ParameterizedTest
    @ValueSource(strings = {"txn_buy_lm444.bin", "txn_sell_lm444.bin", "txn_tips_lm444.bin", "txn_frn_lm444.bin",
            "soma_buy_20261106.bin"})
    void rowWithoutField17ReadsUnspecified(String name) throws IOException {
        byte[] golden = Files.readAllBytes(TransactionGoldenBytesTest.DIR.resolve(name));
        TransactionProto proto = TransactionProto.parseFrom(golden);

        assertEquals(SettlementStatusProto.UNSPECIFIED, proto.getSettlementStatus());
        assertEquals(0, proto.getSettlementStatusValue());
        assertTrue(proto.getUnknownFields().asMap().isEmpty(), "field 17 or another field was not recognised");
        assertArrayEquals(golden, proto.toByteArray(), "unset field 17 must add no bytes");
        for (TransactionProto child : proto.getChildTransactionsList()) {
            assertEquals(SettlementStatusProto.UNSPECIFIED, child.getSettlementStatus());
        }
    }

    @Test
    void feeIsACashPayout() {
        assertEquals(0, BigDecimal.valueOf(-1).compareTo(TransactionType.FEE.getDirectionMultiplier()));
        assertEquals(TransactionType.FEE, TransactionType.valueOf(TransactionType.FEE.getProto().name()));
    }
}
