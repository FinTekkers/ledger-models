"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-644 metric 4 (JS): FEE is a cash payout, direction -1. Parity with Java
 * TransactionSettlementStatusTest, Python test_transaction_type.py and Rust
 * transaction_type_direction_test.rs.
 */
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const transaction_type_1 = require("./transaction_type");
describe('TransactionType.getDirectionMultiplier', () => {
    test('FEE is -1', () => {
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.FEE).getDirectionMultiplier()).toBe(-1);
    });
    test('DEPOSIT is +1 and WITHDRAWAL is -1', () => {
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.DEPOSIT).getDirectionMultiplier()).toBe(1);
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL).getDirectionMultiplier()).toBe(-1);
    });
    test('FEE prints as FEE', () => {
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.FEE).toString()).toBe('FEE');
    });
});
//# sourceMappingURL=transaction_type.test.js.map