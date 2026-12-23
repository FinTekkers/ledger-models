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
 * LM-591: Dividend, Split and the corporate-action requests round-trip
 * unchanged, from the shared golden cases. Parity with Java
 * CorporateActionRoundTripTest, Python test_corporate_action.py and Rust
 * corporate_action_roundtrip_test.rs.
 *
 * Cases live in ledger-models-protos/fixtures/corporate_action_golden_cases.json.
 * Tolerance is zero: decimals by canonical string with scale kept, dates by
 * day, as_of by seconds, nanos and time zone; unset stays unset.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const dividend_pb_1 = require("../../../fintekkers/models/security/corporate_action/dividend_pb");
const split_pb_1 = require("../../../fintekkers/models/security/corporate_action/split_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const object_type_pb_1 = require("../../../fintekkers/models/util/object_type_pb");
const create_corporate_actions_request_pb_1 = require("../../../fintekkers/requests/security/create_corporate_actions_request_pb");
const create_corporate_actions_response_pb_1 = require("../../../fintekkers/requests/security/create_corporate_actions_response_pb");
const query_corporate_actions_request_pb_1 = require("../../../fintekkers/requests/security/query_corporate_actions_request_pb");
const query_corporate_actions_response_pb_1 = require("../../../fintekkers/requests/security/query_corporate_actions_response_pb");
const error_pb_1 = require("../../../fintekkers/requests/util/errors/error_pb");
const message_pb_1 = require("../../../fintekkers/requests/util/errors/message_pb");
const summary_pb_1 = require("../../../fintekkers/requests/util/errors/summary_pb");
const operation_pb_1 = require("../../../fintekkers/requests/util/operation_pb");
const object_types_1 = require("../../util/object-types");
const errors_1 = require("../errors");
const date_1 = require("../utils/date");
const datetime_1 = require("../utils/datetime");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const corporate_action_1 = require("./corporate_action");
const FIXTURE = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../../ledger-models-protos/fixtures/corporate_action_golden_cases.json'), 'utf-8'));
const uuidOf = (nameOrId) => { var _a; return new uuid_1.UUID(uuid_1.UUID.fromString((_a = FIXTURE.securities[nameOrId]) !== null && _a !== void 0 ? _a : nameOrId)); };
function localDate(text) {
    const [year, month, day] = text.split('-').map(Number);
    return new date_1.LocalDate(new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day));
}
const asOf = (spec) => new local_timestamp_pb_1.LocalTimestampProto()
    .setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(spec.seconds).setNanos(spec.nanos))
    .setTimeZone(spec.time_zone);
