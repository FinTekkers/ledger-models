// LM-686: contractMultiplier is 1 for every non-option and the option's
// multiplier for an option; an option with no usable multiplier is the typed
// input error. Also: PriceProto.source_reference and ProductInput.option
// round-trip through bytes. Parity with Java's ContractMultiplierTest.

import { Decimal } from 'decimal.js';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { PriceSourceProto } from '../../../fintekkers/models/price/price_source_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import {
    BondDetailsProto, CashDetailsProto, EquityDetailsProto, OptionDetailsProto, SecurityProto,
} from '../../../fintekkers/models/security/security_pb';
import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { OptionInput, ProductInput } from '../../../fintekkers/requests/valuation/product_inputs_pb';
import { ModelValidationError } from '../errors';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { UUID } from '../utils/uuid';
import { contractMultiplier, OPTION_MULTIPLIER_INVALID } from './contract_multiplier';
import { OPTION_MULTIPLIER_MISSING } from './option_rules';

const OPTION_ID = '68600000-0000-4000-8000-000000000001';

function dec(value: string): DecimalValueProto {
    return encodeDecimal(parseDecimalString(value));
}

/** The AMZN 265 call expiring 2026-10-16, with `multiplier`. */
function amazonCall(multiplier: DecimalValueProto | undefined): SecurityProto {
    const details = new OptionDetailsProto()
        .setOptionType(OptionDetailsProto.OptionType.CALL)
        .setStrike(dec('265'))
        .setExpiryDate(new LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setSettlementType(OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new SecurityProto().setIsLink(true).setUuid(UUID.random().toUUIDProto()))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(ProductTypeProto.COMMON_STOCK);
    if (multiplier) details.setMultiplier(multiplier);
    return new SecurityProto()
        .setUuid(new UUID(UUID.fromString(OPTION_ID)).toUUIDProto())
        .setProductType(ProductTypeProto.EQUITY_VANILLA)
        .setOptionDetails(details);
}

describe('contractMultiplier', () => {
    test.each([
        ['equity', new SecurityProto().setProductType(ProductTypeProto.COMMON_STOCK).setEquityDetails(new EquityDetailsProto())],
        ['bond', new SecurityProto().setProductType(ProductTypeProto.TREASURY_NOTE)
            .setBondDetails(new BondDetailsProto().setFaceValue(dec('1000')))],
        ['cash', new SecurityProto().setProductType(ProductTypeProto.CURRENCY).setCashDetails(new CashDetailsProto())],
    ])('%s returns exactly 1', (_name, security) => {
        const m = contractMultiplier(security);
        expect(m).toEqual(new Decimal(1));
        expect(m.toFixed()).toBe('1');
    });

    test('an option returns its multiplier', () => {
        expect(contractMultiplier(amazonCall(dec('100'))).toFixed()).toBe('100');
        expect(contractMultiplier(amazonCall(dec('102'))).toFixed()).toBe('102');
    });

    function onlyViolationCode(security: SecurityProto): string {
        let caught: unknown;
        try {
            contractMultiplier(security);
        } catch (e) {
            caught = e;
        }
        // The typed input error, never a plain Error.
        expect(caught).toBeInstanceOf(ModelValidationError);
        const e = caught as ModelValidationError;
        expect(e.violations).toHaveLength(1);
        expect(e.field).toBe('option_details.multiplier');
        expect(e.objectId).toBe(OPTION_ID);
        expect(e.violations[0].getMessage()).not.toBe('');
        return e.violations[0].getCode();
    }

    test('an option with no multiplier raises the typed input error', () => {
        expect(onlyViolationCode(amazonCall(undefined))).toBe(OPTION_MULTIPLIER_MISSING);
        expect(onlyViolationCode(amazonCall(new DecimalValueProto()))).toBe(OPTION_MULTIPLIER_MISSING);
        // An option product type with no option_details.
        const noDetails = amazonCall(dec('100'));
        noDetails.clearOptionDetails();
        expect(onlyViolationCode(noDetails)).toBe(OPTION_MULTIPLIER_MISSING);
    });

    test.each(['0', '0.00', '-100'])('multiplier %s raises the same typed input error', value => {
        expect(onlyViolationCode(amazonCall(dec(value)))).toBe(OPTION_MULTIPLIER_INVALID);
    });
});

describe('LM-686 round trips', () => {
    test('PriceProto.source_reference round-trips', () => {
        const price = new PriceProto().setPrice(dec('1.42')).setPriceSource(PriceSourceProto.QUOTE)
            .setSourceReference('broker ticket 4417');
        const back = PriceProto.deserializeBinary(price.serializeBinary());
        expect(back.hasSourceReference()).toBe(true);
        expect(back.getSourceReference()).toBe('broker ticket 4417');
    });

    test('a PriceProto without source_reference reads as unset', () => {
        const back = PriceProto.deserializeBinary(new PriceProto().setPrice(dec('1.42')).serializeBinary());
        expect(back.hasSourceReference()).toBe(false);
    });

    test('ProductInput.option with unit_price round-trips', () => {
        const input = new ProductInput().setOption(new OptionInput()
            .setSecurity(amazonCall(dec('100'))).setUnitPrice(dec('1.42')));
        const back = ProductInput.deserializeBinary(input.serializeBinary());
        expect(back.getInputCase()).toBe(ProductInput.InputCase.OPTION);
        expect(toCanonicalString(decodeDecimal(back.getOption()!.getUnitPrice()!))).toBe('1.42');
        expect(back.serializeBinary()).toEqual(input.serializeBinary());
    });
});
