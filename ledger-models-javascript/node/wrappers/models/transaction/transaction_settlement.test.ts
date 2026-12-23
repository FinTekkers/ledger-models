// LM-646: settlement status accessors and the LM-645 settlement rules. The
// same fixture (test-fixtures/transaction-settlement/cases.json) runs in Java,
// Python and Rust; Java's TransactionSettlementRulesTest checks it against the
// reference first.

import * as fs from 'fs';
import * as path from 'path';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { PriceTypeProto } from '../../../fintekkers/models/price/price_type_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { SettlementStatusProto } from '../../../fintekkers/models/transaction/settlement_status_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import * as LinkCache from '../../util/link-cache';
import { ModelValidationError } from '../errors';
import { ZonedDateTime } from '../utils/datetime';
import { UUID } from '../utils/uuid';
import Transaction, { SETTLEMENT_STATUS_ON_LINK } from './transaction';
import {
    SETTLED_TO_PENDING, SETTLEMENT_STATUS, requireValidTransition, validate, validateTransition,
} from './transaction_rules';
import { TransactionType } from './transaction_type';

type Status = string | number;
interface SecuritySpec { uuid: string; product_type?: string; link?: boolean }
interface TransactionSpec {
    uuid?: string; transaction_type?: string; settlement_status?: Status; settlement_date?: string;
    security?: SecuritySpec; price?: { uuid: string; price_type: string }; dividend_id?: string;
}
interface StateSpec { uuid?: string; settlement_status?: Status; settlement_date?: string; is_cancelled?: boolean }
interface Violation { field: string; object_id: string | null; message: string }
interface ValidateCase { name: string; transaction: TransactionSpec; violations: Violation[] }
interface TransitionCase { name: string; prior: StateSpec; next: StateSpec; violations: Violation[] }

const ROOT = path.resolve(__dirname, '../../../../..');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-fixtures/transaction-settlement/cases.json'), 'utf-8'));
const VALIDATE: ValidateCase[] = FIXTURE.validate;
const TRANSITIONS: TransitionCase[] = FIXTURE.transitions;

// The same lists as Java TransactionSettlementRulesTest: a case deleted from the fixture fails here too.
const VALIDATE_CASES = [
    'pending_without_settlement_date', 'settled_without_settlement_date',
    'pending_with_settlement_date', 'settled_with_settlement_date',
    'unset_status_without_settlement_date', 'unspecified_without_settlement_date',
    'unrecognised_status_without_settlement_date', 'fee_on_non_cash', 'fee_on_cash', 'fee_on_link_security',
    'unknown_price_and_pending_without_settlement_date', 'fee_on_non_cash_settled_without_settlement_date',
    'pending_dividend_deposit_without_settlement_date', 'settled_dividend_deposit_without_settlement_date',
    'pending_deposit_without_dividend_id_without_settlement_date',
];
const TRANSITION_CASES = [
    'pending_date_change', 'pending_to_settled', 'settled_to_pending', 'cancelled_settled_to_pending',
    'cancelled_pending_uncancel', 'cancelled_pending_to_settled', 'cancelled_unspecified_uncancel',
    'cancelled_uncancel_and_status_change', 'pending_to_unspecified', 'settled_to_unspecified',
    'pending_to_unrecognised', 'unrecognised_to_settled', 'unspecified_to_pending', 'unspecified_to_settled',
    'settled_to_cancelled', 'next_without_uuid_uses_prior_uuid', 'no_uuid_settled_to_pending',
];

/** A name goes through the generated enum; one it does not have throws, never reads as UNSPECIFIED. */
function status(value: Status): SettlementStatusProto {
    if (typeof value === 'number') return value as SettlementStatusProto;
    if (!Object.prototype.hasOwnProperty.call(SettlementStatusProto, value)) {
        throw new Error(`unknown SettlementStatusProto name: ${value}`);
    }
    return SettlementStatusProto[value as keyof typeof SettlementStatusProto];
}

