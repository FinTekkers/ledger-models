// LM-690: the Pub 550 premium rule, shared per contract with the remainder on
// the last. The same cases as Java PremiumBasisAdjustmentTest.

import Decimal from 'decimal.js';
import { ModelValidationError } from '../errors';
import {
    allocatePremium, CLOSED_BEFORE, CLOSING, CONTRACTS, PREMIUM, premiumBasisAdjustment,
} from './premium_basis_adjustment';

describe('LM-690 metric 5: the premium shared per contract', () => {
    test('425.00 over 3 contracts is 141.66, 141.66, 141.68', () => {
        const shares = allocatePremium(new Decimal('425.00'), 3);
        expect(shares.map(s => s.toFixed(2))).toEqual(['141.66', '141.66', '141.68']);
    });

    test('closing 2 then 1 gives 283.32 then 141.68, summing to 425.00', () => {
        const first = premiumBasisAdjustment(true, new Decimal('425.00'), 3, 0, 2);
        const last = premiumBasisAdjustment(true, new Decimal('425.00'), 3, 2, 1);
        expect(first.eq('283.32')).toBe(true);
        expect(last.eq('141.68')).toBe(true);
        expect(first.plus(last).eq('425.00')).toBe(true);
    });

    test('2 of 3 calls written at 1.42 give +284; a put the same with its sign', () => {
        expect(premiumBasisAdjustment(true, new Decimal('426.00'), 3, 0, 2).eq(284)).toBe(true);
        expect(premiumBasisAdjustment(false, new Decimal('426.00'), 3, 0, 2).eq(-284)).toBe(true);
    });

    test.each([
        [null, 3, 0, 1, PREMIUM],
        ['-1', 3, 0, 1, PREMIUM],
        ['426', 0, 0, 1, CONTRACTS],
        ['426', 3, -1, 1, CLOSED_BEFORE],
        ['426', 3, 0, 0, CLOSING],
        ['426', 3, 2, 2, CLOSING],
    ])('premium %s, lot %s, closed before %s, closing %s raises on %s', (premium, lot, before, closing, field) => {
        let raised: unknown;
        try {
            premiumBasisAdjustment(true, premium == null ? null : new Decimal(premium), lot, before, closing);
        } catch (e) {
            raised = e;
        }
        expect(raised).toBeInstanceOf(ModelValidationError);
        expect((raised as ModelValidationError).field).toBe(field);
    });
});
