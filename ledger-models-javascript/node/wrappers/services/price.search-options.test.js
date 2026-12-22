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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-661: PriceService.search's optional limit, dateRange and horizon,
 * checked on the request the in-memory Price server (price_fake_server.ts)
 * receives. With no options, search sends the request recorded from the
 * wrapper before LM-661 in test-fixtures/wire/lm-661-search-no-options.hex,
 * which the Java, Python and Rust suites share.
 *
 * Lives directly under services/: jest.config.js skips tests in
 * services/<name>/ folders (they need live services).
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const price_pb_1 = require("../../fintekkers/models/price/price_pb");
const date_range_pb_1 = require("../../fintekkers/models/util/date_range_pb");
const local_timestamp_pb_1 = require("../../fintekkers/models/util/local_timestamp_pb");
const object_type_pb_1 = require("../../fintekkers/models/util/object_type_pb");
const field_pb_1 = require("../../fintekkers/models/position/field_pb");
const query_price_request_pb_1 = require("../../fintekkers/requests/price/query_price_request_pb");
const positionfilter_1 = require("../models/position/positionfilter");
const uuid_1 = require("../models/utils/uuid");
const serviceaddress_1 = require("../util/serviceaddress");
const PriceService_1 = require("./price-service/PriceService");
const price_fake_server_1 = require("./price_fake_server");
const FIXTURE = path.resolve(__dirname, '../../../../test-fixtures/wire/lm-661-search-no-options.hex');
const NO_OPTIONS = query_price_request_pb_1.QueryPriceRequestProto.deserializeBinary(Uint8Array.from(Buffer.from(fs.readFileSync(FIXTURE, 'utf8').trim(), 'hex')));
const TimeRangeCase = query_price_request_pb_1.QueryPriceRequestProto.TimeRangeCase;
function utc(iso) {
    return new local_timestamp_pb_1.LocalTimestampProto().setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(Date.parse(iso) / 1000).setNanos(0)).setTimeZone('UTC');
}
/** The fixture's inputs. */
const AS_OF = utc('2026-01-02T15:04:05Z');
const filter = () => new positionfilter_1.PositionFilter().addEqualsFilter(field_pb_1.FieldProto.SECURITY_ID, new uuid_1.UUID(uuid_1.UUID.fromString('00000000-0000-0000-0000-000000000661')));
/** An open-start range: end set, start unset. */
function openStart() {
    return new date_range_pb_1.DateRangeProto().setEnd(utc('2026-12-01T00:00:00Z'));
}
function rows(n) {
    return Array.from({ length: n }, (_, i) => new price_pb_1.PriceProto().setUuid(uuid_1.UUID.random().toUUIDProto()).setAsOf(utc(`2026-12-0${i + 1}T17:00:00Z`)));
}
describe('PriceService.search options (LM-661)', () => {
    let fake;
    let service;
    function start(seeded = [], pageSize) {
        return __awaiter(this, void 0, void 0, function* () {
            fake = yield price_fake_server_1.FakePriceServer.start(seeded, pageSize);
            service = new PriceService_1.PriceService(undefined, (0, serviceaddress_1.resolve)(serviceaddress_1.Service.PRICE, { PRICE_SERVICE_HOST: '127.0.0.1', PRICE_SERVICE_PORT: String(fake.port) }));
        });
    }
    afterEach(() => __awaiter(void 0, void 0, void 0, function* () {
        service === null || service === void 0 ? void 0 : service.close();
        yield (fake === null || fake === void 0 ? void 0 : fake.stop());
    }));
    test.each([
        ['no options argument', undefined, false],
        ['undefined', undefined, true],
        ['{}', {}, true],
    ])('%s sends the recorded request', (_name, options, pass) => __awaiter(void 0, void 0, void 0, function* () {
        yield start();
        if (pass)
            yield service.search(AS_OF, filter(), [], options);
        else
            yield service.search(AS_OF, filter(), []);
        expect(fake.requests).toHaveLength(1);
        expect(fake.requests[0].toObject()).toEqual(NO_OPTIONS.toObject());
    }));
    test('limit only sets limit and no time range', () => __awaiter(void 0, void 0, void 0, function* () {
        yield start();
        yield service.search(AS_OF, filter(), [], { limit: 10 });
        const request = fake.requests[0];
        expect(request.getLimit()).toBe(10);
        expect(request.getTimeRangeCase()).toBe(TimeRangeCase.TIME_RANGE_NOT_SET);
        expect(request.hasDateRange()).toBe(false);
        expect(request.hasHorizon()).toBe(false);
        // Everything else is the recorded request.
        expect(request.cloneMessage().setLimit(0).toObject()).toEqual(NO_OPTIONS.toObject());
    }));
    test('an open-start dateRange only sets date_range with no start, and no limit', () => __awaiter(void 0, void 0, void 0, function* () {
        yield start();
        const range = openStart();
        const before = range.toObject();
        yield service.search(AS_OF, filter(), [], { dateRange: range });
        const request = fake.requests[0];
        expect(request.getTimeRangeCase()).toBe(TimeRangeCase.DATE_RANGE);
        expect(request.getLimit()).toBe(0);
        const sent = request.getDateRange();
        expect(sent.hasStart()).toBe(false);
        expect(sent.getEnd().toObject()).toEqual(range.getEnd().toObject());
        expect(sent.getObjectType()).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_DATE_RANGE);
        // The caller's range is copied, not stamped in place.
        expect(range.toObject()).toEqual(before);
        const rest = request.cloneMessage();
        rest.clearDateRange();
        expect(rest.toObject()).toEqual(NO_OPTIONS.toObject());
    }));
    test('horizon PRICE_HORIZON_MAX only sets horizon, no date_range and no limit', () => __awaiter(void 0, void 0, void 0, function* () {
        yield start();
        yield service.search(AS_OF, filter(), [], { horizon: query_price_request_pb_1.PriceHorizonProto.PRICE_HORIZON_MAX });
        const request = fake.requests[0];
        expect(request.getTimeRangeCase()).toBe(TimeRangeCase.HORIZON);
        expect(request.getHorizon()).toBe(query_price_request_pb_1.PriceHorizonProto.PRICE_HORIZON_MAX);
        expect(request.hasDateRange()).toBe(false);
        expect(request.getLimit()).toBe(0);
        const rest = request.cloneMessage();
        rest.clearHorizon();
        expect(rest.toObject()).toEqual(NO_OPTIONS.toObject());
    }));
    test.each([
        ['with limit', { limit: 2 }],
        ['without limit', undefined],
    ])('%s: one request, next_page_token not followed, no row trimmed', (_name, options) => __awaiter(void 0, void 0, void 0, function* () {
        yield start(rows(5), 3);
        const prices = yield service.search(AS_OF, filter(), [], options);
        expect(fake.requests).toHaveLength(1);
        expect(fake.requests[0].getPageToken()).toBe('');
        // The stub ignores limit and sends 3 rows: all 3 come back.
        expect(prices).toHaveLength(3);
    }));
    test.each([
        ['dateRange and horizon', { dateRange: openStart(), horizon: query_price_request_pb_1.PriceHorizonProto.PRICE_HORIZON_MAX }],
        ['limit 0', { limit: 0 }],
        ['limit -1', { limit: -1 }],
        ['limit 1.5', { limit: 1.5 }],
    ])('%s rejects with INVALID_ARGUMENT and sends nothing', (_name, options) => __awaiter(void 0, void 0, void 0, function* () {
        yield start();
        const failure = service.search(AS_OF, filter(), [], options);
        yield expect(failure).rejects.toBeInstanceOf(PriceService_1.PriceSearchError);
        yield expect(failure).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
        expect(fake.requests).toHaveLength(0);
    }));
});
//# sourceMappingURL=price.search-options.test.js.map