function enumValue<E extends object>(e: E, name: string): E[keyof E] {
    if (!Object.prototype.hasOwnProperty.call(e, name)) throw new Error(`unknown enum name: ${name}`);
    return e[name as keyof E];
}

const uuidProto = (s: string) => new UUID(UUID.fromString(s)).toUUIDProto();

function localDate(text: string): LocalDateProto {
    const [y, m, d] = text.split('-').map(Number);
    return new LocalDateProto().setYear(y).setMonth(m).setDay(d);
}

function common(p: TransactionProto, t: StateSpec | TransactionSpec): TransactionProto {
    if (t.uuid !== undefined) p.setUuid(uuidProto(t.uuid));
    if (t.settlement_status !== undefined) p.setSettlementStatus(status(t.settlement_status));
    if (t.settlement_date !== undefined) p.setSettlementDate(localDate(t.settlement_date));
    return p;
}

function transaction(t: TransactionSpec): TransactionProto {
    const p = common(new TransactionProto(), t);
    if (t.transaction_type !== undefined) p.setTransactionType(enumValue(TransactionTypeProto, t.transaction_type));
    if (t.security) {
        const s = new SecurityProto().setUuid(uuidProto(t.security.uuid)).setIsLink(t.security.link ?? false);
        if (t.security.product_type !== undefined) s.setProductType(enumValue(ProductTypeProto, t.security.product_type));
        p.setSecurity(s);
    }
    if (t.price) {
        p.setPrice(new PriceProto().setUuid(uuidProto(t.price.uuid))
            .setPriceType(enumValue(PriceTypeProto, t.price.price_type)));
    }
    if (t.dividend_id !== undefined) p.setDividendId(uuidProto(t.dividend_id));
    return p;
}

function state(t: StateSpec): TransactionProto {
    return common(new TransactionProto().setTransactionType(TransactionTypeProto.BUY), t)
        .setIsCancelled(t.is_cancelled ?? false);
}

function expectViolations(name: string, want: Violation[], actual: FieldViolationProto[]): void {
    expect([name, actual.map(v => v.getField())]).toEqual([name, want.map(v => v.field)]);
    want.forEach((w, i) => {
        expect(actual[i].getMessage()).toBe(w.message);
        if (w.object_id === null) {
            expect(actual[i].hasObjectId()).toBe(false);
        } else {
            expect(UUID.fromU8Array(actual[i].getObjectId()!.getRawUuid_asU8()).toString()).toBe(w.object_id);
        }
    });
}

describe('settlement fixture (LM-646)', () => {
    test('fixture has every case', () => {
        expect(VALIDATE.map(c => c.name).sort()).toEqual([...VALIDATE_CASES].sort());
        expect(TRANSITIONS.map(c => c.name).sort()).toEqual([...TRANSITION_CASES].sort());
    });

    test('an unknown status name fails loudly', () => {
        expect(status('SETTLED')).toBe(SettlementStatusProto.SETTLED);
        expect(() => status('SETLED')).toThrow('unknown SettlementStatusProto name');
        expect(() => status('toString')).toThrow();
    });

    test.each(VALIDATE_CASES)('validate matches Java: %s', name => {
        const c = VALIDATE.find(x => x.name === name)!;
        expectViolations(name, c.violations, validate(transaction(c.transaction)));
    });

    test.each(TRANSITION_CASES)('validateTransition matches Java: %s', name => {
        const c = TRANSITIONS.find(x => x.name === name)!;
        expectViolations(name, c.violations, validateTransition(state(c.prior), state(c.next)));
    });

    test('requireValidTransition throws ModelValidationError on a refused move only', () => {
        const refused = TRANSITIONS.find(x => x.name === 'settled_to_pending')!;
        let caught: unknown;
        try {
            requireValidTransition(state(refused.prior), state(refused.next));
        } catch (e) {
            caught = e;
        }
        expect(caught).toBeInstanceOf(ModelValidationError);
        expect((caught as ModelValidationError).field).toBe(SETTLEMENT_STATUS);
        expect((caught as ModelValidationError).violations[0].getMessage()).toBe(SETTLED_TO_PENDING);
        const allowed = TRANSITIONS.find(x => x.name === 'pending_to_settled')!;
        expect(() => requireValidTransition(state(allowed.prior), state(allowed.next))).not.toThrow();
    });
});

