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
import * as fs from 'fs';
import * as path from 'path';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import {
    DividendProto, DividendTaxSplitProto, DividendTaxSplitStatusProto, DividendTaxTypeProto, DividendTypeProto,
} from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import { SplitProto } from '../../../fintekkers/models/security/corporate_action/split_pb';
import { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { CreateCorporateActionsRequestProto } from '../../../fintekkers/requests/security/create_corporate_actions_request_pb';
import { CreateCorporateActionsResponseProto } from '../../../fintekkers/requests/security/create_corporate_actions_response_pb';
import { QueryCorporateActionsRequestProto } from '../../../fintekkers/requests/security/query_corporate_actions_request_pb';
import { QueryCorporateActionsResponseProto } from '../../../fintekkers/requests/security/query_corporate_actions_response_pb';
import { ErrorCode, WarningProto } from '../../../fintekkers/requests/util/errors/error_pb';
import { Message } from '../../../fintekkers/requests/util/errors/message_pb';
import { SummaryProto } from '../../../fintekkers/requests/util/errors/summary_pb';
import { RequestOperationTypeProto } from '../../../fintekkers/requests/util/operation_pb';
import { readType, readVersion, SCHEMA_VERSION, stampOwn } from '../../util/object-types';
import { ModelValidationError } from '../errors';
import { LocalDate } from '../utils/date';
import { ZonedDateTime } from '../utils/datetime';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import { Dividend, Split } from './corporate_action';

const FIXTURE = JSON.parse(fs.readFileSync(path.resolve(
    __dirname, '../../../../../ledger-models-protos/fixtures/corporate_action_golden_cases.json'), 'utf-8'));

type AsOfSpec = { seconds: number; nanos: number; time_zone: string };
type Case = Record<string, any>;

const uuidOf = (nameOrId: string) => new UUID(UUID.fromString(FIXTURE.securities[nameOrId] ?? nameOrId));

function localDate(text: string): LocalDate {
    const [year, month, day] = text.split('-').map(Number);
    return new LocalDate(new LocalDateProto().setYear(year).setMonth(month).setDay(day));
}

const asOf = (spec: AsOfSpec) => new LocalTimestampProto()
    .setTimestamp(new Timestamp().setSeconds(spec.seconds).setNanos(spec.nanos))
    .setTimeZone(spec.time_zone);

const currency = (name: string) => new SecurityProto().setIsLink(true).setUuid(uuidOf(name).toUUIDProto());

function dividend(name: string): Dividend {
    const c: Case = FIXTURE.dividends[name];
    return Dividend.create({
        securityId: uuidOf(c.security_id),
        exDate: localDate(c.ex_date),
        amount: parseDecimalString(c.amount),
        settlementCurrency: currency(c.settlement_currency),
        dividendType: DividendTypeProto[c.dividend_type as keyof typeof DividendTypeProto],
        asOf: new ZonedDateTime(asOf(c.as_of)),
        payDate: c.pay_date == null ? undefined : localDate(c.pay_date),
        recordDate: c.record_date == null ? undefined : localDate(c.record_date),
        uuid: new UUID(UUID.fromString(c.uuid)),
    });
}

function split(name: string): Split {
    const c: Case = FIXTURE.splits[name];
    return Split.create({
        securityId: uuidOf(c.security_id),
        exDate: localDate(c.ex_date),
        fromQuantity: parseDecimalString(c.from_quantity),
        toQuantity: parseDecimalString(c.to_quantity),
        asOf: new ZonedDateTime(asOf(c.as_of)),
        cashInLieu: c.cash_in_lieu == null ? undefined : parseDecimalString(c.cash_in_lieu),
        uuid: new UUID(UUID.fromString(c.uuid)),
    });
}

const dividends = (names: string[]) => names.map((n) => dividend(n).toProto());
const splits = (names: string[]) => names.map((n) => split(n).toProto());

function createRequest(): CreateCorporateActionsRequestProto {
    const c: Case = FIXTURE.create_request;
    return stampOwn(new CreateCorporateActionsRequestProto()
        .setOperationType(RequestOperationTypeProto[c.operation_type as keyof typeof RequestOperationTypeProto])
        .setDividendsList(dividends(c.dividends))
        .setSplitsList(splits(c.splits))
        .setAsOf(asOf(c.as_of)));
}

function createResponse(): CreateCorporateActionsResponseProto {
    const c: Case = FIXTURE.create_response;
    return stampOwn(new CreateCorporateActionsResponseProto()
        .setCorporateActionsRequest(createRequest())
        .setDividendsList(dividends(c.dividends))
        .setSplitsList(splits(c.splits))
        .setErrorsOrWarnings(new SummaryProto().setWarningsList([new WarningProto()
            .setCode(ErrorCode.WARNING)
            .setDetail(new Message().setMessageForUser(c.warning))])));
}

function queryRequest(): QueryCorporateActionsRequestProto {
    const c: Case = FIXTURE.query_request;
    return stampOwn(new QueryCorporateActionsRequestProto()
        .setSecurityIdsList(c.security_ids.map((s: string) => uuidOf(s).toUUIDProto()))
        .setExDateFrom(localDate(c.ex_date_from).toProto())
        .setExDateTo(localDate(c.ex_date_to).toProto())
        .setAsOf(asOf(c.as_of))
        .setLimit(c.limit)
        .setPageToken(c.page_token));
}

function queryResponse(): QueryCorporateActionsResponseProto {
    const c: Case = FIXTURE.query_response;
    return stampOwn(new QueryCorporateActionsResponseProto()
        .setQueryRequest(queryRequest())
        .setDividendsList(dividends(c.dividends))
        .setSplitsList(splits(c.splits))
        .setNextPageToken(c.next_page_token));
}

function expectAsOf(ts: LocalTimestampProto | undefined, spec: AsOfSpec): void {
    expect(ts?.getTimestamp()?.getSeconds()).toBe(spec.seconds);
    expect(ts?.getTimestamp()?.getNanos()).toBe(spec.nanos);
    expect(ts?.getTimeZone()).toBe(spec.time_zone);
}

const dateText = (d: LocalDate | undefined) => {
    const p = d?.toProto();
    return p ? `${p.getYear()}-${String(p.getMonth()).padStart(2, '0')}-${String(p.getDay()).padStart(2, '0')}` : null;
};

function expectDividend(p: DividendProto, name: string): void {
    const c: Case = FIXTURE.dividends[name];
    const w = new Dividend(p);
    expect(readType(p)).toBe(ObjectTypeProto.OBJECT_TYPE_DIVIDEND);
    expect(readVersion(p)).toEqual(SCHEMA_VERSION);
    expect(w.getUuid()?.toString()).toBe(c.uuid);
    expectAsOf(p.getAsOf(), c.as_of);
    expect(w.getAsOf()?.getNanoSeconds()).toBe(c.as_of.nanos);
    expect(w.getSecurityId().toString()).toBe(uuidOf(c.security_id).toString());
    expect(dateText(w.getExDate())).toBe(c.ex_date);
    expect(dateText(w.getRecordDate())).toBe(c.record_date);
    expect(dateText(w.getPayDate())).toBe(c.pay_date);
    expect(p.hasPayDate()).toBe(c.pay_date != null);
    expect(p.hasRecordDate()).toBe(c.record_date != null);
    expect(toCanonicalString(w.getAmount())).toBe(c.amount);
    expect(w.getSettlementCurrency().toObject()).toEqual(currency(c.settlement_currency).toObject());
    expect(w.getDividendType()).toBe(DividendTypeProto[c.dividend_type as keyof typeof DividendTypeProto]);
}

function expectSplit(p: SplitProto, name: string): void {
    const c: Case = FIXTURE.splits[name];
    const w = new Split(p);
    expect(readType(p)).toBe(ObjectTypeProto.OBJECT_TYPE_SPLIT);
    expect(readVersion(p)).toEqual(SCHEMA_VERSION);
    expect(w.getUuid()?.toString()).toBe(c.uuid);
    expectAsOf(p.getAsOf(), c.as_of);
    expect(w.getSecurityId().toString()).toBe(uuidOf(c.security_id).toString());
    expect(dateText(w.getExDate())).toBe(c.ex_date);
    expect(toCanonicalString(w.getFromQuantity())).toBe(c.from_quantity);
    expect(toCanonicalString(w.getToQuantity())).toBe(c.to_quantity);
    expect(p.hasCashInLieu()).toBe(c.cash_in_lieu != null);
    const cash = w.getCashInLieu();
    expect(cash === undefined ? null : toCanonicalString(cash)).toBe(c.cash_in_lieu);
}

const bytesOf = (m: { serializeBinary(): Uint8Array }) => Buffer.from(m.serializeBinary()).toString('hex');

describe('LM-591 Dividend round-trip', () => {
    test.each(Object.keys(FIXTURE.dividends))('%s', (name) => {
        const original = dividend(name).toProto();
        const parsed = DividendProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(bytesOf(parsed)).toBe(bytesOf(original));
        expectDividend(parsed, name);
    });

    test('a SPECIAL dividend with pay_date unset reads as undefined', () => {
        const parsed = new Dividend(DividendProto.deserializeBinary(
            dividend('dividend_special_pay_date_unset').toProto().serializeBinary()));
        expect(parsed.proto.hasPayDate()).toBe(false);
        expect(parsed.getPayDate()).toBeUndefined();
        expect(parsed.getRecordDate()).toBeUndefined();
    });

    test('a missing amount is a typed error naming it', () => {
        const proto = dividend('dividend_regular_with_pay_date').toProto();
        proto.clearAmount();
        let error: unknown;
        try {
            new Dividend(proto).getAmount();
        } catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(ModelValidationError);
        expect((error as ModelValidationError).field).toBe('amount');
        expect((error as ModelValidationError).objectId).toBe(FIXTURE.dividends.dividend_regular_with_pay_date.uuid);
    });
});

describe('LM-591 Split round-trip', () => {
    test.each(Object.keys(FIXTURE.splits))('%s', (name) => {
        const original = split(name).toProto();
        const parsed = SplitProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(bytesOf(parsed)).toBe(bytesOf(original));
        expectSplit(parsed, name);
    });

    test.each(FIXTURE.ratio_cases as string[])('%s keeps quantities and cash in lieu', (name) => {
        const c: Case = FIXTURE.splits[name];
        const parsed = new Split(SplitProto.deserializeBinary(split(name).toProto().serializeBinary()));
        // The quantities as sent: never a computed ratio.
        expect(toCanonicalString(parsed.getFromQuantity())).toBe(c.from_quantity);
        expect(toCanonicalString(parsed.getToQuantity())).toBe(c.to_quantity);
        if (c.cash_in_lieu == null) {
            expect(parsed.proto.hasCashInLieu()).toBe(false);
            expect(parsed.getCashInLieu()).toBeUndefined();
        } else {
            expect(toCanonicalString(parsed.getCashInLieu()!)).toBe(c.cash_in_lieu);
        }
    });

    test('decimal scale survives', () => {
        const parsed = new Split(SplitProto.deserializeBinary(
            split('split_10_for_1_cash_in_lieu').toProto().serializeBinary()));
        expect(toCanonicalString(parsed.getToQuantity())).toBe('10.0');
        expect(toCanonicalString(parsed.getCashInLieu()!)).toBe('12.50');
        expect(parsed.proto.getToQuantity()?.getScale()).toBe(1);
        expect(parsed.proto.getCashInLieu()?.getScale()).toBe(2);
    });
});

describe('LM-591 corporate-action requests round-trip', () => {
    test('create request keeps both knowledge times', () => {
        const c: Case = FIXTURE.create_request;
        const original = createRequest();
        const parsed = CreateCorporateActionsRequestProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(readType(parsed)).toBe(ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_REQUEST);
        expect(parsed.getOperationType()).toBe(RequestOperationTypeProto.CREATE);
        expectAsOf(parsed.getAsOf(), c.as_of);
        expect(parsed.getDividendsList()).toHaveLength(c.dividends.length);
        parsed.getDividendsList().forEach((p, i) => {
            expectDividend(p, c.dividends[i]);
            expect(p.getAsOf()?.toObject()).not.toEqual(parsed.getAsOf()?.toObject());
        });
        expect(parsed.getSplitsList()).toHaveLength(c.splits.length);
        parsed.getSplitsList().forEach((p, i) => {
            expectSplit(p, c.splits[i]);
            expect(p.getAsOf()?.toObject()).not.toEqual(parsed.getAsOf()?.toObject());
        });
    });

    test('create response', () => {
        const c: Case = FIXTURE.create_response;
        const original = createResponse();
        const parsed = CreateCorporateActionsResponseProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(readType(parsed)).toBe(ObjectTypeProto.OBJECT_TYPE_CREATE_CORPORATE_ACTIONS_RESPONSE);
        expect(parsed.getCorporateActionsRequest()?.toObject()).toEqual(createRequest().toObject());
        parsed.getDividendsList().forEach((p, i) => expectDividend(p, c.dividends[i]));
        parsed.getSplitsList().forEach((p, i) => expectSplit(p, c.splits[i]));
        expect(parsed.getErrorsOrWarnings()?.getWarningsList()[0].getDetail()?.getMessageForUser()).toBe(c.warning);
    });

    test('query request keeps every paging field', () => {
        const c: Case = FIXTURE.query_request;
        const original = queryRequest();
        const parsed = QueryCorporateActionsRequestProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(readType(parsed)).toBe(ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_REQUEST);
        expect(parsed.getSecurityIdsList().map((u) => UUID.fromUUIDProto(u)?.toString()))
            .toEqual(c.security_ids.map((s: string) => uuidOf(s).toString()));
        expect(dateText(new LocalDate(parsed.getExDateFrom()!))).toBe(c.ex_date_from);
        expect(dateText(new LocalDate(parsed.getExDateTo()!))).toBe(c.ex_date_to);
        expectAsOf(parsed.getAsOf(), c.as_of);
        expect(parsed.getLimit()).toBe(c.limit);
        expect(parsed.getPageToken()).toBe(c.page_token);
    });

    test('query response', () => {
        const c: Case = FIXTURE.query_response;
        const original = queryResponse();
        const parsed = QueryCorporateActionsResponseProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(readType(parsed)).toBe(ObjectTypeProto.OBJECT_TYPE_QUERY_CORPORATE_ACTIONS_RESPONSE);
        expect(parsed.getQueryRequest()?.toObject()).toEqual(queryRequest().toObject());
        expectAsOf(parsed.getQueryRequest()?.getAsOf(), FIXTURE.query_request.as_of);
        parsed.getDividendsList().forEach((p, i) => expectDividend(p, c.dividends[i]));
        parsed.getSplitsList().forEach((p, i) => expectSplit(p, c.splits[i]));
        expect(parsed.getNextPageToken()).toBe(c.next_page_token);
    });
});

describe('DividendProto.tax_splits = 17 (LM-676, metric 1)', () => {
    const PRE_CHANGE = JSON.parse(fs.readFileSync(path.resolve(
        __dirname, '../../../../../ledger-models-protos/fixtures/lm676_pre_change_payloads.json'), 'utf-8'));
    const taxSplit = (type: DividendTaxTypeProto, perShare: string, status?: DividendTaxSplitStatusProto) => {
        const split = new DividendTaxSplitProto().setTaxType(type)
            .setAmountPerShare(encodeDecimal(parseDecimalString(perShare)));
        return status === undefined ? split : split.setStatus(status);
    };

    test('every split field round-trips, in order', () => {
        const original = dividend('dividend_regular_with_pay_date').toProto().setTaxSplitsList([
            taxSplit(DividendTaxTypeProto.QUALIFIED, '0.30', DividendTaxSplitStatusProto.ESTIMATED),
            taxSplit(DividendTaxTypeProto.RETURN_OF_CAPITAL, '0.20', DividendTaxSplitStatusProto.FINAL),
            taxSplit(DividendTaxTypeProto.ORDINARY, '0.00'),
        ]);
        const parsed = DividendProto.deserializeBinary(original.serializeBinary());
        expect(parsed.toObject()).toEqual(original.toObject());
        expect(parsed.getTaxSplitsList().map((s) => [
            s.getTaxType(), toCanonicalString(decodeDecimal(s.getAmountPerShare()!)), s.getStatus(),
        ])).toEqual([
            [DividendTaxTypeProto.QUALIFIED, '0.30', DividendTaxSplitStatusProto.ESTIMATED],
            [DividendTaxTypeProto.RETURN_OF_CAPITAL, '0.20', DividendTaxSplitStatusProto.FINAL],
            // Unset status reads as unknown, never ESTIMATED or FINAL.
            [DividendTaxTypeProto.ORDINARY, '0.00', DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS],
        ]);
    });

    test('empty splits decode as unknown', () => {
        const parsed = DividendProto.deserializeBinary(dividend('dividend_regular_with_pay_date').toProto().serializeBinary());
        expect(parsed.getTaxSplitsList()).toEqual([]);
        expect(new DividendTaxSplitProto().getTaxType()).toBe(DividendTaxTypeProto.UNKNOWN_DIVIDEND_TAX_TYPE);
        expect(new DividendTaxSplitProto().getStatus()).toBe(DividendTaxSplitStatusProto.UNKNOWN_TAX_SPLIT_STATUS);
    });

    test('the enums keep their numbers', () => {
        expect({ ...DividendTaxTypeProto }).toEqual({
            UNKNOWN_DIVIDEND_TAX_TYPE: 0, QUALIFIED: 1, ORDINARY: 2, RETURN_OF_CAPITAL: 3, CAPITAL_GAIN: 4,
        });
        expect({ ...DividendTaxSplitStatusProto }).toEqual({ UNKNOWN_TAX_SPLIT_STATUS: 0, ESTIMATED: 1, FINAL: 2 });
    });

    test('a dividend from before LM-676 decodes unchanged', () => {
        const c = PRE_CHANGE.dividend;
        const parsed = DividendProto.deserializeBinary(new Uint8Array(Buffer.from(c.hex, 'hex')));
        expect(parsed.getTaxSplitsList()).toEqual([]);
        expect(UUID.fromU8Array(parsed.getUuid()!.getRawUuid_asU8()).toString()).toBe(c.uuid);
        expect(toCanonicalString(decodeDecimal(parsed.getAmount()!))).toBe(c.amount);
        expect(Buffer.from(parsed.serializeBinary()).toString('hex')).toBe(c.hex);
    });
});
