"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-699: TransactionService.searchTransaction's optional orderBy, checked on
 * the request a stubbed client.search receives. Without orderBy, the request
 * is the one the helper sent before LM-699.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
const events_1 = require("events");
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const field_pb_1 = require("../../fintekkers/models/position/field_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const transaction_order_by_pb_1 = require("../../fintekkers/requests/transaction/transaction_order_by_pb");
const positionfilter_1 = require("../models/position/positionfilter");
const link_resolver_1 = __importDefault(require("../util/link-resolver"));
const TransactionService_1 = require("./transaction-service/TransactionService");
// searchTransaction(AS_OF, filter(), 10) serialized by the helper on main
// (b3d35ac2), before LM-699 added orderBy.
const BEFORE_HEX = '08820112021801b2012d080a12021801aa0124083c321d4665646572616c205265736572766520534f4d4120486f6c64696e6773'
    + 'a00101ba011a0a060880fdb1ca061210416d65726963612f4e65775f596f726bc0010a';
// Field 25's tag on the wire: (25 << 3) | varint = 200, as a varint.
const ORDER_BY_TAG = 'c801';
const AS_OF = new local_timestamp_pb_1.LocalTimestampProto()
    .setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(1766620800).setNanos(0))
    .setTimeZone('America/New_York');
const filter = () => new positionfilter_1.PositionFilter().addEqualsFilter(field_pb_1.FieldProto.PORTFOLIO_NAME, 'Federal Reserve SOMA Holdings');
/** A TransactionService whose client.search records the request and ends an empty stream. */
function stubbed() {
    const service = new TransactionService_1.TransactionService();
    const requests = [];
    service.client = {
        search: (request) => {
            requests.push(request);
            const stream = new events_1.EventEmitter();
            setImmediate(() => stream.emit('end'));
            return stream;
        },
    };
    return { service, requests };
}
const hex = (request) => Buffer.from(request.serializeBinary()).toString('hex');
describe('TransactionService.searchTransaction orderBy (LM-699)', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });
    test('sends order_by and limit when orderBy is given', () => __awaiter(void 0, void 0, void 0, function* () {
        const { service, requests } = stubbed();
        yield service.searchTransaction(AS_OF, filter(), 10, transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST);
        expect(requests).toHaveLength(1);
        expect(requests[0].getOrderBy()).toBe(transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_NEWEST_FIRST);
        expect(requests[0].getLimit()).toBe(10);
        expect(hex(requests[0])).toBe(BEFORE_HEX + ORDER_BY_TAG + '01');
    }));
    test('without orderBy, order_by is unset and the request is the one from before', () => __awaiter(void 0, void 0, void 0, function* () {
        const { service, requests } = stubbed();
        yield service.searchTransaction(AS_OF, filter(), 10);
        yield service.searchTransaction(AS_OF, filter(), 10, undefined);
        expect(requests).toHaveLength(2);
        for (const request of requests) {
            expect(request.getOrderBy()).toBe(transaction_order_by_pb_1.TransactionOrderByProto.TRANSACTION_ORDER_BY_UNSET);
            expect(hex(request)).toBe(BEFORE_HEX);
            expect(hex(request)).not.toContain(ORDER_BY_TAG);
        }
    }));
    test('searchWithSecurityAndPortfolio passes orderBy through', () => __awaiter(void 0, void 0, void 0, function* () {
        const { service, requests } = stubbed();
        yield service.searchWithSecurityAndPortfolio(AS_OF, filter(), 10, new link_resolver_1.default({ securityClient: {}, portfolioClient: {} }), transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST);
        expect(requests).toHaveLength(1);
        expect(requests[0].getOrderBy()).toBe(transaction_order_by_pb_1.TransactionOrderByProto.TRADE_DATE_OLDEST_FIRST);
    }));
});
//# sourceMappingURL=transaction_order_by.search.test.js.map