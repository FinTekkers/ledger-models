/**
 * LM-699: TransactionService.searchTransaction's optional orderBy, checked on
 * the request a stubbed client.search receives. Without orderBy, the request
 * is the one the helper sent before LM-699.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
import { EventEmitter } from 'events';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { FieldProto } from '../../fintekkers/models/position/field_pb';
import { LocalTimestampProto } from '../../fintekkers/models/util/local_timestamp_pb';
import type { QueryTransactionRequestProto } from '../../fintekkers/requests/transaction/query_transaction_request_pb';
import { TransactionOrderByProto } from '../../fintekkers/requests/transaction/transaction_order_by_pb';
import { PositionFilter } from '../models/position/positionfilter';
import LinkResolver from '../util/link-resolver';
import { TransactionService } from './transaction-service/TransactionService';

// searchTransaction(AS_OF, filter(), 10) serialized by the helper on main
// (b3d35ac2), before LM-699 added orderBy.
const BEFORE_HEX =
  '08820112021801b2012d080a12021801aa0124083c321d4665646572616c205265736572766520534f4d4120486f6c64696e6773'
  + 'a00101ba011a0a060880fdb1ca061210416d65726963612f4e65775f596f726bc0010a';

// Field 25's tag on the wire: (25 << 3) | varint = 200, as a varint.
const ORDER_BY_TAG = 'c801';

const AS_OF = new LocalTimestampProto()
  .setTimestamp(new Timestamp().setSeconds(1766620800).setNanos(0))
  .setTimeZone('America/New_York');
const filter = (): PositionFilter =>
  new PositionFilter().addEqualsFilter(FieldProto.PORTFOLIO_NAME, 'Federal Reserve SOMA Holdings');

/** A TransactionService whose client.search records the request and ends an empty stream. */
function stubbed(): { service: TransactionService; requests: QueryTransactionRequestProto[] } {
  const service = new TransactionService();
  const requests: QueryTransactionRequestProto[] = [];
  (service as any).client = {
    search: (request: QueryTransactionRequestProto) => {
      requests.push(request);
      const stream = new EventEmitter();
      setImmediate(() => stream.emit('end'));
      return stream;
    },
  };
  return { service, requests };
}

const hex = (request: QueryTransactionRequestProto): string => Buffer.from(request.serializeBinary()).toString('hex');

describe('TransactionService.searchTransaction orderBy (LM-699)', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('sends order_by and limit when orderBy is given', async () => {
    const { service, requests } = stubbed();

    await service.searchTransaction(AS_OF, filter(), 10, TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST);

    expect(requests).toHaveLength(1);
    expect(requests[0].getOrderBy()).toBe(TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST);
    expect(requests[0].getLimit()).toBe(10);
    expect(hex(requests[0])).toBe(BEFORE_HEX + ORDER_BY_TAG + '01');
  });

  test('without orderBy, order_by is unset and the request is the one from before', async () => {
    const { service, requests } = stubbed();

    await service.searchTransaction(AS_OF, filter(), 10);
    await service.searchTransaction(AS_OF, filter(), 10, undefined);

    expect(requests).toHaveLength(2);
    for (const request of requests) {
      expect(request.getOrderBy()).toBe(TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET);
      expect(hex(request)).toBe(BEFORE_HEX);
      expect(hex(request)).not.toContain(ORDER_BY_TAG);
    }
  });

  test('searchWithSecurityAndPortfolio passes orderBy through', async () => {
    const { service, requests } = stubbed();

    await service.searchWithSecurityAndPortfolio(
      AS_OF, filter(), 10, new LinkResolver({ securityClient: {} as any, portfolioClient: {} as any }),
      TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST,
    );

    expect(requests).toHaveLength(1);
    expect(requests[0].getOrderBy()).toBe(TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST);
  });
});
