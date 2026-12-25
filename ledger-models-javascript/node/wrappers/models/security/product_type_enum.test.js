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
/**
 * LM-529: ProductTypeProto gains AGENCY = 11 and nothing else. Every value in
 * ledger-models-protos/fixtures/product_type_enum_frozen.json (the enum before
 * LM-529) keeps its name and number. The Java, Python and Rust enum tests read
 * the same fixture. google-protobuf has no runtime descriptors, so this checks
 * the generated enum object. LM-536 adds FED_FUNDS_SERIES = 37; the fixture
 * stays the pre-LM-529 enum, so the exact guard allows AGENCY and
 * FED_FUNDS_SERIES only.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const frozenPath = path.resolve(__dirname, '../../../../../ledger-models-protos/fixtures/product_type_enum_frozen.json');
const FROZEN = JSON.parse(fs.readFileSync(frozenPath, 'utf8')).values;
const VALUES = product_type_pb_1.ProductTypeProto;
// Metric line 1: AGENCY resolves by name to 11.
test('AGENCY resolves by name to 11', () => {
    expect(product_type_pb_1.ProductTypeProto.AGENCY).toBe(11);
    expect(VALUES['AGENCY']).toBe(11);
});
// LM-536 metric line 5: FED_FUNDS_SERIES resolves by name to 37 and back.
test('FED_FUNDS_SERIES resolves by name to 37', () => {
    expect(product_type_pb_1.ProductTypeProto.FED_FUNDS_SERIES).toBe(37);
    expect(VALUES['FED_FUNDS_SERIES']).toBe(37);
    expect(Object.entries(VALUES).filter(([, n]) => n === 37).map(([name]) => name)).toEqual(['FED_FUNDS_SERIES']);
});
// Metric line 5: every pre-LM-529 value keeps its name and number.
test('the frozen fixture lists the 29 pre-LM-529 values', () => {
    expect(Object.keys(FROZEN)).toHaveLength(29);
});
test.each(Object.entries(FROZEN))('%s keeps number %d', (name, number) => {
    expect(Object.prototype.hasOwnProperty.call(VALUES, name)).toBe(true);
    expect(VALUES[name]).toBe(number);
});
// Guardrail 1: AGENCY (LM-529), FED_FUNDS_SERIES (LM-536) and EQUITY_VANILLA
// (LM-685) are the only values added, and no number has two names.
test('the enum is exactly the frozen values plus AGENCY and FED_FUNDS_SERIES', () => {
    expect(Object.keys(FROZEN)).not.toContain('AGENCY');
    expect(Object.keys(FROZEN)).not.toContain('FED_FUNDS_SERIES');
    expect(Object.values(FROZEN)).not.toContain(11);
    expect(Object.values(FROZEN)).not.toContain(37);
    expect(Object.keys(FROZEN)).not.toContain('EQUITY_VANILLA');
    expect(Object.values(FROZEN)).not.toContain(70);
    expect(Object.assign({}, VALUES)).toEqual(Object.assign(Object.assign({}, FROZEN), { AGENCY: 11, FED_FUNDS_SERIES: 37, EQUITY_VANILLA: 70 }));
    const numbers = Object.values(VALUES);
    expect(new Set(numbers).size).toBe(numbers.length);
});
//# sourceMappingURL=product_type_enum.test.js.map