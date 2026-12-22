/**
 * LM-644 metric 4 (JS): FEE is a cash payout, direction -1. Parity with Java
 * TransactionSettlementStatusTest, Python test_transaction_type.py and Rust
 * transaction_type_direction_test.rs.
 */
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { TransactionType } from './transaction_type';

describe('TransactionType.getDirectionMultiplier', () => {
    test('FEE is -1', () => {
        expect(new TransactionType(TransactionTypeProto.FEE).getDirectionMultiplier()).toBe(-1);
    });

    test('DEPOSIT is +1 and WITHDRAWAL is -1', () => {
        expect(new TransactionType(TransactionTypeProto.DEPOSIT).getDirectionMultiplier()).toBe(1);
        expect(new TransactionType(TransactionTypeProto.WITHDRAWAL).getDirectionMultiplier()).toBe(-1);
    });

    test('FEE prints as FEE', () => {
        expect(new TransactionType(TransactionTypeProto.FEE).toString()).toBe('FEE');
    });
});
