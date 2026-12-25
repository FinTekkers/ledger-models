import * as fs from 'fs';
import * as path from 'path';

import { Measure } from './measure';
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';

const MEASURE_PROTO = path.resolve(__dirname, '../../../../../ledger-models-protos/fintekkers/models/position/measure.proto');

// LM-689: the option measures, in measure.proto order, written out (never
// read from the bindings).
const LM689_OPTION_MEASURES: Record<string, number> = {
    MODEL_PRICE: 43, IMPLIED_VOLATILITY: 44, DELTA: 45, GAMMA: 46, VEGA: 47, THETA: 48, RHO: 49, DELTA_SHARES: 50,
};

describe('Measure.fromName', () => {
    test.each(Measure.getAllTypeNames())(
        'fromName("%s") returns the matching numeric enum value',
        (name: string) => {
            const value = Measure.fromName(name);
            const expected = (MeasureProto as unknown as Record<string, number>)[name];
            expect(value).toBe(expected);
        }
    );

    test('throws on unknown name and lists valid names in the error', () => {
        let err: Error | undefined;
        try {
            Measure.fromName('NOT_A_REAL_MEASURE');
        } catch (e) {
            err = e as Error;
        }
        expect(err).toBeDefined();
        expect(err!.message).toContain('NOT_A_REAL_MEASURE');
        // Hint with known valid entries.
        expect(err!.message).toContain('PRESENT_VALUE');
        expect(err!.message).toContain('DIRTY_PRICE');
    });

    test('throws on lowercase / friendly-label input (proto-name strict)', () => {
        // ledger-models is the source-of-truth vocabulary; consumers
        // (UI dropdown labels, URL params) standardize on proto names.
        // Pin the strict behavior so this contract is loudly tested.
        expect(() => Measure.fromName('present_value')).toThrow();
        expect(() => Measure.fromName('Dirty Price')).toThrow();
    });

    test('accepts UNKNOWN_MEASURE — sentinel is a valid enum key', () => {
        // Excluded from getAllTypeNames (no dropdown surface) but still a
        // valid proto enum value. Mirrors Identifier / SecurityType /
        // AssetClass / PositionFilterOperator behavior.
        expect(Measure.fromName('UNKNOWN_MEASURE')).toBe(
            MeasureProto.UNKNOWN_MEASURE
        );
    });
});

describe('INFLATION_COMPENSATION (LM-433)', () => {
    test('resolves by name to the number declared in measure.proto', () => {
        const declared = fs.readFileSync(MEASURE_PROTO, 'utf8').match(/^\s*INFLATION_COMPENSATION\s*=\s*(\d+)\s*;/m);
        expect(declared).not.toBeNull();
        const number = Number(declared![1]);
        expect(Measure.fromName('INFLATION_COMPENSATION')).toBe(number);
        expect((MeasureProto as unknown as Record<string, number>)['INFLATION_COMPENSATION']).toBe(number);
    });
});

describe('YIELD_TO_WORST and YIELD_TO_NEXT_CALL (LM-551)', () => {
    test('31 stays reserved, 32 stays TAX_PROFIT_LOSS, the new measures are 33 and 34', () => {
        const proto = fs.readFileSync(MEASURE_PROTO, 'utf8');
        expect(proto).toMatch(/^\s*reserved 31;$/m);
        const values = MeasureProto as unknown as Record<string, number>;
        expect(Object.values(values)).not.toContain(31);
        expect(values['TAX_PROFIT_LOSS']).toBe(32);
        expect(Measure.fromName('YIELD_TO_WORST')).toBe(33);
        expect(Measure.fromName('YIELD_TO_NEXT_CALL')).toBe(34);
        expect(proto).toMatch(/^\s*YIELD_TO_WORST = 33;$/m);
        expect(proto).toMatch(/^\s*YIELD_TO_NEXT_CALL = 34;$/m);
    });
});