function asOf(): ZonedDateTime {
    const proto = new LocalTimestampProto();
    proto.setTimestamp(new Timestamp().setSeconds(1_700_000_000));
    proto.setTimeZone('UTC');
    return new ZonedDateTime(proto);
}

function newTransaction(): Transaction {
    return new Transaction(new TransactionProto().setUuid(UUID.random().toUUIDProto())
        .setAsOf(asOf().toProto()).setTransactionType(TransactionTypeProto.BUY));
}

describe('Transaction settlement status (LM-646)', () => {
    afterEach(() => LinkCache.TRANSACTION.clear());

    test('a new transaction reads UNSPECIFIED, then each value set', () => {
        const t = newTransaction();
        expect(t.getSettlementStatus()).toBe(SettlementStatusProto.UNSPECIFIED);
        t.setSettlementStatus(SettlementStatusProto.PENDING);
        expect(t.getSettlementStatus()).toBe(SettlementStatusProto.PENDING);
        t.setSettlementStatus(SettlementStatusProto.SETTLED);
        expect(t.getSettlementStatus()).toBe(SettlementStatusProto.SETTLED);
    });

    test('the setter refuses a link, hydrated or not, and other wrappers keep their status', () => {
        const id = UUID.random();
        const full = new TransactionProto().setUuid(id.toUUIDProto()).setAsOf(asOf().toProto())
            .setSettlementStatus(SettlementStatusProto.PENDING);
        LinkCache.TRANSACTION.put(id.toString(), full, asOf());
        const stub = () => new Transaction(new TransactionProto().setUuid(id.toUUIDProto())
            .setAsOf(asOf().toProto()).setIsLink(true));

        const first = stub();
        const second = stub();
        expect(first.getSettlementStatus()).toBe(SettlementStatusProto.PENDING); // hydrated from the shared copy
        for (const wrapper of [first, stub()]) {
            let caught: unknown;
            try {
                wrapper.setSettlementStatus(SettlementStatusProto.SETTLED);
            } catch (e) {
                caught = e;
            }
            expect(caught).toBeInstanceOf(ModelValidationError);
            expect((caught as ModelValidationError).field).toBe(SETTLEMENT_STATUS);
            expect((caught as ModelValidationError).objectId).toBe(id.toString());
            expect((caught as ModelValidationError).violations[0].getMessage()).toBe(SETTLEMENT_STATUS_ON_LINK);
        }
        expect(second.getSettlementStatus()).toBe(SettlementStatusProto.PENDING);
        expect(full.getSettlementStatus()).toBe(SettlementStatusProto.PENDING);
    });

    test('FEE direction is -1 and UNKNOWN throws (Python raises, Rust gives None)', () => {
        expect(new TransactionType(TransactionTypeProto.FEE).getDirectionMultiplier()).toBe(-1);
        expect(() => new TransactionType(TransactionTypeProto.UNKNOWN).getDirectionMultiplier()).toThrow();
    });

    test('pre-LM-644 bytes read as UNSPECIFIED and write back unchanged', () => {
        const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, 'test-fixtures/transaction-children/valid_buy.bin')));
        const t = new Transaction(TransactionProto.deserializeBinary(raw));
        expect(t.getSettlementStatus()).toBe(SettlementStatusProto.UNSPECIFIED);
        expect(t.getSettlementDate()).toBeNull();
        expect(Buffer.from(t.proto.serializeBinary()).equals(Buffer.from(raw))).toBe(true);
    });
});
