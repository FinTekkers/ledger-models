"use strict";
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
// LM-632: marketPriceDecimal beside resolvedPriceDecimal. Driven by
// test-fixtures/price/lm-632-market-cases.json, which the Java, Python and
// Rust tests share. Values compare as canonical plain strings
// (toCanonicalString), so float rounding or a precision drift fails.
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const price_pb_1 = require("../../../fintekkers/models/price/price_pb");
const decimal_1 = require("../utils/decimal");
const Price_1 = require("./Price");
const FIXTURE = path.resolve(__dirname, '../../../../../test-fixtures/price/lm-632-market-cases.json');
const CASES = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).cases;
const EXPECTED_NAMES = [
    'mid_exact', 'beyond_float_precision', 'bid_only', 'ask_only', 'price_only', 'none_set', 'price_and_quotes',
];
function proto(c) {
    const p = new price_pb_1.PriceProto();
    if (c.price !== undefined)
        p.setPrice((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(c.price)));
    if (c.bid !== undefined)
        p.setBid((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(c.bid)));
    if (c.ask !== undefined)
        p.setAsk((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(c.ask)));
    return p;
}
const canonical = (d) => (d === undefined ? undefined : (0, decimal_1.toCanonicalString)((0, decimal_1.decodeDecimal)(d)));
test('fixture loads every expected case', () => {
    expect(CASES.map(c => c.name).sort()).toEqual([...EXPECTED_NAMES].sort());
});
test.each(CASES.map(c => [c.name, c]))('%s: market and resolved readers', (_name, c) => {
    const p = proto(c);
    expect(canonical((0, Price_1.marketPriceDecimal)(p))).toBe(c.market);
    expect(canonical((0, Price_1.resolvedPriceDecimal)(p))).toBe(c.resolved);
});
test('nothing set gives undefined, never 0 or 100', () => {
    expect((0, Price_1.marketPriceDecimal)(new price_pb_1.PriceProto())).toBeUndefined();
});
//# sourceMappingURL=Price.marketPrice.test.js.map