describe('Z_SPREAD, G_SPREAD and CS01 (LM-584)', () => {
    // Every MeasureProto value before LM-584 (31 is reserved; LM-585 merged first and took 35).
    const PRE_LM584: Record<string, number> = {
        UNKNOWN_MEASURE: 0, DIRECTED_QUANTITY: 1, MARKET_VALUE: 2, UNADJUSTED_COST_BASIS: 3, ADJUSTED_COST_BASIS: 4,
        CURRENT_YIELD: 5, YIELD_TO_MATURITY: 7, MACAULAY_DURATION: 8, PRESENT_VALUE: 9, REAL_YIELD: 10,
        INFLATION_ADJUSTED_PRINCIPAL: 11, PRESENT_VALUE_CASHFLOWS: 12, DISCOUNT_MARGIN: 13, SPREAD_DURATION: 14,
        PAR_YIELD: 15, SPOT_YIELD: 16, FORWARD_YIELD: 17, PROFIT_LOSS: 18, PROFIT_LOSS_PERCENT: 19,
        ACCRUED_INTEREST: 20, CONVEXITY: 21, DIRTY_PRICE: 22, CLEAN_PRICE: 23, MODIFIED_DURATION: 24, DV01: 25,
        DISCOUNT_YIELD: 26, BOND_EQUIVALENT_YIELD: 27, REFERENCE_CPI: 28, INDEX_RATIO: 29,
        INFLATION_COMPENSATION: 30, TAX_PROFIT_LOSS: 32, YIELD_TO_WORST: 33, YIELD_TO_NEXT_CALL: 34,
        REALIZED_PROFIT_LOSS: 35,
    };

    test('the new measures are 36, 37 and 38; 0-35 unchanged; 31 maps to no name', () => {
        const values = MeasureProto as unknown as Record<string, number>;
        expect(Measure.fromName('Z_SPREAD')).toBe(36);
        expect(Measure.fromName('G_SPREAD')).toBe(37);
        expect(Measure.fromName('CS01')).toBe(38);
        // LM-590 adds WEIGHTED_AVERAGE_LIFE = 39 after them, LM-668
        // MATURITY_PROFIT_LOSS = 40 and COUPON_INCOME = 41, LM-676
        // DIVIDEND_INCOME = 42, and LM-689 the option measures 43-50.
        expect(values).toEqual({
            ...PRE_LM584, Z_SPREAD: 36, G_SPREAD: 37, CS01: 38, WEIGHTED_AVERAGE_LIFE: 39,
            MATURITY_PROFIT_LOSS: 40, COUPON_INCOME: 41, DIVIDEND_INCOME: 42,
            ...LM689_OPTION_MEASURES,
        });
        expect(Object.values(values)).not.toContain(31);
        const proto = fs.readFileSync(MEASURE_PROTO, 'utf8');
        expect(proto).toMatch(/^\s*reserved 31;$/m);
    });

    test('LM-668: MATURITY_PROFIT_LOSS and COUPON_INCOME resolve by name from the generated bindings', () => {
        expect(Measure.fromName('MATURITY_PROFIT_LOSS')).toBe(MeasureProto.MATURITY_PROFIT_LOSS);
        expect(Measure.fromName('COUPON_INCOME')).toBe(MeasureProto.COUPON_INCOME);
        expect(MeasureProto.MATURITY_PROFIT_LOSS).toBe(40);
        expect(MeasureProto.COUPON_INCOME).toBe(41);
    });

    test('LM-676: DIVIDEND_INCOME = 42 resolves by name from the generated bindings', () => {
        expect(Measure.fromName('DIVIDEND_INCOME')).toBe(MeasureProto.DIVIDEND_INCOME);
        expect(MeasureProto.DIVIDEND_INCOME).toBe(42);
    });

    test('LM-689: the option measures resolve by name to 43-50, each above 42', () => {
        for (const [name, number] of Object.entries(LM689_OPTION_MEASURES)) {
            expect(Measure.fromName(name)).toBe(number);
            expect(number).toBeGreaterThan(42);
        }
    });
});

