/**
 * LM-676 metric 2: dividend_rules returns the exact field-level violations of
 * every case in ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json,
 * with BigInt maths. Parity with Java DividendRulesTest, Python
 * test_dividend_rules.py and Rust dividend_rules_test.rs.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
    DividendProto, DividendTaxSplitProto, DividendTaxTypeProto,
} from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { UUIDProto } from '../../../fintekkers/models/util/uuid_pb';
import { ModelValidationError } from '../errors';
import { encodeDecimal, parseDecimalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import { AMOUNT, amountPerShare, requireValid, validate } from './dividend_rules';

type Case = { name: string; amount: string | null; splits: (string | null)[]; violations: string[] };

const CASES: Case[] = JSON.parse(fs.readFileSync(path.resolve(
    __dirname, '../../../../../ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json'), 'utf-8')).cases;
const ID = '00000000-0000-4000-8000-000000000676';

function build(c: Case): DividendProto {
    const proto = new DividendProto().setUuid(new UUID(UUID.fromString(ID)).toUUIDProto());
    if (c.amount !== null) proto.setAmount(encodeDecimal(parseDecimalString(c.amount)));
    proto.setTaxSplitsList(c.splits.map((s) => {
        const split = new DividendTaxSplitProto().setTaxType(DividendTaxTypeProto.ORDINARY);
        return s === null ? split : split.setAmountPerShare(encodeDecimal(parseDecimalString(s)));
    }));
    return proto;
}

const fields = (violations: ReadonlyArray<{ getField(): string }>) => violations.map((v) => v.getField());

test('every golden case gives its exact violations', () => {
    let ran = 0;
    for (const c of CASES) {
        const violations = validate(build(c));
        expect([c.name, fields(violations)]).toEqual([c.name, c.violations]);
        for (const v of violations) {
            expect([c.name, UUID.fromU8Array(v.getObjectId()!.getRawUuid_asU8()).toString()]).toEqual([c.name, ID]);
        }
        ran++;
    }
    expect(ran).toBe(CASES.length);
    expect(ran).toBeGreaterThanOrEqual(10);
});

test('null, undefined and empty are valid', () => {
    expect(validate(null)).toEqual([]);
    expect(validate(undefined)).toEqual([]);
    expect(validate(new DividendProto())).toEqual([]);
    expect(() => requireValid(null)).not.toThrow();
});

test('requireValid throws the typed input error with every violation', () => {
    const proto = new DividendProto().setTaxSplitsList([
        new DividendTaxSplitProto().setAmountPerShare(encodeDecimal(parseDecimalString('0.30'))),
        new DividendTaxSplitProto(),
    ]);
    let error: unknown;
    try {
        requireValid(proto);
    } catch (e) {
        error = e;
    }
    expect(error).toBeInstanceOf(ModelValidationError);
    expect(fields((error as ModelValidationError).violations)).toEqual([AMOUNT, amountPerShare(1)]);
});

test('an unreadable decimal is a violation, never a throw', () => {
    const overScale = () => new DecimalValueProto().setUnscaledValue(new Uint8Array([1])).setScale(5000);
    const proto = new DividendProto().setAmount(overScale())
        .setTaxSplitsList([new DividendTaxSplitProto().setAmountPerShare(overScale())])
        .setUuid(new UUIDProto());
    const violations = validate(proto);
    expect(fields(violations)).toEqual([AMOUNT, amountPerShare(0)]);
    expect(violations[0].hasObjectId()).toBe(false);
});
