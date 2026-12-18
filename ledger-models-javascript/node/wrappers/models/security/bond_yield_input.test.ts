/**
 * LM-571: BondInput.yield_to_maturity (3), an optional decimal in the units of
 * YIELD_TO_MATURITY. Unset is distinct from 0, on the wire too; a yield-only
 * request passes checkProductInput; both clean_price and the yield set is one
 * field-level validation violation. TipsInput, FrnInput and MbsInput carry no
 * yield. See docs/adr/bond_yield_input.md.
 */
import { checkProductInput, forSecurity } from './product_inputs';
import { MissingMarketDataError, ModelValidationError } from '../errors';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { TaxLotProto } from '../../../fintekkers/models/position/tax_lot_pb';
import { BondDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { CouponFrequencyProto } from '../../../fintekkers/models/security/coupon_frequency_pb';
import { CouponTypeProto } from '../../../fintekkers/models/security/coupon_type_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { UUIDProto } from '../../../fintekkers/models/util/uuid_pb';
import {
  BondInput, CostBasisInput, FrnInput, MbsInput, ProductInput, TipsInput,
} from '../../../fintekkers/requests/valuation/product_inputs_pb';

const FIELD = 'product_input.bond.yield_to_maturity';
const RAW_UUID = new Uint8Array(16);
RAW_UUID[14] = 0x02;
RAW_UUID[15] = 0x3b; // 571

const dec = (value: string): DecimalValueProto => encodeDecimal(parseDecimalString(value));
const canonical = (d: DecimalValueProto | undefined): string | undefined =>
  d === undefined ? undefined : toCanonicalString(decodeDecimal(d));

function treasuryNote(): SecurityProto {
  return new SecurityProto()
    .setUuid(new UUIDProto().setRawUuid(RAW_UUID))
    .setProductType(ProductTypeProto.TREASURY_NOTE)
    .setIssuerName('LM-571')
    .setBondDetails(new BondDetailsProto()
      .setCouponRate(dec('9.25'))
      .setCouponType(CouponTypeProto.FIXED)
      .setCouponFrequency(CouponFrequencyProto.SEMIANNUALLY)
      .setFaceValue(dec('100')));
}

const lots = (): CostBasisInput => new CostBasisInput().setLotsList([new TaxLotProto()]);
const bond = (input: BondInput): ProductInput => new ProductInput().setBond(input);

describe('LM-571 BondInput.yield_to_maturity', () => {
  test('unset is distinct from zero', () => {
    expect(new BondInput().hasYieldToMaturity()).toBe(false);
    const zero = new BondInput().setYieldToMaturity(dec('0'));
    expect(zero.hasYieldToMaturity()).toBe(true);
    expect(canonical(zero.getYieldToMaturity())).toBe('0');
  });

  test('a zero yield survives the wire; unset decodes as absent', () => {
    const zero = bond(new BondInput().setSecurity(treasuryNote()).setYieldToMaturity(dec('0')));
    const back = ProductInput.deserializeBinary(zero.serializeBinary()).getBond()!;
    expect(back.hasYieldToMaturity()).toBe(true);
    expect(canonical(back.getYieldToMaturity())).toBe('0');
    const unset = bond(new BondInput().setSecurity(treasuryNote()).setCleanPrice(dec('85')));
    expect(ProductInput.deserializeBinary(unset.serializeBinary()).getBond()!.hasYieldToMaturity()).toBe(false);
  });

  test('TipsInput, FrnInput and MbsInput have no yield', () => {
    for (const message of [new TipsInput(), new FrnInput(), new MbsInput()]) {
      expect('hasYieldToMaturity' in message).toBe(false);
      expect('setYieldToMaturity' in message).toBe(false);
    }
  });

  test('a yield-only request passes, with and without lots', () => {
    const only = new BondInput().setSecurity(treasuryNote()).setYieldToMaturity(dec('0.152529'));
    expect(() => checkProductInput(bond(only))).not.toThrow();
    expect(() => checkProductInput(bond(only.clone().setCostBasis(lots())))).not.toThrow();
  });

  test.each([['85', '0.152529'], ['0', '0']])('price %s and yield %s set is one validation violation', (price, yld) => {
    const both = bond(new BondInput().setSecurity(treasuryNote()).setCleanPrice(dec(price)).setYieldToMaturity(dec(yld)));
    let caught: unknown;
    try {
      checkProductInput(both);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ModelValidationError);
    expect(caught).not.toBeInstanceOf(MissingMarketDataError);
    const violations = (caught as ModelValidationError).violations;
    expect(violations).toHaveLength(1);
    expect(violations[0].getField()).toBe(FIELD);
    expect(Array.from(violations[0].getObjectId()!.getRawUuid_asU8())).toEqual(Array.from(RAW_UUID));
    expect(violations[0].getMessage()).toContain('clean_price and yield_to_maturity are both set');
  });

  test('price-only and price-plus-lots requests keep their meaning', () => {
    const built = forSecurity(treasuryNote(), new PriceProto().setPrice(dec('85')));
    expect(built.getBond()!.hasCleanPrice()).toBe(true);
    expect(built.getBond()!.hasYieldToMaturity()).toBe(false);
    expect(() => checkProductInput(bond(built.getBond()!.clone().setCostBasis(lots())))).not.toThrow();
  });
});
