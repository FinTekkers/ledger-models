import { promisify } from 'util';

// Models
import Transaction from '../../models/transaction/transaction';
import type { PositionFilter } from '../../models/position/positionfilter';
import type { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import type { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';

// Model Utils

// Requests & Services
import { TransactionClient } from '../../../fintekkers/services/transaction-service/transaction_service_grpc_pb';
import { CreateTransactionRequestProto } from '../../../fintekkers/requests/transaction/create_transaction_request_pb';
import type { CreateTransactionResponseProto } from '../../../fintekkers/requests/transaction/create_transaction_response_pb';
import { QueryTransactionRequestProto } from '../../../fintekkers/requests/transaction/query_transaction_request_pb';
import type { QueryTransactionResponseProto } from '../../../fintekkers/requests/transaction/query_transaction_response_pb';
import type { TransactionOrderByProto } from '../../../fintekkers/requests/transaction/transaction_order_by_pb';
import EnvConfig from '../../models/utils/requestcontext';
import { Service } from '../../util/serviceaddress';
import LinkResolver from '../../util/link-resolver';
import * as LinkCacheModule from '../../util/link-cache';
import { UUID } from '../../models/utils/uuid';
import { ZonedDateTime } from '../../models/utils/datetime';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { stamp } from '../../util/object-types';


class TransactionService {
  private client: TransactionClient;

  constructor(apiKey?: string) {
    if (apiKey) {
      const { credentials, interceptors } = EnvConfig.getAuthenticatedClientOptions(apiKey, Service.TRANSACTION);
      this.client = new TransactionClient(EnvConfig.urlFor(Service.TRANSACTION), credentials, { interceptors });
    } else {
      this.client = new TransactionClient(EnvConfig.urlFor(Service.TRANSACTION), EnvConfig.credentialsFor(Service.TRANSACTION));
    }
  }

  async validateCreateTransaction(transaction: Transaction): Promise<SummaryProto> {
    const createRequest = new CreateTransactionRequestProto();
    stamp(createRequest, ObjectTypeProto.OBJECT_TYPE_CREATE_TRANSACTION_REQUEST);
    createRequest.setCreateTransactionInput(transaction.proto);

    const validateCreateOrUpdateAsync = promisify(this.client.validateCreateOrUpdate.bind(this.client));
    const response = await validateCreateOrUpdateAsync(createRequest) as SummaryProto;
    return response;
  }

  async createTransaction(transaction: Transaction): Promise<CreateTransactionResponseProto> {
    const createRequest = new CreateTransactionRequestProto();
    stamp(createRequest, ObjectTypeProto.OBJECT_TYPE_CREATE_TRANSACTION_REQUEST);
    createRequest.setCreateTransactionInput(transaction.proto);

    const createTransactionAsync = promisify(this.client.createOrUpdate.bind(this.client));
    const response = await createTransactionAsync(createRequest) as CreateTransactionResponseProto;
    // Write-through to LinkCache. transactionResponse is a singular field.
    const persisted = response.getTransactionResponse();
    if (persisted) {
      const uuidProto = persisted.getUuid();
      const asOfProto = persisted.getAsOf();
      if (uuidProto && asOfProto) {
        const uuidKey = UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
        LinkCacheModule.TRANSACTION.put(uuidKey, persisted, new ZonedDateTime(asOfProto));
      }
    }
    return response;
  }

  /**
   * Search transactions. `orderBy` sets QueryTransactionRequestProto.order_by
   * (e.g. TRADE_DATE_NEWEST_FIRST with `maxResults` = N for the latest N);
   * omitted, the field stays unset and the request is today's. See
   * docs/adr/transaction_order_by.md.
   */
  searchTransaction(asOf: LocalTimestampProto, positionFilter: PositionFilter, maxResults: number = 100,
    orderBy?: TransactionOrderByProto): Promise<Transaction[]> {
    const searchRequest = new QueryTransactionRequestProto();
    stamp(searchRequest, ObjectTypeProto.OBJECT_TYPE_QUERY_TRANSACTION_REQUEST);
    searchRequest.setAsOf(asOf);

    searchRequest.setSearchTransactionInput(positionFilter.toProto());
    searchRequest.setLimit(maxResults);
    if (orderBy !== undefined) {
      searchRequest.setOrderBy(orderBy);
    }

    const tmpClient = this.client;

    async function processStreamSynchronously(): Promise<Transaction[]> {
      const stream2 = tmpClient.search(searchRequest);
      var results: Transaction[] = [];

      return new Promise<Transaction[]>((resolve, reject) => {
        stream2.on('data', (response: QueryTransactionResponseProto) => {
          response.getTransactionResponseList().forEach((transaction) => {
            const txn: Transaction = new Transaction(transaction);
            results.push(txn);
          })
        });

        stream2.on('end', () => {
          console.log("Stream ended with ", results.length);
          resolve(results);
        });

        stream2.on('error', (err) => {
          console.error('Error in the stream:', err);
          reject(err);
        });
      });
    }

    return processStreamSynchronously();
  }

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
  async searchWithSecurityAndPortfolio(
    asOf: LocalTimestampProto,
    positionFilter: PositionFilter,
    maxResults: number = 100,
    linkResolver?: LinkResolver,
    orderBy?: TransactionOrderByProto,
  ): Promise<Transaction[]> {
    const txns = await this.searchTransaction(asOf, positionFilter, maxResults, orderBy);
    const resolver = linkResolver ?? new LinkResolver();
    // Run both resolves in parallel — they hit different services.
    await Promise.all([
      resolver.resolveSecurities(txns),
      resolver.resolvePortfolios(txns),
    ]);
    return txns;
  }
}

export { TransactionService };