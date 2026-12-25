// LM-691: OptionInput's caller-supplied market data (underlier_price,
// rate_curve, dividends), OptionInputsUsedProto, and the option input type's
// accepts kinds. Parity with Java's OptionMarketDataInputsTest. The .hex
// fixtures are shared with Java, Python and Rust.

import * as fs from 'fs';
import * as path from 'path';
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { DividendProto } from '../../../fintekkers/models/security/corporate_action/dividend_pb';
import { IndexTypeProto } from '../../../fintekkers/models/security/index/index_type_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { OptionDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import {
  OptionDividendInput, OptionDividendsInput, OptionInput, ProductInput, SecurityBasedCurveInput,
} from '../../../fintekkers/requests/valuation/product_inputs_pb';
import { OptionInputsUsedProto, ValuationResponseProto } from '../../../fintekkers/requests/valuation/valuation_response_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import {
  checkProductInput, FIELD_OF, forSecurity, has, MARKET_DATA_KINDS, type MarketDataKind, marketDataFor,
  measuresForInputTypeIn, parseValuationInputTypes, requiredMarketData,
} from './product_inputs';

const WIRE = path.resolve(__dirname, '../../../../../test-fixtures/wire/lm691-option-market-data');
const CATALOG = path.resolve(__dirname, '../../../../catalog/measures.json');
const NEW_KINDS: MarketDataKind[] = ['UNDERLIER_PRICE', 'RATE_CURVE', 'DIVIDENDS'];

function fixture(name: string): Uint8Array {
  return Uint8Array.from(Buffer.from(fs.readFileSync(path.join(WIRE, name), 'utf-8').trim(), 'hex'));
}

function dec(value: string): DecimalValueProto {
  return encodeDecimal(parseDecimalString(value));
}

function text(d: DecimalValueProto | undefined): string {
  return toCanonicalString(decodeDecimal(d!));
}

function date(year: number, month: number, day: number): LocalDateProto {
  return new LocalDateProto().setYear(year).setMonth(month).setDay(day);
}

function dividend(exDate: LocalDateProto, amount: string, projected: boolean): OptionDividendInput {
  return new OptionDividendInput()
    .setDividend(new DividendProto().setExDate(exDate).setAmount(dec(amount)))
    .setProjected(projected);
}

/** Announced 0.26 on 2027-02-09, then projected 0.26 on 2027-05-11. */
function twoDividends(): OptionDividendInput[] {
  return [dividend(date(2027, 2, 9), '0.26', false), dividend(date(2027, 5, 11), '0.26', true)];
}

function amazonCall(): SecurityProto {
  return new SecurityProto()
    .setProductType(ProductTypeProto.EQUITY_VANILLA)
    .setOptionDetails(new OptionDetailsProto()
      .setOptionType(OptionDetailsProto.OptionType.CALL)
      .setStrike(dec('265'))
      .setExpiryDate(date(2026, 10, 16))
      .setMultiplier(dec('100')));
}

function noneSet(): ProductInput {
  return new ProductInput().setOption(new OptionInput().setSecurity(amazonCall()).setUnitPrice(dec('1.42')));
}

function allSet(): ProductInput {
  const out = noneSet();
  out.getOption()!
    .setUnderlierPrice(dec('187.42'))
    .setRateCurve(new SecurityBasedCurveInput().setIndex(IndexTypeProto.US_TREASURY).setReferenceDate(date(2026, 12, 24)))
    .setDividends(new OptionDividendsInput().setDividendsList(twoDividends()));
  return out;
}

function roundTrip(input: ProductInput): OptionInput {
  return ProductInput.deserializeBinary(input.serializeBinary()).getOption()!;
}

describe('LM-691 metric 1: OptionInput round-trips, unset reads as unset', () => {
  test('all three fields round-trip', () => {
    const sent = allSet();
    const back = roundTrip(sent);
    expect(back.hasUnderlierPrice()).toBe(true);
    expect(text(back.getUnderlierPrice())).toBe('187.42');
    expect(back.hasRateCurve()).toBe(true);
    expect(back.getRateCurve()!.getIndex()).toBe(IndexTypeProto.US_TREASURY);
    expect(back.hasDividends()).toBe(true);
    expect(back.getDividends()!.getDividendsList().map(d => d.toObject()))
      .toEqual(twoDividends().map(d => d.toObject()));
    expect(back.toObject()).toEqual(sent.getOption()!.toObject());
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
    sent.getOption()!.setDividends(new OptionDividendsInput());
    const back = roundTrip(sent);
    expect(back.hasDividends()).toBe(true);
    expect(back.getDividends()!.getDividendsList()).toHaveLength(0);
  });
});

describe('LM-691 metric 2: the inputs-used block', () => {
  test('round-trips with projected false and true', () => {
    const sent = new ValuationResponseProto().setOptionInputsUsed(
      new OptionInputsUsedProto().setDividendsList(twoDividends()).setPriceDate(date(2026, 12, 24)));
    const used = ValuationResponseProto.deserializeBinary(sent.serializeBinary()).getOptionInputsUsed()!;
    const dividends = used.getDividendsList();
    expect(dividends).toHaveLength(2);
    expect(dividends[0].getProjected()).toBe(false);
    expect(dividends[1].getProjected()).toBe(true);
    expect(dividends[0].getDividend()!.getExDate()!.toObject()).toEqual({ year: 2027, month: 2, day: 9 });
    expect(dividends[1].getDividend()!.getExDate()!.toObject()).toEqual({ year: 2027, month: 5, day: 11 });
    expect(dividends.map(d => text(d.getDividend()!.getAmount()))).toEqual(['0.26', '0.26']);
    expect(used.getPriceDate()!.toObject()).toEqual({ year: 2026, month: 12, day: 24 });
    expect(used.toObject()).toEqual(sent.getOptionInputsUsed()!.toObject());
  });
});

