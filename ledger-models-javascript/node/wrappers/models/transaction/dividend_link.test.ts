/**
 * LM-676 metric 4: TransactionProto.dividend_id = 31 round-trips, unset reads
 * as absent, and a transaction from before LM-676 decodes unchanged. Parity
 * with Java TransactionRoundTripTest, Python test_lm676_link_and_excluded.py
 * and Rust lm676_dividend_link_test.rs.
 */
import * as fs from 'fs';
import * as path from 'path';
import { SettlementStatusProto } from '../../../fintekkers/models/transaction/settlement_status_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { UUID } from '../utils/uuid';

const PRE_CHANGE = JSON.parse(fs.readFileSync(path.resolve(
    __dirname, '../../../../../ledger-models-protos/fixtures/lm676_pre_change_payloads.json'), 'utf-8'));
const DIVIDEND = '00000000-0000-4000-8000-000000000676';

test('dividend_id round-trips', () => {
    const original = new TransactionProto()
        .setTransactionType(TransactionTypeProto.DEPOSIT)
        .setSettlementStatus(SettlementStatusProto.PENDING)
        .setDividendId(new UUID(UUID.fromString(DIVIDEND)).toUUIDProto());
    const parsed = TransactionProto.deserializeBinary(original.serializeBinary());
    expect(parsed.toObject()).toEqual(original.toObject());
    expect(parsed.hasDividendId()).toBe(true);
    expect(UUID.fromU8Array(parsed.getDividendId()!.getRawUuid_asU8()).toString()).toBe(DIVIDEND);
});

test('an unset dividend_id reads as absent', () => {
    const proto = new TransactionProto().setTransactionType(TransactionTypeProto.DEPOSIT);
    const parsed = TransactionProto.deserializeBinary(proto.serializeBinary());
    expect(parsed.hasDividendId()).toBe(false);
    expect(parsed.getDividendId()).toBeUndefined();
});

test('a transaction from before LM-676 decodes unchanged', () => {
    const c = PRE_CHANGE.transaction;
    const parsed = TransactionProto.deserializeBinary(new Uint8Array(Buffer.from(c.hex, 'hex')));
    expect(parsed.hasDividendId()).toBe(false);
    expect(UUID.fromU8Array(parsed.getUuid()!.getRawUuid_asU8()).toString()).toBe(c.uuid);
    expect(parsed.getTransactionType()).toBe(TransactionTypeProto[c.transaction_type as keyof typeof TransactionTypeProto]);
    expect(parsed.getSettlementStatus()).toBe(SettlementStatusProto[c.settlement_status as keyof typeof SettlementStatusProto]);
    expect(Buffer.from(parsed.serializeBinary()).toString('hex')).toBe(c.hex);
});
