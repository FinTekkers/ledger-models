"use strict";
// LM-691: OptionInput's caller-supplied market data (underlier_price,
// rate_curve, dividends), OptionInputsUsedProto, and the option input type's
// accepts kinds. Parity with Java's OptionMarketDataInputsTest. The .hex
// fixtures are shared with Java, Python and Rust.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const price_pb_1 = require("../../../fintekkers/models/price/price_pb");
const dividend_pb_1 = require("../../../fintekkers/models/security/corporate_action/dividend_pb");
const index_type_pb_1 = require("../../../fintekkers/models/security/index/index_type_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const product_inputs_pb_1 = require("../../../fintekkers/requests/valuation/product_inputs_pb");
const valuation_response_pb_1 = require("../../../fintekkers/requests/valuation/valuation_response_pb");
const decimal_1 = require("../utils/decimal");
const product_inputs_1 = require("./product_inputs");
const WIRE = path.resolve(__dirname, '../../../../../test-fixtures/wire/lm691-option-market-data');
const CATALOG = path.resolve(__dirname, '../../../../catalog/measures.json');
const NEW_KINDS = ['UNDERLIER_PRICE', 'RATE_CURVE', 'DIVIDENDS'];
function fixture(name) {
    return Uint8Array.from(Buffer.from(fs.readFileSync(path.join(WIRE, name), 'utf-8').trim(), 'hex'));
}
function dec(value) {
    return (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(value));
}
function text(d) {
    return (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(d));
}
function date(year, month, day) {
    return new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day);
}
function dividend(exDate, amount, projected) {
    return new product_inputs_pb_1.OptionDividendInput()
        .setDividend(new dividend_pb_1.DividendProto().setExDate(exDate).setAmount(dec(amount)))
        .setProjected(projected);
}
/** Announced 0.26 on 2027-02-09, then projected 0.26 on 2027-05-11. */
function twoDividends() {
    return [dividend(date(2027, 2, 9), '0.26', false), dividend(date(2027, 5, 11), '0.26', true)];
}
function amazonCall() {
    return new security_pb_1.SecurityProto()
        .setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)
        .setOptionDetails(new security_pb_1.OptionDetailsProto()
        .setOptionType(security_pb_1.OptionDetailsProto.OptionType.CALL)
        .setStrike(dec('265'))
        .setExpiryDate(date(2026, 10, 16))
        .setMultiplier(dec('100')));
}
function noneSet() {
    return new product_inputs_pb_1.ProductInput().setOption(new product_inputs_pb_1.OptionInput().setSecurity(amazonCall()).setUnitPrice(dec('1.42')));
}
function allSet() {
    const out = noneSet();
    out.getOption()
        .setUnderlierPrice(dec('187.42'))
        .setRateCurve(new product_inputs_pb_1.SecurityBasedCurveInput().setIndex(index_type_pb_1.IndexTypeProto.US_TREASURY).setReferenceDate(date(2026, 12, 24)))
        .setDividends(new product_inputs_pb_1.OptionDividendsInput().setDividendsList(twoDividends()));
    return out;
}
function roundTrip(input) {
    return product_inputs_pb_1.ProductInput.deserializeBinary(input.serializeBinary()).getOption();
}
describe('LM-691 metric 1: OptionInput round-trips, unset reads as unset', () => {
    test('all three fields round-trip', () => {
        const sent = allSet();
        const back = roundTrip(sent);
        expect(back.hasUnderlierPrice()).toBe(true);
        expect(text(back.getUnderlierPrice())).toBe('187.42');
        expect(back.hasRateCurve()).toBe(true);
        expect(back.getRateCurve().getIndex()).toBe(index_type_pb_1.IndexTypeProto.US_TREASURY);
        expect(back.hasDividends()).toBe(true);
        expect(back.getDividends().getDividendsList().map(d => d.toObject()))
            .toEqual(twoDividends().map(d => d.toObject()));
        expect(back.toObject()).toEqual(sent.getOption().toObject());
    });
    test('none set reads as unset, not zero or empty', () => {
        const back = roundTrip(noneSet());
        expect(back.hasUnderlierPrice()).toBe(false);
        expect(back.hasRateCurve()).toBe(false);
        expect(back.hasDividends()).toBe(false);
        expect(text(back.getUnitPrice())).toBe('1.42');
    });
    test('an empty dividends wrapper is present and empty', () => {
        const sent = noneSet();
        sent.getOption().setDividends(new product_inputs_pb_1.OptionDividendsInput());
        const back = roundTrip(sent);
        expect(back.hasDividends()).toBe(true);
        expect(back.getDividends().getDividendsList()).toHaveLength(0);
    });
});
describe('LM-691 metric 2: the inputs-used block', () => {
    test('round-trips with projected false and true', () => {
        const sent = new valuation_response_pb_1.ValuationResponseProto().setOptionInputsUsed(new valuation_response_pb_1.OptionInputsUsedProto().setDividendsList(twoDividends()).setPriceDate(date(2026, 12, 24)));
        const used = valuation_response_pb_1.ValuationResponseProto.deserializeBinary(sent.serializeBinary()).getOptionInputsUsed();
        const dividends = used.getDividendsList();
        expect(dividends).toHaveLength(2);
        expect(dividends[0].getProjected()).toBe(false);
        expect(dividends[1].getProjected()).toBe(true);
        expect(dividends[0].getDividend().getExDate().toObject()).toEqual({ year: 2027, month: 2, day: 9 });
        expect(dividends[1].getDividend().getExDate().toObject()).toEqual({ year: 2027, month: 5, day: 11 });
        expect(dividends.map(d => text(d.getDividend().getAmount()))).toEqual(['0.26', '0.26']);
        expect(used.getPriceDate().toObject()).toEqual({ year: 2026, month: 12, day: 24 });
        expect(used.toObject()).toEqual(sent.getOptionInputsUsed().toObject());
    });
});
describe('LM-691 metrics 1 and 2: the shared fixtures', () => {
    test('decode and re-encode to the same bytes', () => {
        const all = fixture('all-set.hex');
        const input = product_inputs_pb_1.ProductInput.deserializeBinary(all);
        const option = input.getOption();
        expect(option.hasUnderlierPrice() && option.hasRateCurve() && option.hasDividends()).toBe(true);
        expect(text(option.getUnderlierPrice())).toBe('187.42');
        expect(option.getRateCurve().getPointsList()).toHaveLength(2);
        expect(input.serializeBinary()).toEqual(all);
        const usedBytes = fixture('inputs-used.hex');
        const response = valuation_response_pb_1.ValuationResponseProto.deserializeBinary(usedBytes);
        const used = response.getOptionInputsUsed();
        expect(used.getDividendsList().map(d => d.toObject())).toEqual(twoDividends().map(d => d.toObject()));
        expect(used.getPriceDate().toObject()).toEqual({ year: 2026, month: 12, day: 24 });
        expect(response.serializeBinary()).toEqual(usedBytes);
    });
    test('guardrail 2: pre-LM-691 bytes decode unset, and none set encodes to them', () => {
        // none-set.hex was encoded by the bindings before LM-691.
        const before = fixture('none-set.hex');
        const old = product_inputs_pb_1.ProductInput.deserializeBinary(before);
        expect(old.getOption().hasUnderlierPrice()).toBe(false);
        expect(old.getOption().hasRateCurve()).toBe(false);
        expect(old.getOption().hasDividends()).toBe(false);
        const rebuilt = new product_inputs_pb_1.ProductInput().setOption(new product_inputs_pb_1.OptionInput()
            .setSecurity(new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)).setUnitPrice(dec('1.42')));
        expect(rebuilt.serializeBinary()).toEqual(before);
        expect(() => (0, product_inputs_1.checkProductInput)(old)).not.toThrow();
    });
    test('guardrail 2: an option with none of the new fields passes checkProductInput and forSecurity', () => {
        expect(() => (0, product_inputs_1.checkProductInput)(noneSet())).not.toThrow();
        const built = (0, product_inputs_1.forSecurity)(amazonCall(), new price_pb_1.PriceProto().setPrice(dec('1.42')));
        expect(built.getOption().hasUnderlierPrice()).toBe(false);
        expect(built.getOption().hasRateCurve()).toBe(false);
        expect(built.getOption().hasDividends()).toBe(false);
    });
});
describe("LM-691 metric 3: the option input type's market data", () => {
    test('marketDataFor an option has the three kinds', () => {
        expect((0, product_inputs_1.marketDataFor)(amazonCall())).toEqual(expect.arrayContaining(NEW_KINDS));
        expect((0, product_inputs_1.requiredMarketData)(amazonCall())).toEqual([]);
    });
    test('every kind has a field and a presence rule', () => {
        const none = noneSet();
        const all = allSet();
        for (const kind of product_inputs_1.MARKET_DATA_KINDS) {
            expect(product_inputs_1.FIELD_OF[kind]).toBeTruthy();
            expect((0, product_inputs_1.has)(none, kind)).toBe(false);
        }
        expect(product_inputs_1.FIELD_OF.UNDERLIER_PRICE).toBe('underlier_price');
        expect(product_inputs_1.FIELD_OF.RATE_CURVE).toBe('rate_curve');
        expect(product_inputs_1.FIELD_OF.DIVIDENDS).toBe('dividends');
        for (const kind of NEW_KINDS)
            expect((0, product_inputs_1.has)(all, kind)).toBe(true);
    });
    test('a kind in both requires and accepts is a registry error', () => {
        const section = {
            entries: [{ node: 'OPTION', input_type: 'option', requires: ['DIVIDENDS'], accepts: ['DIVIDENDS'] }],
            unpriced: [],
        };
        expect(() => (0, product_inputs_1.parseValuationInputTypes)(section)).toThrow(/DIVIDENDS/);
    });
});
describe("LM-691 metric 4: the option input type's measures", () => {
    // LM-689's option measures, written out (never read from the catalog).
    const LM689_MEASURES = [
        measure_pb_1.MeasureProto.MODEL_PRICE, measure_pb_1.MeasureProto.IMPLIED_VOLATILITY, measure_pb_1.MeasureProto.DELTA, measure_pb_1.MeasureProto.GAMMA,
        measure_pb_1.MeasureProto.VEGA, measure_pb_1.MeasureProto.THETA, measure_pb_1.MeasureProto.RHO, measure_pb_1.MeasureProto.DELTA_SHARES,
    ];
    test('the option input type reaches every LM-689 measure', () => {
        // Once the catalog marks them implemented (valuation-service VS-262) they
        // are returned; while implemented is false only MARKET_VALUE is.
        const measures = JSON.parse(fs.readFileSync(CATALOG, 'utf-8')).measures;
        expect((0, product_inputs_1.measuresForInputTypeIn)(measures, 'option')).toEqual([measure_pb_1.MeasureProto.MARKET_VALUE]);
        const switchedOn = measures.map(m => LM689_MEASURES.includes(measure_pb_1.MeasureProto[m.name]) ? Object.assign(Object.assign({}, m), { implemented: true }) : m);
        expect((0, product_inputs_1.measuresForInputTypeIn)(switchedOn, 'option')).toEqual([measure_pb_1.MeasureProto.MARKET_VALUE, ...LM689_MEASURES]);
    });
});
//# sourceMappingURL=option_market_data.test.js.map