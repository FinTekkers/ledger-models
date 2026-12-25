/**
 * LM-685: option contract rules and the OSI builder, driven by the shared
 * golden cases in test-fixtures/golden/lm-685.json (also read by Java
 * OptionRulesFixtureTest, Python test_option_rules.py and Rust
 * tests/option_rules.rs, so codes and fields agree in all four languages).
 * Every case goes through bytes and the public security_rules `validate`.
 * A missing fixture fails at load; it is never skipped.
 */
import * as fs from 'fs';
import * as path from 'path';
import { IdentifierProto } from '../../../fintekkers/models/security/identifier/identifier_pb';
import { IdentifierTypeProto } from '../../../fintekkers/models/security/identifier/identifier_type_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import {
    BondDetailsProto, EquityDetailsProto, OptionDetailsProto, SecurityProto,
} from '../../../fintekkers/models/security/security_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import * as optionRules from './option_rules';
import { activeProductTypes, isDescendantOf } from './product_hierarchy';
import { validate } from './security_rules';

type Violation = { code: string; field: string };
type OptionSpec = Record<string, string | null>;
type Identifier = { type: string; value: string };
type Case = {
    id: string;
    product_type?: string;
    identifiers?: Identifier[];
    option?: OptionSpec | null;
    expected_osi: string | null;
    expected: Violation[];
};
type NonOptionCase = {
    id: string;
    product_type: string;
    equity?: boolean;
    bond?: Record<string, string>;
    expected: Violation[];
};
type Fixture = {
    security_uuid: string;
    case_count: number;
    non_option_case_count: number;
    base: { product_type: string; option: OptionSpec; identifiers: Identifier[] };
    cases: Case[];
    non_option_cases: NonOptionCase[];
};

const FIXTURE_PATH = path.resolve(__dirname, '../../../../../test-fixtures/golden/lm-685.json');
const FIXTURE: Fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));

function enumValue<T extends Record<string, string | number>>(e: T, name: string): T[keyof T] {
    if (!Object.prototype.hasOwnProperty.call(e, name)) throw new Error(`no enum value ${name}`);
    return e[name as keyof T];
}

function date(text: string): LocalDateProto {
    const [year, month, day] = text.split('-').map(Number);
    return new LocalDateProto().setYear(year).setMonth(month).setDay(day);
}

function uuidProto(text: string) {
    return new UUID(UUID.fromString(text)).toUUIDProto();
}

function option(spec: OptionSpec): OptionDetailsProto {
    const o = new OptionDetailsProto()
        .setOptionType(enumValue(OptionDetailsProto.OptionType, spec.option_type as string))
        .setExerciseStyle(enumValue(OptionDetailsProto.ExerciseStyle, spec.exercise_style as string))
        .setSettlementType(enumValue(OptionDetailsProto.SettlementType, spec.settlement_type as string))
        .setUnderlierProductType(enumValue(ProductTypeProto, spec.underlier_product_type as string))
        .setRootSymbol(spec.root_symbol as string);
    if (spec.strike !== null) o.setStrike(encodeDecimal(parseDecimalString(spec.strike)));
    if (spec.multiplier !== null) o.setMultiplier(encodeDecimal(parseDecimalString(spec.multiplier)));
    if (spec.expiry_date !== null) o.setExpiryDate(date(spec.expiry_date));
    if (spec.underlier !== null) {
        const link = new SecurityProto().setIsLink(true);
        if (spec.underlier !== '') link.setUuid(uuidProto(spec.underlier));
        o.setUnderlier(link);
    }
    return o;
}

function optionSecurity(c: Case): SecurityProto {
    const base = FIXTURE.base;
    const proto = new SecurityProto()
        .setUuid(uuidProto(FIXTURE.security_uuid))
        .setProductType(enumValue(ProductTypeProto, c.product_type ?? base.product_type));
    proto.setIdentifiersList((c.identifiers ?? base.identifiers).map((i) => new IdentifierProto()
        .setIdentifierType(enumValue(IdentifierTypeProto, i.type))
        .setIdentifierValue(i.value)));
    if (c.option === null) return proto;
    return proto.setOptionDetails(option({ ...base.option, ...(c.option ?? {}) }));
}

