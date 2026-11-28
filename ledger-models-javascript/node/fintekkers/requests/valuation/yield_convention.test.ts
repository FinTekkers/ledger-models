/**
 * LM-522, moved by LM-527 — the yield convention contract.
 *
 * BondInput.yield_convention (30) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips, an unset
 * field reads COMPOUNDED, and request bytes written by v1.1.62 (before LM-522)
 * parse with product_input.bond reading COMPOUNDED.
 */

import * as fs from 'fs';
import * as path from 'path';
import { BondInput, YieldConventionProto } from './product_inputs_pb';
import { ValuationRequestProto } from './valuation_request_pb';

const OLD_REQUEST_HEX = path.resolve(__dirname, '../../../../../test-fixtures/wire/lm-509-request-v1.1.62.hex');

describe('LM-522 yield convention', () => {
    test('enum numbers', () => {
        expect(YieldConventionProto.COMPOUNDED).toBe(0);
        expect(YieldConventionProto.STREET).toBe(1);
    });

    test('STREET round-trips on BondInput', () => {
        const bond = new BondInput().setYieldConvention(YieldConventionProto.STREET);
        const parsed = BondInput.deserializeBinary(bond.serializeBinary());
        expect(parsed.getYieldConvention()).toBe(YieldConventionProto.STREET);
        expect(parsed.getYieldConvention()).toBe(1);
    });

    test('unset reads COMPOUNDED', () => {
        const parsed = BondInput.deserializeBinary(new BondInput().serializeBinary());
        expect(parsed.getYieldConvention()).toBe(YieldConventionProto.COMPOUNDED);
        expect(parsed.getYieldConvention()).toBe(0);
    });

    test('v1.1.62 request bytes read COMPOUNDED', () => {
        const bytes = Uint8Array.from(Buffer.from(fs.readFileSync(OLD_REQUEST_HEX, 'utf8').trim(), 'hex'));
        const parsed = ValuationRequestProto.deserializeBinary(bytes);
        const bond = parsed.getProductInput()?.getBond();
        expect(bond).toBeDefined();
        expect(bond!.getYieldConvention()).toBe(YieldConventionProto.COMPOUNDED);
        expect(bond!.getYieldConvention()).toBe(0);
    });
});