describe('Measure.getAllTypeNames', () => {
    test('returns the expected set in proto-declaration order, excluding UNKNOWN_MEASURE', () => {
        // Proto-declared order in measure.proto (post-PR #192 additions):
        //   UNKNOWN_MEASURE = 0;             (excluded)
        //   DIRECTED_QUANTITY = 1;
        //   MARKET_VALUE = 2;
        //   UNADJUSTED_COST_BASIS = 3;
        //   ADJUSTED_COST_BASIS = 4;
        //   CURRENT_YIELD = 5;
        //   YIELD_TO_MATURITY = 7;           (note: no tag 6)
        //   MACAULAY_DURATION = 8;
        //   PRESENT_VALUE = 9;
        //   REAL_YIELD = 10;
        //   INFLATION_ADJUSTED_PRINCIPAL = 11;
        //   PRESENT_VALUE_CASHFLOWS = 12;
        //   DISCOUNT_MARGIN = 13;
        //   SPREAD_DURATION = 14;
        //   PAR_YIELD = 15;
        //   SPOT_YIELD = 16;
        //   FORWARD_YIELD = 17;
        //   PROFIT_LOSS = 18;
        //   PROFIT_LOSS_PERCENT = 19;
        //   ACCRUED_INTEREST = 20;
        //   CONVEXITY = 21;
        //   DIRTY_PRICE = 22;
        //   CLEAN_PRICE = 23;
        //   MODIFIED_DURATION = 24;
        //   DV01 = 25;
        //   DISCOUNT_YIELD = 26;          (v0.2.3, #209 — TBill yield conventions)
        //   BOND_EQUIVALENT_YIELD = 27;   (v0.2.3, #209)
        //   REFERENCE_CPI = 28;           (LM-343 — TIPS index ratio inputs)
        //   INDEX_RATIO = 29;             (LM-343)
        //   INFLATION_COMPENSATION = 30;  (LM-433 — TIPS inflation accrual)
        //   31 reserved                   (LM-509 added it; LM-514 removed it)
        //   TAX_PROFIT_LOSS = 32;         (LM-540 — tax P&L against the adjusted basis)
        //   YIELD_TO_WORST = 33;          (LM-551 — callable bonds)
        //   YIELD_TO_NEXT_CALL = 34;      (LM-551)
        //   REALIZED_PROFIT_LOSS = 35;    (LM-585 — realised P&L)
        //   Z_SPREAD = 36;                (LM-584 — credit spreads over Treasuries)
        //   G_SPREAD = 37;                (LM-584)
        //   CS01 = 38;                    (LM-584)
        //   WEIGHTED_AVERAGE_LIFE = 39;   (LM-590 — MBS weighted average life)
        //   MATURITY_PROFIT_LOSS = 40;    (LM-668 — par minus cost on matured lots)
        //   COUPON_INCOME = 41;           (LM-668)
        //   DIVIDEND_INCOME = 42;         (LM-676)
        //   MODEL_PRICE = 43 to DELTA_SHARES = 50; (LM-689 — option measures)
        expect(Measure.getAllTypeNames()).toEqual([
            'DIRECTED_QUANTITY',
            'MARKET_VALUE',
            'UNADJUSTED_COST_BASIS',
            'ADJUSTED_COST_BASIS',
            'CURRENT_YIELD',
            'YIELD_TO_MATURITY',
            'MACAULAY_DURATION',
            'PRESENT_VALUE',
            'REAL_YIELD',
            'INFLATION_ADJUSTED_PRINCIPAL',
            'PRESENT_VALUE_CASHFLOWS',
            'DISCOUNT_MARGIN',
            'SPREAD_DURATION',
            'PAR_YIELD',
            'SPOT_YIELD',
            'FORWARD_YIELD',
            'PROFIT_LOSS',
            'PROFIT_LOSS_PERCENT',
            'ACCRUED_INTEREST',
            'CONVEXITY',
            'DIRTY_PRICE',
            'CLEAN_PRICE',
            'MODIFIED_DURATION',
            'DV01',
            'DISCOUNT_YIELD',
            'BOND_EQUIVALENT_YIELD',
            'REFERENCE_CPI',
            'INDEX_RATIO',
            'INFLATION_COMPENSATION',
            'TAX_PROFIT_LOSS',
            'YIELD_TO_WORST',
            'YIELD_TO_NEXT_CALL',
            'REALIZED_PROFIT_LOSS',
            'Z_SPREAD',
            'G_SPREAD',
            'CS01',
            'WEIGHTED_AVERAGE_LIFE',
            'MATURITY_PROFIT_LOSS',
            'COUPON_INCOME',
            'DIVIDEND_INCOME',
            ...Object.keys(LM689_OPTION_MEASURES),
        ]);
    });

    test('excludes the UNKNOWN_MEASURE sentinel', () => {
        expect(Measure.getAllTypeNames()).not.toContain('UNKNOWN_MEASURE');
    });
});