function nonOptionSecurity(c: NonOptionCase): SecurityProto {
    const proto = new SecurityProto()
        .setUuid(uuidProto(FIXTURE.security_uuid))
        .setProductType(enumValue(ProductTypeProto, c.product_type));
    if (c.equity) proto.setEquityDetails(new EquityDetailsProto());
    if (c.bond) {
        proto.setBondDetails(new BondDetailsProto()
            .setFaceValue(encodeDecimal(parseDecimalString(c.bond.face_value)))
            .setCouponRate(encodeDecimal(parseDecimalString(c.bond.coupon_rate)))
            .setIssueDate(date(c.bond.issue_date))
            .setMaturityDate(date(c.bond.maturity_date)));
    }
    return proto;
}

const roundTrip = (proto: SecurityProto) => SecurityProto.deserializeBinary(proto.serializeBinary());

function expectExactly(violations: FieldViolationProto[], expected: Violation[]): void {
    expect(violations.map((v) => ({ code: v.getCode(), field: v.getField() }))).toEqual(expected);
    for (const v of violations) {
        expect(v.getMessage()).not.toBe('');
        expect(UUID.fromU8Array(v.getObjectId()!.getRawUuid_asU8()).toString()).toBe(FIXTURE.security_uuid);
    }
}

// ---------- guardrail 2: the fixture runs whole, never skipped ----------

test('the fixture counts match the cases run, and every code has a case', () => {
    expect(fs.existsSync(FIXTURE_PATH)).toBe(true);
    expect(FIXTURE.cases).toHaveLength(FIXTURE.case_count);
    expect(FIXTURE.non_option_cases).toHaveLength(FIXTURE.non_option_case_count);
    expect(new Set(FIXTURE.cases.map((c) => c.id)).size).toBe(FIXTURE.cases.length);
    const covered = new Set(FIXTURE.cases.flatMap((c) => c.expected.map((v) => v.code)));
    const codes = (Object.values(optionRules) as unknown[])
        .filter((v): v is string => typeof v === 'string' && v.startsWith('OPTION_'));
    expect([...covered].sort()).toEqual([...codes].sort());
});

// ---------- metric 1: the AMZN 265 call ----------

test('the AMZN 265 call round-trips, validates and builds its OSI', () => {
    const amzn = FIXTURE.cases.find((c) => c.id === 'amzn_265c')!;
    const parsed = roundTrip(optionSecurity(amzn));
    expect(parsed.getNonBondDetailsCase()).toBe(SecurityProto.NonBondDetailsCase.OPTION_DETAILS);
    expect(parsed.getProductType()).toBe(ProductTypeProto.EQUITY_VANILLA);
    expect(toCanonicalString(decodeDecimal(parsed.getOptionDetails()!.getStrike()!))).toBe('265');
    expect(toCanonicalString(decodeDecimal(parsed.getOptionDetails()!.getMultiplier()!))).toBe('100');
    expect(validate(parsed)).toEqual([]);
    expect(optionRules.buildOsiSymbol(parsed.getOptionDetails()!)).toBe('AMZN  261016C00265000');
});

test('EQUITY_VANILLA is active under OPTION in the loaded hierarchy', () => {
    expect(activeProductTypes()).toContain('EQUITY_VANILLA');
    expect(isDescendantOf('EQUITY_VANILLA', 'OPTION')).toBe(true);
});

// ---------- metrics 2 and 3, guardrails 2-4: every golden case ----------

test.each(FIXTURE.cases.map((c) => [c.id, c] as const))('golden case %s', (_id, c) => {
    const parsed = roundTrip(optionSecurity(c));
    expectExactly(validate(parsed), c.expected);
    const details = parsed.getOptionDetails();
    if (details) expect(optionRules.buildOsiSymbol(details) ?? null).toBe(c.expected_osi);
});

// ---------- guardrail 1: no new rule fires on a non-option ----------

test.each(FIXTURE.non_option_cases.map((c) => [c.id, c] as const))('non-option case %s is unchanged', (_id, c) => {
    const parsed = roundTrip(nonOptionSecurity(c));
    expect(optionRules.optionViolations(parsed, undefined)).toEqual([]);
    expectExactly(validate(parsed), c.expected);
});

test('the builder returns undefined for an empty option', () => {
    expect(optionRules.buildOsiSymbol(new OptionDetailsProto())).toBeUndefined();
});