describe('LM-691 metrics 1 and 2: the shared fixtures', () => {
  test('decode and re-encode to the same bytes', () => {
    const all = fixture('all-set.hex');
    const input = ProductInput.deserializeBinary(all);
    const option = input.getOption()!;
    expect(option.hasUnderlierPrice() && option.hasRateCurve() && option.hasDividends()).toBe(true);
    expect(text(option.getUnderlierPrice())).toBe('187.42');
    expect(option.getRateCurve()!.getPointsList()).toHaveLength(2);
    expect(input.serializeBinary()).toEqual(all);

    const usedBytes = fixture('inputs-used.hex');
    const response = ValuationResponseProto.deserializeBinary(usedBytes);
    const used = response.getOptionInputsUsed()!;
    expect(used.getDividendsList().map(d => d.toObject())).toEqual(twoDividends().map(d => d.toObject()));
    expect(used.getPriceDate()!.toObject()).toEqual({ year: 2026, month: 12, day: 24 });
    expect(response.serializeBinary()).toEqual(usedBytes);
  });

  test('guardrail 2: pre-LM-691 bytes decode unset, and none set encodes to them', () => {
    // none-set.hex was encoded by the bindings before LM-691.
    const before = fixture('none-set.hex');
    const old = ProductInput.deserializeBinary(before);
    expect(old.getOption()!.hasUnderlierPrice()).toBe(false);
    expect(old.getOption()!.hasRateCurve()).toBe(false);
    expect(old.getOption()!.hasDividends()).toBe(false);
    const rebuilt = new ProductInput().setOption(new OptionInput()
      .setSecurity(new SecurityProto().setProductType(ProductTypeProto.EQUITY_VANILLA)).setUnitPrice(dec('1.42')));
    expect(rebuilt.serializeBinary()).toEqual(before);
    expect(() => checkProductInput(old)).not.toThrow();
  });

  test('guardrail 2: an option with none of the new fields passes checkProductInput and forSecurity', () => {
    expect(() => checkProductInput(noneSet())).not.toThrow();
    const built = forSecurity(amazonCall(), new PriceProto().setPrice(dec('1.42')));
    expect(built.getOption()!.hasUnderlierPrice()).toBe(false);
    expect(built.getOption()!.hasRateCurve()).toBe(false);
    expect(built.getOption()!.hasDividends()).toBe(false);
  });
});

describe("LM-691 metric 3: the option input type's market data", () => {
  test('marketDataFor an option has the three kinds', () => {
    expect(marketDataFor(amazonCall())).toEqual(expect.arrayContaining(NEW_KINDS));
    expect(requiredMarketData(amazonCall())).toEqual([]);
  });

  test('every kind has a field and a presence rule', () => {
    const none = noneSet();
    const all = allSet();
    for (const kind of MARKET_DATA_KINDS) {
      expect(FIELD_OF[kind]).toBeTruthy();
      expect(has(none, kind)).toBe(false);
    }
    expect(FIELD_OF.UNDERLIER_PRICE).toBe('underlier_price');
    expect(FIELD_OF.RATE_CURVE).toBe('rate_curve');
    expect(FIELD_OF.DIVIDENDS).toBe('dividends');
    for (const kind of NEW_KINDS) expect(has(all, kind)).toBe(true);
  });

  test('a kind in both requires and accepts is a registry error', () => {
    const section = {
      entries: [{ node: 'OPTION', input_type: 'option', requires: ['DIVIDENDS'], accepts: ['DIVIDENDS'] }],
      unpriced: [],
    };
    expect(() => parseValuationInputTypes(section)).toThrow(/DIVIDENDS/);
  });
});

describe("LM-691 metric 4: the option input type's measures", () => {
  // LM-689's option measures, written out (never read from the catalog).
  const LM689_MEASURES = [
    MeasureProto.MODEL_PRICE, MeasureProto.IMPLIED_VOLATILITY, MeasureProto.DELTA, MeasureProto.GAMMA,
    MeasureProto.VEGA, MeasureProto.THETA, MeasureProto.RHO, MeasureProto.DELTA_SHARES,
  ];

  test('the option input type reaches every LM-689 measure', () => {
    // Once the catalog marks them implemented (valuation-service VS-262) they
    // are returned; while implemented is false only MARKET_VALUE is.
    const measures = JSON.parse(fs.readFileSync(CATALOG, 'utf-8')).measures as Array<Record<string, unknown>>;
    expect(measuresForInputTypeIn(measures, 'option')).toEqual([MeasureProto.MARKET_VALUE]);
    const switchedOn = measures.map(m =>
      LM689_MEASURES.includes(MeasureProto[m.name as keyof typeof MeasureProto]) ? { ...m, implemented: true } : m);
    expect(measuresForInputTypeIn(switchedOn, 'option')).toEqual([MeasureProto.MARKET_VALUE, ...LM689_MEASURES]);
  });
});
