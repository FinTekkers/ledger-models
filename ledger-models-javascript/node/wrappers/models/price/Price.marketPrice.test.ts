// LM-632: marketPriceDecimal beside resolvedPriceDecimal. Driven by
// test-fixtures/price/lm-632-market-cases.json, which the Java, Python and
// Rust tests share. Values compare as canonical plain strings
// (toCanonicalString), so float rounding or a precision drift fails.
import * as fs from 'fs';
import * as path from 'path';
import { PriceProto } from '../../../fintekkers/models/price/price_pb';
import { decodeDecimal, encodeDecimal, parseDecimalString, toCanonicalString } from '../utils/decimal';
import { marketPriceDecimal, resolvedPriceDecimal } from './Price';

type MarketCase = { name: string; price?: string; bid?: string; ask?: string; market?: string; resolved?: string };

const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/price/lm-632-market-cases.json');
const CASES: MarketCase[] = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).cases;
const EXPECTED_NAMES = [
    'mid_exact', 'beyond_float_precision', 'bid_only', 'ask_only', 'price_only', 'none_set', 'price_and_quotes',
];

function proto(c: MarketCase): PriceProto {
    const p = new PriceProto();
    if (c.price !== undefined) p.setPrice(encodeDecimal(parseDecimalString(c.price)));
    if (c.bid !== undefined) p.setBid(encodeDecimal(parseDecimalString(c.bid)));
    if (c.ask !== undefined) p.setAsk(encodeDecimal(parseDecimalString(c.ask)));
    return p;
}

const canonical = (d: ReturnType<typeof marketPriceDecimal>) => (d === undefined ? undefined : toCanonicalString(decodeDecimal(d)));

test('fixture loads every expected case', () => {
    expect(CASES.map(c => c.name).sort()).toEqual([...EXPECTED_NAMES].sort());
});

test.each(CASES.map(c => [c.name, c] as const))('%s: market and resolved readers', (_name, c) => {
    const p = proto(c);

    expect(canonical(marketPriceDecimal(p))).toBe(c.market);
    expect(canonical(resolvedPriceDecimal(p))).toBe(c.resolved);
});

test('nothing set gives undefined, never 0 or 100', () => {
    expect(marketPriceDecimal(new PriceProto())).toBeUndefined();
});
