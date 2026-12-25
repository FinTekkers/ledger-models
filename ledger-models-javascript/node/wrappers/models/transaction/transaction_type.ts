import { TransactionTypeProto } from "../../../fintekkers/models/transaction/transaction_type_pb";

export class TransactionType {
    proto: TransactionTypeProto;

    constructor(proto: TransactionTypeProto) {
        this.proto = proto;
    }

    static ttEnumMap: Map<number, string>;

    static {
        TransactionType.ttEnumMap = new Map<number, string>();

        Object.keys(TransactionTypeProto).forEach(key => {
            TransactionType.ttEnumMap.set(TransactionTypeProto[key as keyof typeof TransactionTypeProto], key);
        });
    }

    getDirectionMultiplier(): number {
        switch (this.proto) {
            case TransactionTypeProto.BUY:
            case TransactionTypeProto.DEPOSIT:
            case TransactionTypeProto.MATURATION_OFFSET:
            case TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET:
            case TransactionTypeProto.OPTION_ASSIGNMENT: // LM-688: removes a short option
                return 1;
            case TransactionTypeProto.SELL:
            case TransactionTypeProto.WITHDRAWAL:
            case TransactionTypeProto.MATURATION:
            case TransactionTypeProto.PRINCIPAL_PAYDOWN:
            case TransactionTypeProto.FEE:
            case TransactionTypeProto.OPTION_EXERCISE: // LM-688: removes a long option
            // LM-688: -1 is for a long lot. For a short lot the ledger takes the side
            // from the lots it closes (LS-331), so this sign is wrong for a short-lot expiry.
            case TransactionTypeProto.OPTION_EXPIRY:
                return -1;
            case TransactionTypeProto.UNKNOWN:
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
    toString(): string {
        return TransactionType.ttEnumMap.get(this.proto) ?? 'UNKNOWN';
    }
}