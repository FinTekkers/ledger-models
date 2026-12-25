"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TransactionType = void 0;
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
class TransactionType {
    constructor(proto) {
        this.proto = proto;
    }
    getDirectionMultiplier() {
        switch (this.proto) {
            case transaction_type_pb_1.TransactionTypeProto.BUY:
            case transaction_type_pb_1.TransactionTypeProto.DEPOSIT:
            case transaction_type_pb_1.TransactionTypeProto.MATURATION_OFFSET:
            case transaction_type_pb_1.TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET:
            case transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT: // LM-688: removes a short option
                return 1;
            case transaction_type_pb_1.TransactionTypeProto.SELL:
            case transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL:
            case transaction_type_pb_1.TransactionTypeProto.MATURATION:
            case transaction_type_pb_1.TransactionTypeProto.PRINCIPAL_PAYDOWN:
            case transaction_type_pb_1.TransactionTypeProto.FEE:
            case transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE: // LM-688: removes a long option
            // LM-688: -1 is for a long lot. For a short lot the ledger takes the side
            // from the lots it closes (LS-331), so this sign is wrong for a short-lot expiry.
            case transaction_type_pb_1.TransactionTypeProto.OPTION_EXPIRY:
                return -1;
            case transaction_type_pb_1.TransactionTypeProto.UNKNOWN:
                throw new Error('Unknown transaction type: ' + this.toString());
        }
    }
    /**
     * NOTE that this method is not performant and should only be used for debugging purposes,
     * or infrequently. If this is required for a high performance use case, please create a
     * reverse map with the enum ID as the key and the enum desriptor as the value. There is
     * nothing stopping this code from returning a value that does not map exactly to the enum
     * value. E.g. rather than BUY, you could return Buy.
     *
     * @returns TransactionType as a string
     */
    toString() {
        var _a;
        return (_a = TransactionType.ttEnumMap.get(this.proto)) !== null && _a !== void 0 ? _a : 'UNKNOWN';
    }
}
exports.TransactionType = TransactionType;
(() => {
    TransactionType.ttEnumMap = new Map();
    Object.keys(transaction_type_pb_1.TransactionTypeProto).forEach(key => {
        TransactionType.ttEnumMap.set(transaction_type_pb_1.TransactionTypeProto[key], key);
    });
})();
//# sourceMappingURL=transaction_type.js.map