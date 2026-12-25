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
 * LM-521: measureSupport follows catalog/measures.json applies_to and
 * implemented for every measure, the same rule as Rust, through the package
 * entry (index). The expected status is derived here from ledger-models-protos'
 * catalog and hierarchy.json, never from a list in code.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const measure_support_1 = require("./measure_support");
const product_inputs_1 = require("./product_inputs");
const errors_1 = require("../errors");
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
// The package entry (index), required at run time so index.ts stays out of
// this tsc program and emits no index.d.ts.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pkg = require(path.resolve(__dirname, '../../../../index'));
const { MeasureSupport, REASON_NOT_APPLICABLE, REASON_NOT_IMPLEMENTED, measureSupport, measureSupportReason } = pkg;
const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');
function readJson(relative) {
    return JSON.parse(fs.readFileSync(path.join(PROTOS, relative), 'utf-8'));
}
/**
 * The catalog before LM-586 switched on the credit spreads and MBS risk: each
 * entry in test-fixtures/catalog/lm-586-before.json set back to its "before".
 */
function preLm586Measures() {
    const entries = readJson('../test-fixtures/catalog/lm-586-before.json').catalog_entries;
    return readJson('catalog/measures.json').measures.map((m) => Object.prototype.hasOwnProperty.call(entries, m.name) ? entries[m.name].before : m);
}
/** `leaf` and its ancestors, walked from hierarchy.json parent links. */
function lineage(leaf) {
    var _a;
    const types = readJson('hierarchy.json').product_types;
    const out = new Set();
    for (let node = leaf; node !== undefined; node = (_a = types[node].parent) !== null && _a !== void 0 ? _a : undefined)
        out.add(node);
    return out;
}
test('CORP_BOND status follows the catalog for every measure', () => {
    var _a;
    const covering = lineage('CORP_BOND');
    const seen = new Set();
    let precedence = false;
    for (const m of readJson('catalog/measures.json').measures) {
        const name = m.name;
        expect(Object.prototype.hasOwnProperty.call(measure_pb_1.MeasureProto, name)).toBe(true);
        const covered = m.applies_to.some(n => covering.has(n));
        // LM-595: not_implemented_for covering the product type also means NOT_IMPLEMENTED.
        const blocked = ((_a = m.not_implemented_for) !== null && _a !== void 0 ? _a : []).some(n => covering.has(n));
        const implemented = m.implemented && !blocked;
        const expected = !covered ? MeasureSupport.NOT_APPLICABLE
            : !implemented ? MeasureSupport.NOT_IMPLEMENTED
                : MeasureSupport.SUPPORTED;
        const measure = measure_pb_1.MeasureProto[name];
        expect([name, measureSupport(measure, product_type_pb_1.ProductTypeProto.CORP_BOND)]).toEqual([name, expected]);
        precedence || (precedence = !covered && !implemented);
        seen.add(expected);
    }
    expect(precedence).toBe(true);
    expect([...seen].sort()).toEqual(Object.values(MeasureSupport).sort());
});
test('reason constants and measureSupportReason', () => {
    expect(REASON_NOT_IMPLEMENTED).toBe('not implemented');
    expect(REASON_NOT_APPLICABLE).toBe('not applicable');
    expect(measureSupportReason(MeasureSupport.NOT_IMPLEMENTED)).toBe(REASON_NOT_IMPLEMENTED);
    expect(measureSupportReason(MeasureSupport.NOT_APPLICABLE)).toBe(REASON_NOT_APPLICABLE);
    expect(measureSupportReason(MeasureSupport.SUPPORTED)).toBeNull();
});
test('a product type outside the hierarchy is an error', () => {
    let error;
    try {
        measureSupport(measure_pb_1.MeasureProto.DV01, product_type_pb_1.ProductTypeProto.PRODUCT_TYPE_UNKNOWN);
    }
    catch (e) {
        error = e;
    }
    expect(error).toBeInstanceOf(errors_1.ModelValidationError);
    expect(error.violations.map(v => v.getField())).toEqual(['product_type']);
});
// ---------- LM-529: AGENCY answers exactly as CORP_BOND ----------
// Every MeasureProto value from the generated enum, never from catalog keys.
const ALL_MEASURES = Object.entries(measure_pb_1.MeasureProto);
test('AGENCY matches CORP_BOND for every measure', () => {
    expect(ALL_MEASURES.length).toBeGreaterThanOrEqual(30);
    for (const [name, measure] of ALL_MEASURES) {
        expect([name, measureSupport(measure, product_type_pb_1.ProductTypeProto.AGENCY)])
            .toEqual([name, measureSupport(measure, product_type_pb_1.ProductTypeProto.CORP_BOND)]);
    }
});
test('AGENCY parity is not vacuous', () => {
    expect(ALL_MEASURES.some(([, m]) => measureSupport(m, product_type_pb_1.ProductTypeProto.CORP_BOND) === MeasureSupport.SUPPORTED))
        .toBe(true);
    // The one catalog row that lists leaves, edited by hand in LM-529.
    expect(measureSupport(measure_pb_1.MeasureProto.ADJUSTED_COST_BASIS, product_type_pb_1.ProductTypeProto.AGENCY)).toBe(MeasureSupport.SUPPORTED);
    expect(measureSupport(measure_pb_1.MeasureProto.ADJUSTED_COST_BASIS, product_type_pb_1.ProductTypeProto.CORP_BOND)).toBe(MeasureSupport.SUPPORTED);
});
// LM-536 adds these leaves to ADJUSTED_COST_BASIS applies_to; every other
// answer stays as it was before LM-529.
const LM536_ACB_LEAVES = ['TBILL', 'STRIPS', 'COMMON_STOCK', 'PREFERRED_STOCK', 'ADR', 'ETF'];
test('the LM-536 leaves now support ADJUSTED_COST_BASIS', () => {
    const products = product_type_pb_1.ProductTypeProto;
    for (const product of LM536_ACB_LEAVES) {
        expect([product, measureSupport(measure_pb_1.MeasureProto.ADJUSTED_COST_BASIS, products[product])])
            .toEqual([product, MeasureSupport.SUPPORTED]);
    }
});
// LM-604 narrows mbs to MARKET_VALUE and YIELD_TO_MATURITY: these 9 no longer
// reach MORTGAGE_BACKED. Listed by name, never derived from the catalog.
const LM604_NOT_APPLICABLE_FOR_MBS = [
    'CURRENT_YIELD', 'MACAULAY_DURATION', 'PRESENT_VALUE', 'PRESENT_VALUE_CASHFLOWS', 'ACCRUED_INTEREST',
    'CONVEXITY', 'DIRTY_PRICE', 'MODIFIED_DURATION', 'DV01',
];
// LM-595 lists MBS on these 3 again, with not_implemented_for MORTGAGE_BACKED:
// they answered NOT_IMPLEMENTED for MBS until LM-586 (owner ruling, 21 Dec)
// switched them on.
const LM595_NOT_IMPLEMENTED_FOR_MBS = ['MODIFIED_DURATION', 'CONVEXITY', 'DV01'];
// LM-635 lists MBS on PRESENT_VALUE_CASHFLOWS again: valuation-service VS-251
// returns the projected pool schedule, so it answers SUPPORTED.
const LM635_SUPPORTED_FOR_MBS = ['PRESENT_VALUE_CASHFLOWS'];
test('LM-604: the 9 narrowed measures are NOT_APPLICABLE for MORTGAGE_BACKED', () => {
    const before = readJson('../test-fixtures/catalog/lm-529-before.json').measure_support.MORTGAGE_BACKED;
    const measures = measure_pb_1.MeasureProto;
    expect(LM604_NOT_APPLICABLE_FOR_MBS).toHaveLength(9);
    for (const name of LM604_NOT_APPLICABLE_FOR_MBS) {
        expect([name, before[name]]).toEqual([name, 'SUPPORTED']);
        // LM-595 flips its 3 from NOT_APPLICABLE to NOT_IMPLEMENTED, and LM-586 to SUPPORTED.
        // LM-635 flips PRESENT_VALUE_CASHFLOWS to SUPPORTED (tested below).
        const expected = LM595_NOT_IMPLEMENTED_FOR_MBS.includes(name) || LM635_SUPPORTED_FOR_MBS.includes(name)
            ? MeasureSupport.SUPPORTED : MeasureSupport.NOT_APPLICABLE;
        expect([name, measureSupport(measures[name], product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)]).toEqual([name, expected]);
    }
    expect(measureSupport(measure_pb_1.MeasureProto.MARKET_VALUE, product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)).toBe(MeasureSupport.SUPPORTED);
    expect(measureSupport(measure_pb_1.MeasureProto.YIELD_TO_MATURITY, product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)).toBe(MeasureSupport.SUPPORTED);
});
// LM-689: the option measures, written out (never read from the catalog).
const LM689_MEASURES = [
    'MODEL_PRICE', 'IMPLIED_VOLATILITY', 'DELTA', 'GAMMA', 'VEGA', 'THETA', 'RHO', 'DELTA_SHARES',
];
// LM-691 marks them implemented (valuation-service VS-262).
test('LM-689: the option measures answer SUPPORTED on EQUITY_VANILLA, NOT_APPLICABLE on stock', () => {
    const measures = measure_pb_1.MeasureProto;
    for (const name of LM689_MEASURES) {
        expect([name, measureSupport(measures[name], product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)])
            .toEqual([name, MeasureSupport.SUPPORTED]);
        expect([name, measureSupport(measures[name], product_type_pb_1.ProductTypeProto.COMMON_STOCK)])
            .toEqual([name, MeasureSupport.NOT_APPLICABLE]);
    }
});
test('every pre-LM-529 product type x measure answer is unchanged', () => {
    const before = readJson('../test-fixtures/catalog/lm-529-before.json').measure_support;
    expect(Object.keys(before)).toHaveLength(28);
    expect(Object.prototype.hasOwnProperty.call(before, 'AGENCY')).toBe(false);
    const products = product_type_pb_1.ProductTypeProto;
    const measures = measure_pb_1.MeasureProto;
    for (const [product, row] of Object.entries(before)) {
        // LM-540 adds TAX_PROFIT_LOSS, LM-551 YIELD_TO_WORST and YIELD_TO_NEXT_CALL, LM-585
        // REALIZED_PROFIT_LOSS, LM-584 Z_SPREAD, G_SPREAD and CS01, LM-590 WEIGHTED_AVERAGE_LIFE,
        // LM-668 MATURITY_PROFIT_LOSS and COUPON_INCOME, LM-676 DIVIDEND_INCOME and LM-689 the
        // option measures after the snapshot; tested below.
        const added = [
            'TAX_PROFIT_LOSS', 'YIELD_TO_WORST', 'YIELD_TO_NEXT_CALL', 'REALIZED_PROFIT_LOSS', 'Z_SPREAD', 'G_SPREAD', 'CS01',
            'WEIGHTED_AVERAGE_LIFE', 'MATURITY_PROFIT_LOSS', 'COUPON_INCOME', 'DIVIDEND_INCOME',
            ...LM689_MEASURES,
        ];
        expect(Object.keys(row).sort()).toEqual(ALL_MEASURES.map(([n]) => n).filter((n) => !added.includes(n)).sort());
        for (const [name, expected] of Object.entries(row)) {
            if (name === 'ADJUSTED_COST_BASIS' && LM536_ACB_LEAVES.includes(product))
                continue;
            // VS-232: ADJUSTED_COST_BASIS applies to MBS (tested below).
            if (name === 'ADJUSTED_COST_BASIS' && product === 'MORTGAGE_BACKED')
                continue;
            if (product === 'MORTGAGE_BACKED' && LM604_NOT_APPLICABLE_FOR_MBS.includes(name))
                continue;
            // 20 Dec P&L revert: MBS dropped from PROFIT_LOSS and PROFIT_LOSS_PERCENT, as LM-604 did.
            if (product === 'MORTGAGE_BACKED' && ['PROFIT_LOSS', 'PROFIT_LOSS_PERCENT'].includes(name))
                continue;
            expect([product, name, measureSupport(measures[name], products[product])]).toEqual([product, name, expected]);
        }
    }
});
test('VS-232: MORTGAGE_BACKED supports ADJUSTED_COST_BASIS', () => {
    expect(measureSupport(measure_pb_1.MeasureProto.ADJUSTED_COST_BASIS, product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)).toBe(MeasureSupport.SUPPORTED);
});
// LM-686: MARKET_VALUE applies to OPTION, so an EQUITY_VANILLA option is
// SUPPORTED (valuation-service VS-258).
test('LM-686: EQUITY_VANILLA supports MARKET_VALUE only', () => {
    expect(measureSupport(measure_pb_1.MeasureProto.MARKET_VALUE, product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)).toBe(MeasureSupport.SUPPORTED);
    expect(measureSupport(measure_pb_1.MeasureProto.YIELD_TO_MATURITY, product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)).toBe(MeasureSupport.NOT_APPLICABLE);
});
test('LM-635: MORTGAGE_BACKED supports PRESENT_VALUE_CASHFLOWS', () => {
    expect(measureSupport(measure_pb_1.MeasureProto.PRESENT_VALUE_CASHFLOWS, product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)).toBe(MeasureSupport.SUPPORTED);
});
// ---------- LM-540 / LM-543: TAX_PROFIT_LOSS follows ADJUSTED_COST_BASIS ----------
test('TAX_PROFIT_LOSS is MeasureProto 32', () => {
    expect(measure_pb_1.MeasureProto.TAX_PROFIT_LOSS).toBe(32);
});
// LM-543: the outcome's product types, written out (never read from
// ADJUSTED_COST_BASIS applies_to): fixed coupon bonds, TIPS, TREASURY_FRN,
// TBILL, STRIPS and equities. SOFR and FED_FUNDS FRNs are CORP_BOND or AGENCY.
const TAX_PROFIT_LOSS_LEAVES = [
    'TREASURY_NOTE', 'TREASURY_BOND', 'SOVEREIGN_BOND', 'CORP_BOND', 'AGENCY', 'MUNI_BOND', 'TIPS',
    'TREASURY_FRN', 'TBILL', 'STRIPS', 'COMMON_STOCK', 'PREFERRED_STOCK', 'ADR', 'ETF',
];
// Every ProductTypeProto value from the generated enum.
const ALL_PRODUCT_TYPES = Object.entries(product_type_pb_1.ProductTypeProto);
/** Names of the hierarchy.json leaves that are ProductTypeProto values. */
function leaves() {
    const types = readJson('hierarchy.json').product_types;
    const parents = new Set(Object.values(types).map((t) => t.parent).filter((p) => p));
    return new Set(ALL_PRODUCT_TYPES.map(([name]) => name).filter((name) => Object.prototype.hasOwnProperty.call(types, name) && !parents.has(name)));
}
/** The MeasureSupport, or the violated fields of the ModelValidationError. */
function status(measure, product) {
    try {
        return measureSupport(measure, product);
    }
    catch (e) {
        if (!(e instanceof errors_1.ModelValidationError))
            throw e;
        return e.violations.map((v) => v.getField());
    }
}
// LM-543 metric 1: over every ProductTypeProto, TAX_PROFIT_LOSS is SUPPORTED
// exactly where ADJUSTED_COST_BASIS is; a non-leaf gives the same
// product_type error for both.
test('TAX_PROFIT_LOSS is SUPPORTED exactly where ADJUSTED_COST_BASIS is', () => {
    const leafNames = leaves();
    const supported = new Set();
    for (const [name, product] of ALL_PRODUCT_TYPES) {
        const acb = status(measure_pb_1.MeasureProto.ADJUSTED_COST_BASIS, product);
        const actual = status(measure_pb_1.MeasureProto.TAX_PROFIT_LOSS, product);
        if (name === 'MORTGAGE_BACKED') {
            // VS-232 added MORTGAGE_BACKED to ADJUSTED_COST_BASIS only.
            expect([acb, actual]).toEqual([MeasureSupport.SUPPORTED, MeasureSupport.NOT_APPLICABLE]);
        }
        else if (leafNames.has(name)) {
            expect([name, typeof actual]).toEqual([name, 'string']);
            expect([name, actual === MeasureSupport.SUPPORTED]).toEqual([name, acb === MeasureSupport.SUPPORTED]);
            if (actual === MeasureSupport.SUPPORTED)
                supported.add(name);
        }
        else {
            expect([name, acb]).toEqual([name, ['product_type']]);
            expect([name, actual]).toEqual([name, ['product_type']]);
        }
    }
    expect(leafNames.size).toBeGreaterThan(0);
    expect(ALL_PRODUCT_TYPES.length).toBeGreaterThan(leafNames.size);
    expect(supported.size).toBeGreaterThan(0);
});
// LM-543 metric 2: SUPPORTED on exactly the listed leaves, NOT_APPLICABLE on
// every other leaf, a product_type error on every non-leaf.
test('TAX_PROFIT_LOSS is SUPPORTED on the listed product types only', () => {
    const leafNames = leaves();
    for (const name of TAX_PROFIT_LOSS_LEAVES)
        expect([name, leafNames.has(name)]).toEqual([name, true]);
    const supported = [];
    for (const [name, product] of ALL_PRODUCT_TYPES) {
        const actual = status(measure_pb_1.MeasureProto.TAX_PROFIT_LOSS, product);
        if (!leafNames.has(name)) {
            expect([name, actual]).toEqual([name, ['product_type']]);
        }
        else if (TAX_PROFIT_LOSS_LEAVES.includes(name)) {
            expect([name, actual]).toEqual([name, MeasureSupport.SUPPORTED]);
            supported.push(name);
        }
        else {
            expect([name, actual]).toEqual([name, MeasureSupport.NOT_APPLICABLE]);
        }
    }
    expect(supported.sort()).toEqual([...TAX_PROFIT_LOSS_LEAVES].sort());
});
// ---------- LM-551: YIELD_TO_WORST (33) and YIELD_TO_NEXT_CALL (34) ----------
const CREDIT_BOND_LEAVES = ['AGENCY', 'CORP_BOND', 'MUNI_BOND'];
// LM-551 metric 1: the catalog lists both measures for CREDIT_BOND,
// implemented; measureSupport answers SUPPORTED on every CREDIT_BOND leaf and
// NOT_APPLICABLE on every other leaf.
test.each([
    ['YIELD_TO_WORST', 33],
    ['YIELD_TO_NEXT_CALL', 34],
])('%s (%i) is SUPPORTED for CREDIT_BOND', (name, number) => {
    const measure = measure_pb_1.MeasureProto[name];
    expect(measure).toBe(number);
    const entries = readJson('catalog/measures.json').measures.filter((m) => m.name === name);
    expect(entries.length).toBe(1);
    expect(entries[0].enum_value).toBe(number);
    expect(entries[0].applies_to).toEqual(['CREDIT_BOND']);
    expect(entries[0].implemented).toBe(true);
    const leafNames = [...leaves()];
    const credit = leafNames.filter((leaf) => lineage(leaf).has('CREDIT_BOND')).sort();
    expect(credit).toEqual(CREDIT_BOND_LEAVES);
    for (const leaf of leafNames) {
        const product = product_type_pb_1.ProductTypeProto[leaf];
        const expected = credit.includes(leaf) ? MeasureSupport.SUPPORTED : MeasureSupport.NOT_APPLICABLE;
        expect([leaf, measureSupport(measure, product)]).toEqual([leaf, expected]);
    }
});
// ---------- LM-585, LM-622: REALIZED_PROFIT_LOSS, implemented by ledger-service ----------
// SUPPORTED on every leaf PROFIT_LOSS applies to (LM-622: implemented,
// computed by ledger-service), NOT_APPLICABLE on every other leaf, a
// product_type error on every non-leaf.
test('REALIZED_PROFIT_LOSS is SUPPORTED where PROFIT_LOSS applies', () => {
    const leafNames = leaves();
    const supported = [];
    for (const [name, product] of ALL_PRODUCT_TYPES) {
        const actual = status(measure_pb_1.MeasureProto.REALIZED_PROFIT_LOSS, product);
        if (!leafNames.has(name)) {
            expect([name, actual]).toEqual([name, ['product_type']]);
        }
        else if (status(measure_pb_1.MeasureProto.PROFIT_LOSS, product) === MeasureSupport.SUPPORTED) {
            expect([name, actual]).toEqual([name, MeasureSupport.SUPPORTED]);
            supported.push(name);
        }
        else {
            expect([name, actual]).toEqual([name, MeasureSupport.NOT_APPLICABLE]);
        }
    }
    expect(supported.length).toBeGreaterThan(0);
});
// ---------- LM-584: Z_SPREAD (36), G_SPREAD (37) and CS01 (38) ----------
const CREDIT_SPREADS = [['Z_SPREAD', 36], ['G_SPREAD', 37], ['CS01', 38]];
const CREDIT_SPREAD_LEAVES = ['CORP_BOND', 'MUNI_BOND', 'AGENCY'];
// LM-584 metric 3: the catalog entry covers neither CONVERTIBLE_BOND nor COCO
// through the hierarchy parent chain. Each lineage holds CREDIT_BOND and BOND,
// so applies_to: ['CREDIT_BOND'] would fail here.
test.each(CREDIT_SPREADS)('%s (%i) skips CONVERTIBLE_BOND and COCO', (name, number) => {
    const entries = readJson('catalog/measures.json').measures.filter((m) => m.name === name);
    expect(entries.length).toBe(1);
    expect(entries[0].enum_value).toBe(number);
    for (const leaf of ['CONVERTIBLE_BOND', 'COCO']) {
        const chain = lineage(leaf);
        expect([leaf, 'CREDIT_BOND', 'BOND'].filter((n) => !chain.has(n))).toEqual([]);
        expect([leaf, entries[0].applies_to.filter((n) => chain.has(n))]).toEqual([leaf, []]);
    }
});
// LM-584: listed for CORP_BOND, MUNI_BOND and AGENCY with implemented false, so
// measureSupport answers NOT_IMPLEMENTED there and NOT_APPLICABLE elsewhere.
// Checked on the catalog as LM-584 left it: LM-586 switches them on.
test.each(CREDIT_SPREADS)('%s (%i) is NOT_IMPLEMENTED on the three leaves only', (name, number) => {
    const measure = measure_pb_1.MeasureProto[name];
    expect(measure).toBe(number);
    const catalog = preLm586Measures();
    for (const leaf of leaves()) {
        const product = product_type_pb_1.ProductTypeProto[leaf];
        const expected = CREDIT_SPREAD_LEAVES.includes(leaf) ? MeasureSupport.NOT_IMPLEMENTED : MeasureSupport.NOT_APPLICABLE;
        expect([leaf, (0, measure_support_1.measureSupportIn)(catalog, measure, product)]).toEqual([leaf, expected]);
    }
});
// ---------- LM-590: WEIGHTED_AVERAGE_LIFE (39) ----------
// Listed for MORTGAGE_BACKED with implemented false, so measureSupport answers
// NOT_IMPLEMENTED there and NOT_APPLICABLE elsewhere; never a bullet value.
// Checked on the catalog as LM-590 left it: LM-586 switches it on.
test('WEIGHTED_AVERAGE_LIFE (39) is NOT_IMPLEMENTED for MORTGAGE_BACKED only', () => {
    expect(measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE).toBe(39);
    const catalog = preLm586Measures();
    for (const leaf of leaves()) {
        const product = product_type_pb_1.ProductTypeProto[leaf];
        const expected = leaf === 'MORTGAGE_BACKED' ? MeasureSupport.NOT_IMPLEMENTED : MeasureSupport.NOT_APPLICABLE;
        expect([leaf, (0, measure_support_1.measureSupportIn)(catalog, measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE, product)]).toEqual([leaf, expected]);
    }
});
// ---------- LM-676: DIVIDEND_INCOME (42) ----------
// In the catalog for STOCK with implemented false until ledger-service computes
// it: a service that asks for it on a stock gets NOT_IMPLEMENTED, and
// NOT_APPLICABLE on a bond.
test('LM-676: DIVIDEND_INCOME = 42 is NOT_IMPLEMENTED on stock', () => {
    expect(measure_pb_1.MeasureProto.DIVIDEND_INCOME).toBe(42);
    for (const stock of [product_type_pb_1.ProductTypeProto.COMMON_STOCK, product_type_pb_1.ProductTypeProto.PREFERRED_STOCK, product_type_pb_1.ProductTypeProto.ADR, product_type_pb_1.ProductTypeProto.ETF]) {
        expect([stock, measureSupport(measure_pb_1.MeasureProto.DIVIDEND_INCOME, stock)]).toEqual([stock, MeasureSupport.NOT_IMPLEMENTED]);
    }
    expect(measureSupport(measure_pb_1.MeasureProto.DIVIDEND_INCOME, product_type_pb_1.ProductTypeProto.TBILL)).toBe(MeasureSupport.NOT_APPLICABLE);
});
// ---------- LM-668: MATURITY_PROFIT_LOSS (40) and COUPON_INCOME (41) ----------
// implemented false until ledger-service computes them (LS-306): a service that
// asks for them on a bond gets NOT_IMPLEMENTED, and NOT_APPLICABLE elsewhere.
test.each(['MATURITY_PROFIT_LOSS', 'COUPON_INCOME'])('LM-668: %s is NOT_IMPLEMENTED on bonds', (name) => {
    const measure = measure_pb_1.MeasureProto[name];
    for (const bond of [product_type_pb_1.ProductTypeProto.TBILL, product_type_pb_1.ProductTypeProto.TREASURY_NOTE, product_type_pb_1.ProductTypeProto.TIPS, product_type_pb_1.ProductTypeProto.CORP_BOND]) {
        expect([name, bond, measureSupport(measure, bond)]).toEqual([name, bond, MeasureSupport.NOT_IMPLEMENTED]);
    }
    expect(measureSupport(measure, product_type_pb_1.ProductTypeProto.COMMON_STOCK)).toBe(MeasureSupport.NOT_APPLICABLE);
});
// ---------- LM-595: WEIGHTED_AVERAGE_LIFE and the MBS risk measures ----------
// Checked on the catalog as LM-595 left it: LM-586 switches MBS on.
test('LM-595: WAL and the MBS risk measures are NOT_IMPLEMENTED for MORTGAGE_BACKED', () => {
    const catalog = preLm586Measures();
    const wal = measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE;
    expect((0, measure_support_1.measureSupportIn)(catalog, wal, product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)).toBe(MeasureSupport.NOT_IMPLEMENTED);
    expect((0, measure_support_1.measureSupportIn)(catalog, wal, product_type_pb_1.ProductTypeProto.TREASURY_NOTE)).toBe(MeasureSupport.NOT_APPLICABLE);
    const measures = measure_pb_1.MeasureProto;
    for (const name of LM595_NOT_IMPLEMENTED_FOR_MBS) {
        expect([name, (0, measure_support_1.measureSupportIn)(catalog, measures[name], product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED)])
            .toEqual([name, MeasureSupport.NOT_IMPLEMENTED]);
        expect([name, (0, measure_support_1.measureSupportIn)(catalog, measures[name], product_type_pb_1.ProductTypeProto.TREASURY_NOTE)])
            .toEqual([name, MeasureSupport.SUPPORTED]);
    }
});
test('LM-595: measuresForInputType("mbs") is unchanged', () => {
    const expected = readJson('../test-fixtures/catalog/measures-for-input-type.json').input_types.mbs;
    const measures = measure_pb_1.MeasureProto;
    expect((0, product_inputs_1.measuresForInputType)('mbs')).toEqual(expected.map(n => measures[n]));
});
function withNotImplementedFor(name, value) {
    const measures = JSON.parse(JSON.stringify((0, product_inputs_1.shippedMeasures)()));
    const entry = measures.find(m => m.name === name);
    if (entry === undefined)
        throw new Error(`no catalog entry for ${name}`);
    entry.not_implemented_for = value;
    return measures;
}
test.each([
    ['DV01', measure_pb_1.MeasureProto.DV01, 'MORTGAGE_BACKED'],
    ['WEIGHTED_AVERAGE_LIFE', measure_pb_1.MeasureProto.WEIGHTED_AVERAGE_LIFE, ['TREASURY_NOTE']], // not covered by applies_to
])('LM-595: a malformed not_implemented_for on %s throws', (name, measure, value) => {
    const measures = withNotImplementedFor(name, value);
    for (const product of [product_type_pb_1.ProductTypeProto.MORTGAGE_BACKED, product_type_pb_1.ProductTypeProto.TREASURY_NOTE]) {
        expect(() => (0, measure_support_1.measureSupportIn)(measures, measure, product)).toThrow(/not_implemented_for/);
    }
    expect(() => (0, product_inputs_1.measuresForInputTypeIn)(measures, 'mbs')).toThrow(/not_implemented_for/);
});
//# sourceMappingURL=measure_support.test.js.map