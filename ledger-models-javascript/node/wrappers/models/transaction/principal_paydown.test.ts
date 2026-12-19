/**
 * LM-589 metrics 3 and 4: principalPaydownAmount against the shared golden
 * cases. Parity with Java PrincipalPaydownTest, Python test_principal_paydown.py
 * and Rust principal_paydown_test.rs.
 *
 * Cases live in ledger-models-protos/fixtures/principal_paydown_golden_cases.json;
 * expected values come from that file only, never from the code under test.
 */
import * as fs from 'fs';
import * as path from 'path';
import Decimal from 'decimal.js';
import { ModelValidationError } from '../errors';
import { principalPaydownAmount } from './principal_paydown';

const FIXTURE = JSON.parse(fs.readFileSync(path.resolve(
    __dirname, '../../../../../ledger-models-protos/fixtures/principal_paydown_golden_cases.json'), 'utf-8'));

type Case = Record<string, string | null>;

const decimal = (c: Case, key: string) => (c[key] == null ? null : new Decimal(c[key] as string));

const amount = (c: Case) =>
    principalPaydownAmount(decimal(c, 'current_face'), decimal(c, 'old_factor'), decimal(c, 'new_factor'));

const CASES: Case[] = FIXTURE.cases;
const ERROR_CASES: Case[] = FIXTURE.error_cases;

describe('principalPaydownAmount golden cases', () => {
    test.each(CASES)('$id', (c) => {
        const result = amount(c);

        expect(result.equals(c.amount as string)).toBe(true);
        expect(result.toFixed()).toBe(c.amount);
    });
});

describe('principalPaydownAmount bad input', () => {
    test.each(ERROR_CASES)('$id', (c) => {
        let error: unknown;
        try {
            amount(c);
        } catch (e) {
            error = e;
        }

        expect(error).toBeInstanceOf(ModelValidationError);
        const typed = error as ModelValidationError;
        expect(typed.field).toBe(c.field);
        expect(typed.violations).toHaveLength(1);
    });
});
