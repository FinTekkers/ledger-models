"use strict";
// LM-686: contractMultiplier is 1 for every non-option and the option's
// multiplier for an option; an option with no usable multiplier is the typed
// input error. Also: PriceProto.source_reference and ProductInput.option
// round-trip through bytes. Parity with Java's ContractMultiplierTest.
Object.defineProperty(exports, "__esModule", { value: true });
const decimal_js_1 = require("decimal.js");
const price_pb_1 = require("../../../fintekkers/models/price/price_pb");
const price_source_pb_1 = require("../../../fintekkers/models/price/price_source_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const decimal_value_pb_1 = require("../../../fintekkers/models/util/decimal_value_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const product_inputs_pb_1 = require("../../../fintekkers/requests/valuation/product_inputs_pb");
const errors_1 = require("../errors");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const contract_multiplier_1 = require("./contract_multiplier");
const option_rules_1 = require("./option_rules");
const OPTION_ID = '68600000-0000-4000-8000-000000000001';
function dec(value) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value));
}
/** The AMZN 265 call expiring 2026-10-16, with `multiplier`. */
function amazonCall(multiplier) {
    const details = new security_pb_1.OptionDetailsProto()
        .setOptionType(security_pb_1.OptionDetailsProto.OptionType.CALL)
        .setStrike(dec('265'))
        .setExpiryDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(security_pb_1.OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setSettlementType(security_pb_1.OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuid_1.UUID.random().toUUIDProto()))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK);
    if (multiplier)
        details.setMultiplier(multiplier);
    return new security_pb_1.SecurityProto()
        .setUuid(new uuid_1.UUID(uuid_1.UUID.fromString(OPTION_ID)).toUUIDProto())
        .setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)
        .setOptionDetails(details);
}
describe('contractMultiplier', () => {
    test.each([
        ['equity', new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK).setEquityDetails(new security_pb_1.EquityDetailsProto())],
        ['bond', new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.TREASURY_NOTE)
                .setBondDetails(new security_pb_1.BondDetailsProto().setFaceValue(dec('1000')))],
        ['cash', new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.CURRENCY).setCashDetails(new security_pb_1.CashDetailsProto())],
    ])('%s returns exactly 1', (_name, security) => {
        const m = (0, contract_multiplier_1.contractMultiplier)(security);
        expect(m).toEqual(new decimal_js_1.Decimal(1));
        expect(m.toFixed()).toBe('1');
    });
    test('an option returns its multiplier', () => {
        expect((0, contract_multiplier_1.contractMultiplier)(amazonCall(dec('100'))).toFixed()).toBe('100');
        expect((0, contract_multiplier_1.contractMultiplier)(amazonCall(dec('102'))).toFixed()).toBe('102');
    });
    function onlyViolationCode(security) {
        let caught;
        try {
            (0, contract_multiplier_1.contractMultiplier)(security);
        }
        catch (e) {
            caught = e;
        }
        // The typed input error, never a plain Error.
        expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
        const e = caught;
        expect(e.violations).toHaveLength(1);
        expect(e.field).toBe('option_details.multiplier');
        expect(e.objectId).toBe(OPTION_ID);
        expect(e.violations[0].getMessage()).not.toBe('');
        return e.violations[0].getCode();
    }
    test('an option with no multiplier raises the typed input error', () => {
        expect(onlyViolationCode(amazonCall(undefined))).toBe(option_rules_1.OPTION_MULTIPLIER_MISSING);
        expect(onlyViolationCode(amazonCall(new decimal_value_pb_1.DecimalValueProto()))).toBe(option_rules_1.OPTION_MULTIPLIER_MISSING);
        // An option product type with no option_details.
        const noDetails = amazonCall(dec('100'));
        noDetails.clearOptionDetails();
        expect(onlyViolationCode(noDetails)).toBe(option_rules_1.OPTION_MULTIPLIER_MISSING);
    });
    test.each(['0', '0.00', '-100'])('multiplier %s raises the same typed input error', value => {
        expect(onlyViolationCode(amazonCall(dec(value)))).toBe(contract_multiplier_1.OPTION_MULTIPLIER_INVALID);
    });
});
describe('LM-686 round trips', () => {
    test('PriceProto.source_reference round-trips', () => {
        const price = new price_pb_1.PriceProto().setPrice(dec('1.42')).setPriceSource(price_source_pb_1.PriceSourceProto.QUOTE)
            .setSourceReference('broker ticket 4417');
        const back = price_pb_1.PriceProto.deserializeBinary(price.serializeBinary());
        expect(back.hasSourceReference()).toBe(true);
        expect(back.getSourceReference()).toBe('broker ticket 4417');
    });
    test('a PriceProto without source_reference reads as unset', () => {
        const back = price_pb_1.PriceProto.deserializeBinary(new price_pb_1.PriceProto().setPrice(dec('1.42')).serializeBinary());
        expect(back.hasSourceReference()).toBe(false);
    });
    test('ProductInput.option with unit_price round-trips', () => {
        const input = new product_inputs_pb_1.ProductInput().setOption(new product_inputs_pb_1.OptionInput()
            .setSecurity(amazonCall(dec('100'))).setUnitPrice(dec('1.42')));
        const back = product_inputs_pb_1.ProductInput.deserializeBinary(input.serializeBinary());
        expect(back.getInputCase()).toBe(product_inputs_pb_1.ProductInput.InputCase.OPTION);
        expect((0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(back.getOption().getUnitPrice()))).toBe('1.42');
        expect(back.serializeBinary()).toEqual(input.serializeBinary());
    });
});
//# sourceMappingURL=contract_multiplier.test.js.map