/**
 * LM-522 — the yield convention contract.
 *
 * BondInput.yield_convention (3) is a YieldConventionProto with
 * COMPOUNDED = 0 (the default) and STREET = 1. STREET round-trips inside a
 * ValuationRequestProto, and request bytes written by v1.1.62 (before LM-522)
 * parse as COMPOUNDED.
 */

import * as fs from 'fs';
import * as path from 'path';
import { BondInput, ProductInput, YieldConventionProto } from './product_inputs_pb';
import { ValuationRequestProto } from './valuation_request_pb';

const OLD_REQUEST_HEX = path.resolve(__dirname, '../../../../../test-fixtures/wire/lm-509-request-v1.1.62.hex');

describe('LM-522 yield convention', () => {
    test('enum numbers', () => {
        expect(YieldConventionProto.COMPOUNDED).toBe(0);
        expect(YieldConventionProto.STREET).toBe(1);
    });

    test('STREET round-trips', () => {
        const request = new ValuationRequestProto().setProductInput(
            new ProductInput().setBond(new BondInput().setYieldConvention(YieldConventionProto.STREET)));
        const parsed = ValuationRequestProto.deserializeBinary(request.serializeBinary());
        expect(parsed.getProductInput()?.getBond()?.getYieldConvention()).toBe(YieldConventionProto.STREET);
        expect(parsed.getProductInput()?.getBond()?.getYieldConvention()).toBe(1);
    });

    test('v1.1.62 request bytes read COMPOUNDED', () => {
        const bytes = Uint8Array.from(Buffer.from(fs.readFileSync(OLD_REQUEST_HEX, 'utf8').trim(), 'hex'));
        const parsed = ValuationRequestProto.deserializeBinary(bytes);
        expect(parsed.getProductInput()?.hasBond()).toBe(true);
        expect(parsed.getProductInput()?.getBond()?.getYieldConvention()).toBe(YieldConventionProto.COMPOUNDED);
        expect(parsed.getProductInput()?.getBond()?.getYieldConvention()).toBe(0);
    });
});
