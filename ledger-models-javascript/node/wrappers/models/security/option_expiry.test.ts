/**
 * LM-687: the option expiry rule and the trade-after-expiry transaction rule,
 * driven by the shared cases in test-fixtures/golden/lm-687.json (also read by
 * Java OptionExpiryTest, Python test_option_expiry.py and Rust
 * tests/option_expiry_test.rs, so every language returns the same states).
 * A missing fixture fails at load; it is never skipped. No store or client is
 * built: the rule is pure.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { Decimal } from 'decimal.js';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { EquityDetailsProto, OptionDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import type { UUIDProto } from '../../../fintekkers/models/util/uuid_pb';
import { ModelValidationError } from '../errors';
import {
    OPTION_TRADE_AFTER_EXPIRY, TRADE_AFTER_EXPIRY, TRADE_DATE, validate,
} from '../transaction/transaction_rules';
import { encodeDecimal, parseDecimalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import { classify, LotDirection, OptionExpiryState, type OptionExpiryResult } from './option_expiry';

type OptionSpec = Record<string, unknown>;
type ClassifyCase = {
    id: string;
    option?: OptionSpec;
    direction: string;
    close: unknown;
    event_recorded: boolean;
    expected: { state: string; expiry_date: string };
};
type ClassifyErrorCase = Omit<ClassifyCase, 'expected'> & { field: string };
type ClassifyInput = Omit<ClassifyCase, 'expected'>;
type Violation = { field: string; object_id: string | null; message: string; code: string };
type TradeCase = { id: string; security: string; option?: OptionSpec; trade_date: string | null; violations: Violation[] };
type Fixture = {
    security_uuid: string;
    transaction_uuid: string;
    classify_case_count: number;
    classify_error_case_count: number;
    trade_after_expiry_case_count: number;
    base_option: OptionSpec;
    classify: ClassifyCase[];
    classify_errors: ClassifyErrorCase[];
    trade_after_expiry: TradeCase[];
};

const FIXTURE_PATH = path.resolve(__dirname, '../../../../../test-fixtures/golden/lm-687.json');
const FIXTURE: Fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));

function enumValue<T extends Record<string, string | number>>(e: T, name: string): T[keyof T] {
    if (!Object.prototype.hasOwnProperty.call(e, name)) throw new Error(`no enum value ${name}`);
    return e[name as keyof T];
}

function uuidProto(text: string): UUIDProto {
    return new UUID(UUID.fromString(text)).toUUIDProto();
}

function date(text: string): LocalDateProto {
    const [year, month, day] = text.split('-').map(Number);
    return new LocalDateProto().setYear(year).setMonth(month).setDay(day);
}

/** A fixture decimal: a JSON string, never a JSON number (JSON.parse makes a float of it). */
function decimalText(id: string, value: unknown): string {
    if (typeof value !== 'string') throw new Error(`${id}: decimal must be a JSON string, got ${JSON.stringify(value)}`);
    return value;
}

function option(id: string, overrides: OptionSpec | undefined): OptionDetailsProto {
    const spec: OptionSpec = { ...FIXTURE.base_option, ...(overrides ?? {}) };
    const s = (key: string) => spec[key] as string;
    const option = new OptionDetailsProto()
        .setOptionType(enumValue(OptionDetailsProto.OptionType, s('option_type')))
        .setExerciseStyle(enumValue(OptionDetailsProto.ExerciseStyle, s('exercise_style')))
        .setSettlementType(enumValue(OptionDetailsProto.SettlementType, s('settlement_type')))
        .setUnderlierProductType(enumValue(ProductTypeProto, s('underlier_product_type')))
        .setRootSymbol(s('root_symbol'))
        .setUnderlier(new SecurityProto().setIsLink(true).setUuid(uuidProto(s('underlier'))));
    if (spec.strike !== null) option.setStrike(encodeDecimal(parseDecimalString(decimalText(id, spec.strike))));
    if (spec.multiplier !== null) {
        option.setMultiplier(encodeDecimal(parseDecimalString(decimalText(id, spec.multiplier))));
    }
    if (spec.expiry_date !== null) option.setExpiryDate(date(s('expiry_date')));
    return option;
}

function runClassify(c: ClassifyInput): OptionExpiryResult {
    const close = c.close === null ? null : new Decimal(decimalText(c.id, c.close));
    return classify(option(c.id, c.option), enumValue(LotDirection, c.direction), close, c.event_recorded);
}

describe('OptionExpiry.classify (LM-687)', () => {
    it('runs every shared case', () => {
        expect(FIXTURE.classify.length).toBeGreaterThan(0);
        expect(FIXTURE.classify.length).toBe(FIXTURE.classify_case_count);
        expect(FIXTURE.classify_errors.length).toBeGreaterThan(0);
        expect(FIXTURE.classify_errors.length).toBe(FIXTURE.classify_error_case_count);
    });

    it.each(FIXTURE.classify.map(c => [c.id, c] as const))('%s', (_id, c) => {
        // enumValue throws on a state name this language does not define.
        const state = enumValue(OptionExpiryState, c.expected.state);
        const expiry = date(c.expected.expiry_date);
        const result = runClassify(c);
        expect(result.state).toBe(state);
        const actual = result.expiryDate.toProto();
        expect([actual.getYear(), actual.getMonth(), actual.getDay()])
            .toEqual([expiry.getYear(), expiry.getMonth(), expiry.getDay()]);
    });

    it.each(FIXTURE.classify_errors.map(c => [c.id, c] as const))('error %s is typed and names the field', (_id, c) => {
        let error: unknown;
        try {
            runClassify(c);
        } catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(ModelValidationError);
        expect((error as ModelValidationError).field).toBe(c.field);
    });

    it('has a shared case for every state', () => {
        expect(new Set(FIXTURE.classify.map(c => c.expected.state))).toEqual(new Set(Object.values(OptionExpiryState)));
    });

    it('treats an undefined close as missing', () => {
        const c = FIXTURE.classify[0];
        expect(classify(option(c.id, c.option), LotDirection.LONG, undefined, false).state)
            .toBe(OptionExpiryState.CLOSE_MISSING);
    });

    it('refuses a JS number close', () => {
        const c = FIXTURE.classify[0];
        // @ts-expect-error a number is never a valid close: compare exact decimals only.
        expect(() => classify(option(c.id, c.option), LotDirection.LONG, 265.01, false)).toThrow(ModelValidationError);
    });
});