const currency = (name) => new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuidOf(name).toUUIDProto());
function dividend(name) {
    const c = FIXTURE.dividends[name];
    return corporate_action_1.Dividend.create({
        securityId: uuidOf(c.security_id),
        exDate: localDate(c.ex_date),
        amount: (0, decimal_1.parseDecimalString)(c.amount),
        settlementCurrency: currency(c.settlement_currency),
        dividendType: dividend_pb_1.DividendTypeProto[c.dividend_type],
        asOf: new datetime_1.ZonedDateTime(asOf(c.as_of)),
        payDate: c.pay_date == null ? undefined : localDate(c.pay_date),
        recordDate: c.record_date == null ? undefined : localDate(c.record_date),
        uuid: new uuid_1.UUID(uuid_1.UUID.fromString(c.uuid)),
    });
}
function split(name) {
    const c = FIXTURE.splits[name];
    return corporate_action_1.Split.create({
        securityId: uuidOf(c.security_id),
        exDate: localDate(c.ex_date),
        fromQuantity: (0, decimal_1.parseDecimalString)(c.from_quantity),
        toQuantity: (0, decimal_1.parseDecimalString)(c.to_quantity),
        asOf: new datetime_1.ZonedDateTime(asOf(c.as_of)),
        cashInLieu: c.cash_in_lieu == null ? undefined : (0, decimal_1.parseDecimalString)(c.cash_in_lieu),
        uuid: new uuid_1.UUID(uuid_1.UUID.fromString(c.uuid)),
    });
}
const dividends = (names) => names.map((n) => dividend(n).toProto());
const splits = (names) => names.map((n) => split(n).toProto());
function createRequest() {
    const c = FIXTURE.create_request;
    return (0, object_types_1.stampOwn)(new create_corporate_actions_request_pb_1.CreateCorporateActionsRequestProto()
        .setOperationType(operation_pb_1.RequestOperationTypeProto[c.operation_type])
        .setDividendsList(dividends(c.dividends))
        .setSplitsList(splits(c.splits))
        .setAsOf(asOf(c.as_of)));
}
function createResponse() {
    const c = FIXTURE.create_response;
    return (0, object_types_1.stampOwn)(new create_corporate_actions_response_pb_1.CreateCorporateActionsResponseProto()
        .setCorporateActionsRequest(createRequest())
        .setDividendsList(dividends(c.dividends))
        .setSplitsList(splits(c.splits))
        .setErrorsOrWarnings(new summary_pb_1.SummaryProto().setWarningsList([new error_pb_1.WarningProto()
            .setCode(error_pb_1.ErrorCode.WARNING)
            .setDetail(new message_pb_1.Message().setMessageForUser(c.warning))])));
}
function queryRequest() {
    const c = FIXTURE.query_request;
    return (0, object_types_1.stampOwn)(new query_corporate_actions_request_pb_1.QueryCorporateActionsRequestProto()
        .setSecurityIdsList(c.security_ids.map((s) => uuidOf(s).toUUIDProto()))
        .setExDateFrom(localDate(c.ex_date_from).toProto())
        .setExDateTo(localDate(c.ex_date_to).toProto())
        .setAsOf(asOf(c.as_of))
        .setLimit(c.limit)
        .setPageToken(c.page_token));
}
function queryResponse() {
    const c = FIXTURE.query_response;
    return (0, object_types_1.stampOwn)(new query_corporate_actions_response_pb_1.QueryCorporateActionsResponseProto()
        .setQueryRequest(queryRequest())
        .setDividendsList(dividends(c.dividends))
        .setSplitsList(splits(c.splits))
        .setNextPageToken(c.next_page_token));
}
function expectAsOf(ts, spec) {
    var _a, _b;
    expect((_a = ts === null || ts === void 0 ? void 0 : ts.getTimestamp()) === null || _a === void 0 ? void 0 : _a.getSeconds()).toBe(spec.seconds);
    expect((_b = ts === null || ts === void 0 ? void 0 : ts.getTimestamp()) === null || _b === void 0 ? void 0 : _b.getNanos()).toBe(spec.nanos);
    expect(ts === null || ts === void 0 ? void 0 : ts.getTimeZone()).toBe(spec.time_zone);
}
const dateText = (d) => {
    const p = d === null || d === void 0 ? void 0 : d.toProto();
    return p ? `${p.getYear()}-${String(p.getMonth()).padStart(2, '0')}-${String(p.getDay()).padStart(2, '0')}` : null;
};
function expectDividend(p, name) {
    var _a, _b;
    const c = FIXTURE.dividends[name];
    const w = new corporate_action_1.Dividend(p);
    expect((0, object_types_1.readType)(p)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_DIVIDEND);
    expect((0, object_types_1.readVersion)(p)).toEqual(object_types_1.SCHEMA_VERSION);
    expect((_a = w.getUuid()) === null || _a === void 0 ? void 0 : _a.toString()).toBe(c.uuid);
    expectAsOf(p.getAsOf(), c.as_of);
    expect((_b = w.getAsOf()) === null || _b === void 0 ? void 0 : _b.getNanoSeconds()).toBe(c.as_of.nanos);
    expect(w.getSecurityId().toString()).toBe(uuidOf(c.security_id).toString());
    expect(dateText(w.getExDate())).toBe(c.ex_date);
    expect(dateText(w.getRecordDate())).toBe(c.record_date);
    expect(dateText(w.getPayDate())).toBe(c.pay_date);
    expect(p.hasPayDate()).toBe(c.pay_date != null);
    expect(p.hasRecordDate()).toBe(c.record_date != null);
    expect((0, decimal_1.toCanonicalString)(w.getAmount())).toBe(c.amount);
    expect(w.getSettlementCurrency().toObject()).toEqual(currency(c.settlement_currency).toObject());
    expect(w.getDividendType()).toBe(dividend_pb_1.DividendTypeProto[c.dividend_type]);
}
function expectSplit(p, name) {
    var _a;
    const c = FIXTURE.splits[name];
    const w = new corporate_action_1.Split(p);
    expect((0, object_types_1.readType)(p)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_SPLIT);
    expect((0, object_types_1.readVersion)(p)).toEqual(object_types_1.SCHEMA_VERSION);
    expect((_a = w.getUuid()) === null || _a === void 0 ? void 0 : _a.toString()).toBe(c.uuid);
    expectAsOf(p.getAsOf(), c.as_of);
    expect(w.getSecurityId().toString()).toBe(uuidOf(c.security_id).toString());
    expect(dateText(w.getExDate())).toBe(c.ex_date);
    expect((0, decimal_1.toCanonicalString)(w.getFromQuantity())).toBe(c.from_quantity);
    expect((0, decimal_1.toCanonicalString)(w.getToQuantity())).toBe(c.to_quantity);
    expect(p.hasCashInLieu()).toBe(c.cash_in_lieu != null);
    const cash = w.getCashInLieu();
    expect(cash === undefined ? null : (0, decimal_1.toCanonicalString)(cash)).toBe(c.cash_in_lieu);
}
const bytesOf = (m) => Buffer.from(m.serializeBinary()).toString('hex');
describe('LM-591 Dividend round-trip', () => {
    test.each(Object.keys(FIXTURE.dividends))('%s', (name) => {
        const original = dividend(name).toProto();
        const parsed = dividend_pb_1.DividendProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(bytesOf(parsed)).toBe(bytesOf(original));
        expectDividend(parsed, name);
    });
    test('a SPECIAL dividend with pay_date unset reads as undefined', () => {
        const parsed = new corporate_action_1.Dividend(dividend_pb_1.DividendProto.deserializeBinary(dividend('dividend_special_pay_date_unset').toProto().serializeBinary()));
        expect(parsed.proto.hasPayDate()).toBe(false);
        expect(parsed.getPayDate()).toBeUndefined();
        expect(parsed.getRecordDate()).toBeUndefined();
    });
    test('a missing amount is a typed error naming it', () => {
        const proto = dividend('dividend_regular_with_pay_date').toProto();
        proto.clearAmount();
        let error;
        try {
            new corporate_action_1.Dividend(proto).getAmount();
        }
        catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(errors_1.ModelValidationError);
        expect(error.field).toBe('amount');
        expect(error.objectId).toBe(FIXTURE.dividends.dividend_regular_with_pay_date.uuid);
    });
});
describe('LM-591 Split round-trip', () => {
    test.each(Object.keys(FIXTURE.splits))('%s', (name) => {
        const original = split(name).toProto();
        const parsed = split_pb_1.SplitProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(bytesOf(parsed)).toBe(bytesOf(original));
        expectSplit(parsed, name);
    });
    test.each(FIXTURE.ratio_cases)('%s keeps quantities and cash in lieu', (name) => {
        const c = FIXTURE.splits[name];
        const parsed = new corporate_action_1.Split(split_pb_1.SplitProto.deserializeBinary(split(name).toProto().serializeBinary()));
        // The quantities as sent: never a computed ratio.
        expect((0, decimal_1.toCanonicalString)(parsed.getFromQuantity())).toBe(c.from_quantity);
        expect((0, decimal_1.toCanonicalString)(parsed.getToQuantity())).toBe(c.to_quantity);
        if (c.cash_in_lieu == null) {
            expect(parsed.proto.hasCashInLieu()).toBe(false);
            expect(parsed.getCashInLieu()).toBeUndefined();
        }
        else {
            expect((0, decimal_1.toCanonicalString)(parsed.getCashInLieu())).toBe(c.cash_in_lieu);
        }
    });
    test('decimal scale survives', () => {
        var _a, _b;
        const parsed = new corporate_action_1.Split(split_pb_1.SplitProto.deserializeBinary(split('split_10_for_1_cash_in_lieu').toProto().serializeBinary()));
        expect((0, decimal_1.toCanonicalString)(parsed.getToQuantity())).toBe('10.0');
        expect((0, decimal_1.toCanonicalString)(parsed.getCashInLieu())).toBe('12.50');
        expect((_a = parsed.proto.getToQuantity()) === null || _a === void 0 ? void 0 : _a.getScale()).toBe(1);
        expect((_b = parsed.proto.getCashInLieu()) === null || _b === void 0 ? void 0 : _b.getScale()).toBe(2);
    });
});
describe('LM-591 corporate-action requests round-trip', () => {
    test('create request keeps both knowledge times', () => {
        const c = FIXTURE.create_request;
        const original = createRequest();
        const parsed = create_corporate_actions_request_pb_1.CreateCorporateActionsRequestProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(parsed)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_REQUEST);
        expect(parsed.getOperationType()).toBe(operation_pb_1.RequestOperationTypeProto.CREATE);
        expectAsOf(parsed.getAsOf(), c.as_of);
        expect(parsed.getDividendsList()).toHaveLength(c.dividends.length);
        parsed.getDividendsList().forEach((p, i) => {
            var _a, _b;
            expectDividend(p, c.dividends[i]);
            expect((_a = p.getAsOf()) === null || _a === void 0 ? void 0 : _a.toObject()).not.toEqual((_b = parsed.getAsOf()) === null || _b === void 0 ? void 0 : _b.toObject());
        });
        expect(parsed.getSplitsList()).toHaveLength(c.splits.length);
        parsed.getSplitsList().forEach((p, i) => {
            var _a, _b;
            expectSplit(p, c.splits[i]);
            expect((_a = p.getAsOf()) === null || _a === void 0 ? void 0 : _a.toObject()).not.toEqual((_b = parsed.getAsOf()) === null || _b === void 0 ? void 0 : _b.toObject());
        });
    });
    test('create response', () => {
        var _a, _b, _c;
        const c = FIXTURE.create_response;
        const original = createResponse();
        const parsed = create_corporate_actions_response_pb_1.CreateCorporateActionsResponseProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(parsed)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_RESPONSE);
        expect((_a = parsed.getCorporateActionsRequest()) === null || _a === void 0 ? void 0 : _a.toObject()).toEqual(createRequest().toObject());
        parsed.getDividendsList().forEach((p, i) => expectDividend(p, c.dividends[i]));
        parsed.getSplitsList().forEach((p, i) => expectSplit(p, c.splits[i]));
        expect((_c = (_b = parsed.getErrorsOrWarnings()) === null || _b === void 0 ? void 0 : _b.getWarningsList()[0].getDetail()) === null || _c === void 0 ? void 0 : _c.getMessageForUser()).toBe(c.warning);
    });
    test('query request keeps every paging field', () => {
        const c = FIXTURE.query_request;
        const original = queryRequest();
        const parsed = query_corporate_actions_request_pb_1.QueryCorporateActionsRequestProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(parsed)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_REQUEST);
        expect(parsed.getSecurityIdsList().map((u) => { var _a; return (_a = uuid_1.UUID.fromUUIDProto(u)) === null || _a === void 0 ? void 0 : _a.toString(); }))
            .toEqual(c.security_ids.map((s) => uuidOf(s).toString()));
        expect(dateText(new date_1.LocalDate(parsed.getExDateFrom()))).toBe(c.ex_date_from);
        expect(dateText(new date_1.LocalDate(parsed.getExDateTo()))).toBe(c.ex_date_to);
        expectAsOf(parsed.getAsOf(), c.as_of);
        expect(parsed.getLimit()).toBe(c.limit);
        expect(parsed.getPageToken()).toBe(c.page_token);
    });
    test('query response', () => {
        var _a, _b;
        const c = FIXTURE.query_response;
        const original = queryResponse();
        const parsed = query_corporate_actions_response_pb_1.QueryCorporateActionsResponseProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect((0, object_types_1.readType)(parsed)).toBe(object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_RESPONSE);
        expect((_a = parsed.getQueryRequest()) === null || _a === void 0 ? void 0 : _a.toObject()).toEqual(queryRequest().toObject());
        expectAsOf((_b = parsed.getQueryRequest()) === null || _b === void 0 ? void 0 : _b.getAsOf(), FIXTURE.query_request.as_of);
        parsed.getDividendsList().forEach((p, i) => expectDividend(p, c.dividends[i]));
        parsed.getSplitsList().forEach((p, i) => expectSplit(p, c.splits[i]));
        expect(parsed.getNextPageToken()).toBe(c.next_page_token);
    });
});
describe('DividendProto.tax_splits = 17 (LM-676, metric 1)', () => {
    const PRE_CHANGE = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../../ledger-models-protos/fixtures/lm676_pre_change_payloads.json'), 'utf-8'));
    const taxSplit = (type, perShare, status) => {
        const split = new dividend_pb_1.DividendTaxSplitProto().setTaxType(type)
            .setAmountPerShare((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(perShare)));
        return status === undefined ? split : split.setStatus(status);
    };
    test('every split field round-trips, in order', () => {
        const original = dividend('dividend_regular_with_pay_date').toProto().setTaxSplitsList([
            taxSplit(dividend_pb_1.DividendTaxTypeProto.QUALIFIED, '0.30', dividend_pb_1.DividendTaxSplitStatusProto.ESTIMATED),
            taxSplit(dividend_pb_1.DividendTaxTypeProto.RETURN_OF_CAPITAL, '0.20', dividend_pb_1.DividendTaxSplitStatusProto.FINAL),
            taxSplit(dividend_pb_1.DividendTaxTypeProto.ORDINARY, '0.00'),
        ]);
        const parsed = dividend_pb_1.DividendProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(parsed.getTaxSplitsList().map((s) => [
            s.getTaxType(), (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(s.getAmountPerShare())), s.getStatus(),
        ])).toEqual([
            [dividend_pb_1.DividendTaxTypeProto.QUALIFIED, '0.30', dividend_pb_1.DividendTaxSplitStatusProto.ESTIMATED],
            [dividend_pb_1.DividendTaxTypeProto.RETURN_OF_CAPITAL, '0.20', dividend_pb_1.DividendTaxSplitStatusProto.FINAL],
            // Unset status reads as unknown, never ESTIMATED or FINAL.
            [dividend_pb_1.DividendTaxTypeProto.ORDINARY, '0.00', dividend_pb_1.DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS],
        ]);
    });
    test('empty splits decode as unknown', () => {
        const parsed = dividend_pb_1.DividendProto.deserializeBinary(dividend('dividend_regular_with_pay_date').toProto().serializeBinary());
        expect(parsed.getTaxSplitsList()).toEqual([]);
        expect(new dividend_pb_1.DividendTaxSplitProto().getTaxType()).toBe(dividend_pb_1.DividendTaxTypeProto.UNKNOWN_DIVIDEND_TAX_TYPE);
        expect(new dividend_pb_1.DividendTaxSplitProto().getStatus()).toBe(dividend_pb_1.DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS);
    });
    test('the enums keep their numbers', () => {
        expect(Object.assign({}, dividend_pb_1.DividendTaxTypeProto)).toEqual({
            UNKNOWN_DIVIDEND_TAX_TYPE: 0, QUALIFIED: 1, ORDINARY: 2, RETURN_OF_CAPITAL: 3, CAPITAL_GAIN: 4,
        });
        expect(Object.assign({}, dividend_pb_1.DividendTaxSplitStatusProto)).toEqual({ UNKNOWN_TAX_SPLIT_STATUS: 0, ESTIMATED: 1, FINAL: 2 });
    });
    test('a dividend from before LM-676 decodes unchanged', () => {
        const c = PRE_CHANGE.dividend;
        const parsed = dividend_pb_1.DividendProto.deserializeBinary(new Uint8Array(Buffer.from(c.hex, 'hex')));
        expect(parsed.getTaxSplitsList()).toEqual([]);
        expect(uuid_1.UUID.fromU8Array(parsed.getUuid().getRawUuid_asU8()).toString()).toBe(c.uuid);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(parsed.getAmount()))).toBe(c.amount);
        expect(Buffer.from(parsed.serializeBinary()).toString('hex')).toBe(c.hex);
    });
});
//# sourceMappingURL=corporate-action-roundtrip.test.js.map