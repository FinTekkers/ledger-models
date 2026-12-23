"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-676 metric 4: TransactionProto.dividend_id = 31 round-trips, unset reads
 * as absent, and a transaction from before LM-676 decodes unchanged. Parity
 * with Java TransactionRoundTripTest, Python test_lm676_link_and_excluded.py
 * and Rust lm676_dividend_link_test.rs.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const settlement_status_pb_1 = require("../../../fintekkers/models/transaction/settlement_status_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const uuid_1 = require("../utils/uuid");
const PRE_CHANGE = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../../ledger-models-protos/fixtures/lm676_pre_change_payloads.json'), 'utf-8'));
const DIVIDEND = '00000000-0000-4000-8000-000000000676';
test('dividend_id round-trips', () => {
    const original = new transaction_pb_1.TransactionProto()
        .setTransactionType(transaction_type_pb_1.TransactionTypeProto.DEPOSIT)
        .setSettlementStatus(settlement_status_pb_1.SettlementStatusProto.PENDING)
        .setDividendId(new uuid_1.UUID(uuid_1.UUID.fromString(DIVIDEND)).toUUIDProto());
    const parsed = transaction_pb_1.TransactionProto.deserializeBinary(original.serializeBinary());
    expect(parsed.toObject()).toEqual(original.toObject());
    expect(parsed.hasDividendId()).toBe(true);
    expect(uuid_1.UUID.fromU8Array(parsed.getDividendId().getRawUuid_asU8()).toString()).toBe(DIVIDEND);
});
test('an unset dividend_id reads as absent', () => {
    const proto = new transaction_pb_1.TransactionProto().setTransactionType(transaction_type_pb_1.TransactionTypeProto.DEPOSIT);
    const parsed = transaction_pb_1.TransactionProto.deserializeBinary(proto.serializeBinary());
    expect(parsed.hasDividendId()).toBe(false);
    expect(parsed.getDividendId()).toBeUndefined();
});
test('a transaction from before LM-676 decodes unchanged', () => {
    const c = PRE_CHANGE.transaction;
    const parsed = transaction_pb_1.TransactionProto.deserializeBinary(new Uint8Array(Buffer.from(c.hex, 'hex')));
    expect(parsed.hasDividendId()).toBe(false);
    expect(uuid_1.UUID.fromU8Array(parsed.getUuid().getRawUuid_asU8()).toString()).toBe(c.uuid);
    expect(parsed.getTransactionType()).toBe(transaction_type_pb_1.TransactionTypeProto[c.transaction_type]);
    expect(parsed.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto[c.settlement_status]);
    expect(Buffer.from(parsed.serializeBinary()).toString('hex')).toBe(c.hex);
});
//# sourceMappingURL=dividend_link.test.js.map