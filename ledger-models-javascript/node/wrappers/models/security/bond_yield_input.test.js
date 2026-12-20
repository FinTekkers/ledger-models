"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-571: BondInput.yield_to_maturity (3), an optional decimal in the units of
 * YIELD_TO_MATURITY. Unset is distinct from 0, on the wire too; a yield-only
 * request passes checkProductInput; both clean_price and the yield set is one
 * field-level validation violation. TipsInput, FrnInput and MbsInput carry no
 * yield. See docs/adr/bond_yield_input.md.
 */
const product_inputs_1 = require("./product_inputs");
const errors_1 = require("../errors");
const decimal_1 = require("../utils/decimal");
const price_pb_1 = require("../../../fintekkers/models/price/price_pb");
const tax_lot_pb_1 = require("../../../fintekkers/models/position/tax_lot_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const coupon_frequency_pb_1 = require("../../../fintekkers/models/security/coupon_frequency_pb");
const coupon_type_pb_1 = require("../../../fintekkers/models/security/coupon_type_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const uuid_pb_1 = require("../../../fintekkers/models/util/uuid_pb");
const product_inputs_pb_1 = require("../../../fintekkers/requests/valuation/product_inputs_pb");
const FIELD = 'product_input.bond.yield_to_maturity';
const RAW_UUID = new Uint8Array(16);
RAW_UUID[14] = 0x02;
RAW_UUID[15] = 0x3b; // 571
const dec = (value) => (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value));
const canonical = (d) => d === undefined ? undefined : (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(d));
function treasuryNote() {
    return new security_pb_1.SecurityProto()
        .setUuid(new uuid_pb_1.UUIDProto().setRawUuid(RAW_UUID))
        .setProductType(product_type_pb_1.ProductTypeProto.TREASURY_NOTE)
        .setIssuerName('LM-571')
        .setBondDetails(new security_pb_1.BondDetailsProto()
        .setCouponRate(dec('9.25'))
        .setCouponType(coupon_type_pb_1.CouponTypeProto.FIXED)
        .setCouponFrequency(coupon_frequency_pb_1.CouponFrequencyProto.SEMIANNUALLY)
        .setFaceValue(dec('100')));
}
const lots = () => new product_inputs_pb_1.CostBasisInput().setLotsList([new tax_lot_pb_1.TaxLotProto()]);
const bond = (input) => new product_inputs_pb_1.ProductInput().setBond(input);
describe('LM-571 BondInput.yield_to_maturity', () => {
    test('unset is distinct from zero', () => {
        expect(new product_inputs_pb_1.BondInput().hasYieldToMaturity()).toBe(false);
        const zero = new product_inputs_pb_1.BondInput().setYieldToMaturity(dec('0'));
        expect(zero.hasYieldToMaturity()).toBe(true);
        expect(canonical(zero.getYieldToMaturity())).toBe('0');
    });
    test('a zero yield survives the wire; unset decodes as absent', () => {
        const zero = bond(new product_inputs_pb_1.BondInput().setSecurity(treasuryNote()).setYieldToMaturity(dec('0')));
        const back = product_inputs_pb_1.ProductInput.deserializeBinary(zero.serializeBinary()).getBond();
        expect(back.hasYieldToMaturity()).toBe(true);
        expect(canonical(back.getYieldToMaturity())).toBe('0');
        const unset = bond(new product_inputs_pb_1.BondInput().setSecurity(treasuryNote()).setCleanPrice(dec('85')));
        expect(product_inputs_pb_1.ProductInput.deserializeBinary(unset.serializeBinary()).getBond().hasYieldToMaturity()).toBe(false);
    });
    test('TipsInput, FrnInput and MbsInput have no yield', () => {
        for (const message of [new product_inputs_pb_1.TipsInput(), new product_inputs_pb_1.FrnInput(), new product_inputs_pb_1.MbsInput()]) {
            expect('hasYieldToMaturity' in message).toBe(false);
            expect('setYieldToMaturity' in message).toBe(false);
        }
    });
    test('a yield-only request passes, with and without lots', () => {
        const only = new product_inputs_pb_1.BondInput().setSecurity(treasuryNote()).setYieldToMaturity(dec('0.152529'));
        expect(() => (0, product_inputs_1.checkProductInput)(bond(only))).not.toThrow();
        expect(() => (0, product_inputs_1.checkProductInput)(bond(only.clone().setCostBasis(lots())))).not.toThrow();
    });
    test.each([['85', '0.152529'], ['0', '0']])('price %s and yield %s set is one validation violation', (price, yld) => {
        const both = bond(new product_inputs_pb_1.BondInput().setSecurity(treasuryNote()).setCleanPrice(dec(price)).setYieldToMaturity(dec(yld)));
        let caught;
        try {
            (0, product_inputs_1.checkProductInput)(both);
        }
        catch (e) {
            caught = e;
        }
        expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
        expect(caught).not.toBeInstanceOf(errors_1.MissingMarketDataError);
        const violations = caught.violations;
        expect(violations).toHaveLength(1);
        expect(violations[0].getField()).toBe(FIELD);
        expect(Array.from(violations[0].getObjectId().getRawUuid_asU8())).toEqual(Array.from(RAW_UUID));
        expect(violations[0].getMessage()).toContain('clean_price and yield_to_maturity are both set');
    });
    test('price-only and price-plus-lots requests keep their meaning', () => {
        const built = (0, product_inputs_1.forSecurity)(treasuryNote(), new price_pb_1.PriceProto().setPrice(dec('85')));
        expect(built.getBond().hasCleanPrice()).toBe(true);
        expect(built.getBond().hasYieldToMaturity()).toBe(false);
        expect(() => (0, product_inputs_1.checkProductInput)(bond(built.getBond().clone().setCostBasis(lots())))).not.toThrow();
    });
});
//# sourceMappingURL=bond_yield_input.test.js.map