function security(c: TradeCase): SecurityProto {
    const proto = new SecurityProto().setUuid(uuidProto(FIXTURE.security_uuid));
    switch (c.security) {
        case 'option':
            return proto.setProductType(ProductTypeProto.EQUITY_VANILLA).setOptionDetails(option(c.id, c.option));
        case 'link':
            return proto.setIsLink(true);
        case 'equity':
            return proto.setProductType(ProductTypeProto.COMMON_STOCK).setEquityDetails(new EquityDetailsProto());
        default:
            throw new Error(`unknown security kind ${c.security}`);
    }
}

function transaction(c: TradeCase): TransactionProto {
    const proto = new TransactionProto()
        .setUuid(uuidProto(FIXTURE.transaction_uuid))
        .setTransactionType(TransactionTypeProto.BUY)
        .setSecurity(security(c));
    if (c.trade_date !== null) proto.setTradeDate(date(c.trade_date));
    return TransactionProto.deserializeBinary(proto.serializeBinary());
}

function actualViolations(c: TradeCase): Violation[] {
    return validate(transaction(c)).map(v => {
        const raw = v.getObjectId()?.getRawUuid_asU8();
        return {
            field: v.getField(),
            object_id: raw && raw.length === 16 ? UUID.fromU8Array(raw).toString() : null,
            message: v.getMessage(),
            code: v.getCode(),
        };
    });
}

/**
 * Runs the transaction validator in a child Node process started with `TZ`
 * (jest sandboxes process.env, so TZ cannot be changed in-process). The child
 * loads the committed JS build, which tsc keeps equal to the .ts.
 */
function violationsUnderTz(tz: string, cases: TradeCase[]): { offset: number; out: Violation[][] } {
    const models = path.resolve(__dirname, '../..');
    const fintekkers = path.resolve(__dirname, '../../../fintekkers');
    const script = `
        const { TransactionProto } = require(${JSON.stringify(path.join(fintekkers, 'models/transaction/transaction_pb.js'))});
        const { validate } = require(${JSON.stringify(path.join(models, 'models/transaction/transaction_rules.js'))});
        const { UUID } = require(${JSON.stringify(path.join(models, 'models/utils/uuid.js'))});
        const input = JSON.parse(require('fs').readFileSync(0, 'utf-8'));
        const out = input.map(b64 => validate(TransactionProto.deserializeBinary(Buffer.from(b64, 'base64'))).map(v => {
            const raw = v.getObjectId() ? v.getObjectId().getRawUuid_asU8() : undefined;
            return { field: v.getField(), object_id: raw && raw.length === 16 ? UUID.fromU8Array(raw).toString() : null,
                     message: v.getMessage(), code: v.getCode() };
        }));
        process.stdout.write(JSON.stringify({ offset: new Date(Date.UTC(2026, 9, 16)).getTimezoneOffset(), out }));`;
    const input = JSON.stringify(cases.map(c => Buffer.from(transaction(c).serializeBinary()).toString('base64')));
    const child = spawnSync(process.execPath, ['-e', script], { input, env: { ...process.env, TZ: tz }, encoding: 'utf-8' });
    if (child.status !== 0) throw new Error(`child under TZ=${tz} failed: ${child.stderr}`);
    return JSON.parse(child.stdout);
}

describe('trade after expiry (LM-687)', () => {
    it('runs every shared case', () => {
        expect(FIXTURE.trade_after_expiry.length).toBeGreaterThan(0);
        expect(FIXTURE.trade_after_expiry.length).toBe(FIXTURE.trade_after_expiry_case_count);
    });

    it.each(FIXTURE.trade_after_expiry.map(c => [c.id, c] as const))('%s', (_id, c) => {
        expect(actualViolations(c)).toEqual(c.violations);
    });

    // A JS Date could shift a day across zones; the rule compares calendar dates, so every zone agrees.
    it.each([['America/New_York', 240], ['Asia/Tokyo', -540]] as const)('gives the shared violations under TZ=%s',
        (tz, offset) => {
            const result = violationsUnderTz(tz, FIXTURE.trade_after_expiry);
            expect(result.offset).toBe(offset);
            expect(result.out).toEqual(FIXTURE.trade_after_expiry.map(c => c.violations));
        });

    it('names the shared constants', () => {
        expect(TRADE_DATE).toBe('trade_date');
        expect(TRADE_AFTER_EXPIRY).toBe("trade_date is after the option's expiry_date");
        expect(OPTION_TRADE_AFTER_EXPIRY).toBe('OPTION_TRADE_AFTER_EXPIRY');
    });
});
