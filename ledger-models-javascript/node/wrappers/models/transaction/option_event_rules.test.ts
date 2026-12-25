// LM-688: the option event child shapes and the position_effect rule in
// validate, the same cases as Java OptionEventRulesTest, Python
// test_option_event_rules.py and Rust tests/option_event_rules_test.rs. Also
// the option cash of a write and a buy-back (LM-686's contractMultiplier).
// See docs/adr/option_events_and_position_effect.md.

import { Decimal } from 'decimal.js';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { CashDetailsProto, OptionDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { PositionEffectProto } from '../../../fintekkers/models/transaction/position_effect_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { ModelValidationError } from '../errors';
import { dummyPortfolio } from '../portfolio/portfolio.test';
import Security from '../security/security';
import { encodeDecimal, parseDecimalString } from '../utils/decimal';
import { ZonedDateTime } from '../utils/datetime';
import { UUID } from '../utils/uuid';
import Transaction from './transaction';
import {
    OPTION_EVENT_EXTRA_LEG, OPTION_EVENT_LEG_MISSING, OPTION_EXPIRY_HAS_CHILD, POSITION_EFFECT_OPEN_NOT_OPTION,
    requireValid, validate,
} from './transaction_rules';
import { TransactionType } from './transaction_type';

const EVENT_ID = '68800000-0000-4000-8000-000000000001';
const STOCK_ID = '68800000-0000-4000-8000-000000000002';
const CASH_ID = '68800000-0000-4000-8000-000000000003';
const EXTRA_ID = '68800000-0000-4000-8000-000000000004';
const EVENT_TYPES: [string, TransactionTypeProto][] = [
    ['OPTION_EXERCISE', TransactionTypeProto.OPTION_EXERCISE],
    ['OPTION_ASSIGNMENT', TransactionTypeProto.OPTION_ASSIGNMENT],
];

function uuid(id: string) {
    return new UUID(UUID.fromString(id)).toUUIDProto();
}

function equity(): SecurityProto {
    return new SecurityProto().setUuid(uuid('68800000-0000-4000-8000-0000000000e1'))
        .setProductType(ProductTypeProto.COMMON_STOCK);
}

function usd(): SecurityProto {
    return new SecurityProto().setUuid(uuid('68800000-0000-4000-8000-0000000000c1'))
        .setProductType(ProductTypeProto.CURRENCY);
}

/** The LM-686 Amazon 265 call expiring 2026-10-16, multiplier 100. */
function amazonCall(): SecurityProto {
    const details = new OptionDetailsProto()
        .setOptionType(OptionDetailsProto.OptionType.CALL)
        .setStrike(encodeDecimal(parseDecimalString('265')))
        .setExpiryDate(new LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setMultiplier(encodeDecimal(parseDecimalString('100')))
        .setSettlementType(OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new SecurityProto().setIsLink(true).setUuid(uuid('68800000-0000-4000-8000-0000000000a1')))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(ProductTypeProto.COMMON_STOCK);
    return new SecurityProto()
        .setUuid(uuid('68800000-0000-4000-8000-0000000000f1'))
        .setProductType(ProductTypeProto.EQUITY_VANILLA)
        .setIssuerName('AMZN 261016C00265000')
        .setOptionDetails(details);
}

function leg(id: string, security: SecurityProto, type: TransactionTypeProto): TransactionProto {
    return new TransactionProto().setUuid(uuid(id)).setSecurity(security).setTransactionType(type);
}

// An underlier leg carries premium_basis_adjustment (LM-690); zero is allowed.
const stockLeg = (id: string) => leg(id, equity(), TransactionTypeProto.BUY)
    .setPremiumBasisAdjustment(encodeDecimal(parseDecimalString('0')));
const cashLeg = (id: string) => leg(id, usd(), TransactionTypeProto.WITHDRAWAL);

function event(type: TransactionTypeProto, ...children: TransactionProto[]): TransactionProto {
    return leg(EVENT_ID, amazonCall(), type).setChildtransactionsList(children);
}

function expectViolation(v: FieldViolationProto, field: string, prefix: string): void {
    expect(v.getField()).toBe(field);
    expect(v.getMessage().startsWith(`${prefix}: `)).toBe(true);
    expect(UUID.fromUUIDProto(v.getObjectId())!.toString()).toBe(EVENT_ID);
}

describe('LM-688 metric 1: exercise and assignment have one underlier leg and one cash leg', () => {
    test.each(EVENT_TYPES)('%s: stock and cash legs in either order pass', (_n, type) => {
        expect(validate(event(type, stockLeg(STOCK_ID), cashLeg(CASH_ID)))).toEqual([]);
        expect(validate(event(type, cashLeg(CASH_ID), stockLeg(STOCK_ID)))).toEqual([]);
    });

    test.each(EVENT_TYPES)('%s: no children violates both missing legs', (_n, type) => {
        const out = validate(event(type));
        expect(out).toHaveLength(2);
        expectViolation(out[0], 'child_transactions', OPTION_EVENT_LEG_MISSING);
        expect(out[0].getMessage().endsWith('no underlier leg')).toBe(true);
        expectViolation(out[1], 'child_transactions', OPTION_EVENT_LEG_MISSING);
        expect(out[1].getMessage().endsWith('no cash leg')).toBe(true);
    });

    test.each(EVENT_TYPES)('%s: a lone cash leg violates the missing underlier', (_n, type) => {
        const out = validate(event(type, cashLeg(CASH_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions', OPTION_EVENT_LEG_MISSING);
        expect(out[0].getMessage().endsWith('no underlier leg')).toBe(true);
    });

    test.each(EVENT_TYPES)('%s: a lone stock leg violates the missing cash', (_n, type) => {
        const out = validate(event(type, stockLeg(STOCK_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions', OPTION_EVENT_LEG_MISSING);
        expect(out[0].getMessage().endsWith('no cash leg')).toBe(true);
    });

    test.each(EVENT_TYPES)('%s: two stock legs violate the second and the missing cash', (_n, type) => {
        const out = validate(event(type, stockLeg(STOCK_ID), stockLeg(EXTRA_ID)));
        expect(out).toHaveLength(2);
        expectViolation(out[0], 'child_transactions[1]', OPTION_EVENT_EXTRA_LEG);
        expectViolation(out[1], 'child_transactions', OPTION_EVENT_LEG_MISSING);
    });

    test.each(EVENT_TYPES)('%s: a third child violates the third', (_n, type) => {
        const out = validate(event(type, stockLeg(STOCK_ID), cashLeg(CASH_ID), stockLeg(EXTRA_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions[2]', OPTION_EVENT_EXTRA_LEG);
    });
});

describe('LM-688 metric 2: an expiry has no children', () => {
    test('no children passes, any child violates', () => {
        expect(validate(event(TransactionTypeProto.OPTION_EXPIRY))).toEqual([]);

        const out = validate(event(TransactionTypeProto.OPTION_EXPIRY, cashLeg(CASH_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions[0]', OPTION_EXPIRY_HAS_CHILD);
    });
});

function trade(security: SecurityProto, effect: PositionEffectProto | undefined): TransactionProto {
    const t = leg(EVENT_ID, security, TransactionTypeProto.SELL);
    if (effect !== undefined) t.setPositionEffect(effect);
    return t;
}

describe('LM-688 metric 3: position_effect OPEN only on an option', () => {
    test('OPEN on an equity violates position_effect', () => {
        const out = validate(trade(equity(), PositionEffectProto.OPEN));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'position_effect', POSITION_EFFECT_OPEN_NOT_OPTION);
    });

    test('OPEN on an option, CLOSE on an equity and unset pass', () => {
        expect(validate(trade(amazonCall(), PositionEffectProto.OPEN))).toEqual([]);
        expect(validate(trade(equity(), PositionEffectProto.CLOSE))).toEqual([]);
        expect(validate(trade(equity(), undefined))).toEqual([]);
    });

    test('owner ruling: OPEN on a child equity leg violates the child\'s position_effect', () => {
        const stock = stockLeg(STOCK_ID).setPositionEffect(PositionEffectProto.OPEN);
        const out = validate(event(TransactionTypeProto.OPTION_EXERCISE, stock, cashLeg(CASH_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions[0].position_effect', POSITION_EFFECT_OPEN_NOT_OPTION);
    });

    test('guardrail 2: requireValid raises the typed input error', () => {
        let raised: unknown;
        try {
            requireValid(trade(equity(), PositionEffectProto.OPEN));
        } catch (e) {
            raised = e;
        }
        expect(raised).toBeInstanceOf(ModelValidationError);
        expect((raised as ModelValidationError).violations[0].getField()).toBe('position_effect');
    });

    test.each([
        ['unset', undefined],
        ['OPEN', PositionEffectProto.OPEN],
        ['CLOSE', PositionEffectProto.CLOSE],
    ])('%s round-trips through bytes', (_n, effect) => {
        const written = trade(amazonCall(), effect);
        const read = TransactionProto.deserializeBinary(written.serializeBinary());
        expect(read.getPositionEffect()).toBe(effect ?? PositionEffectProto.POSITION_EFFECT_UNSPECIFIED);
    });

    test('unset writes no bytes for tag 32', () => {
        const unset = trade(equity(), undefined).serializeBinary().length;
        const close = trade(equity(), PositionEffectProto.CLOSE).serializeBinary().length;
        expect(close).toBe(unset + 3);
    });
});

/** One Amazon 265 call at 1.42, multiplier 100, with its USD cash child. */
function optionTrade(type: TransactionTypeProto, effect: PositionEffectProto | undefined): Transaction {
    const txn = new Transaction({
        tradeDate: new Date(2026, 11, 22), settlementDate: new Date(2026, 11, 23), asOfDate: new Date(2026, 11, 22, 10),
        price: new Decimal('1.42'), security: Security.create(amazonCall().setAsOf(ZonedDateTime.now().toProto())),
        transactionType: new TransactionType(type), portfolio: dummyPortfolio(), quantity: new Decimal('1'),
    });
    if (effect !== undefined) txn.proto.setPositionEffect(effect);
    Transaction.addCashImpact(txn, Security.create(usd().setCashDetails(new CashDetailsProto().setCashId('USD'))
        .setAsOf(ZonedDateTime.now().toProto())));
    return txn;
}

describe('LM-688 metric 4: option cash uses LM-686\'s contractMultiplier', () => {
    test('SELL with OPEN builds +142, BUY with CLOSE builds -142', () => {
        expect(optionTrade(TransactionTypeProto.SELL, PositionEffectProto.OPEN)
            .getCashTransaction()!.getDirectedQuantity().toString()).toBe('142');
        expect(optionTrade(TransactionTypeProto.BUY, PositionEffectProto.CLOSE)
            .getCashTransaction()!.getDirectedQuantity().toString()).toBe('-142');
    });

    test('position_effect does not change cash', () => {
        expect(optionTrade(TransactionTypeProto.SELL, undefined)
            .getCashTransaction()!.getDirectedQuantity().toString()).toBe('142');
        expect(optionTrade(TransactionTypeProto.BUY, undefined)
            .getCashTransaction()!.getDirectedQuantity().toString()).toBe('-142');
    });
});

describe('LM-688: directions', () => {
    test('exercise -1, assignment +1, expiry -1 for a long lot', () => {
        expect(new TransactionType(TransactionTypeProto.OPTION_EXERCISE).getDirectionMultiplier()).toBe(-1);
        expect(new TransactionType(TransactionTypeProto.OPTION_ASSIGNMENT).getDirectionMultiplier()).toBe(1);
        // Pinned: -1 even for a short lot; the ledger takes the short side from the lots it closes (LS-331).
        expect(new TransactionType(TransactionTypeProto.OPTION_EXPIRY).getDirectionMultiplier()).toBe(-1);
    });
});
