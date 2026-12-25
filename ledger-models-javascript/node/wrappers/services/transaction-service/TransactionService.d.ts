import Transaction from '../../models/transaction/transaction';
import type { PositionFilter } from '../../models/position/positionfilter';
import type { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import type { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';
import type { CreateTransactionResponseProto } from '../../../fintekkers/requests/transaction/create_transaction_response_pb';
import type { TransactionOrderByProto } from '../../../fintekkers/requests/transaction/transaction_order_by_pb';
import LinkResolver from '../../util/link-resolver';
declare class TransactionService {
    private client;
    constructor(apiKey?: string);
    validateCreateTransaction(transaction: Transaction): Promise<SummaryProto>;
    createTransaction(transaction: Transaction): Promise<CreateTransactionResponseProto>;
    /**
     * Search transactions. `orderBy` sets QueryTransactionRequestProto.order_by
     * (e.g. TRADE_DATE_NEWEST_FIRST with `maxResults` = N for the latest N);
     * omitted, the field stays unset and the request is today's. See
     * docs/adr/transaction_order_by.md.
     */
    searchTransaction(asOf: LocalTimestampProto, positionFilter: PositionFilter, maxResults?: number, orderBy?: TransactionOrderByProto): Promise<Transaction[]>;
    /**
     * Search transactions and hydrate each Transaction's embedded Security
     * AND Portfolio from link to full entity, with both fetches batched.
     *
     * Pass a shared `linkResolver` to share caching across multiple
     * service-wrapper calls in the same request scope. If omitted, a new
     * resolver is constructed per call.
     *
     * Mutates each returned Transaction.proto's embedded SecurityProto and
     * PortfolioProto in place (link → full). See LinkResolver for cache +
     * dedupe semantics.
     */
    searchWithSecurityAndPortfolio(asOf: LocalTimestampProto, positionFilter: PositionFilter, maxResults?: number, linkResolver?: LinkResolver, orderBy?: TransactionOrderByProto): Promise<Transaction[]>;
}
export { TransactionService };
