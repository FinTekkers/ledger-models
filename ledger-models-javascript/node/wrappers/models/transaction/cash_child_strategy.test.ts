// LM-653: the auto USD cash child of a BUY or SELL keeps a copy of its
// parent's strategy allocation (same strategies, same weights, same id). A
// parent with no allocation gives a child with none. Parity with Java's
// CashChildStrategyTest. In-memory fixtures only.

import { Decimal } from 'decimal.js';
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { MapFieldEntry, StrategyAllocationProto } from '../../../fintekkers/models/strategy/strategy_allocation_pb';
import { StrategyProto } from '../../../fintekkers/models/strategy/strategy_pb';
import { BondDetailsProto, CashDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { stamp } from '../../util/object-types';
import { dummyPortfolio } from '../portfolio/portfolio.test';
import Security from '../security/security';
import { decodeDecimal, encodeDecimal, parseDecimalString, toDecimalJs } from '../utils/decimal';
import { ZonedDateTime } from '../utils/datetime';
import { UUID } from '../utils/uuid';
import Transaction from './transaction';
import { TransactionType } from './transaction_type';

const ALLOCATION_ID = '65300000-0000-4000-8000-000000000001';
const CUSTOMER_ID = '65300000-0000-4000-8000-000000000002';
const BUSINESS_ID = '65300000-0000-4000-8000-000000000003';
const TRADE_DATE = new Date(2026, 11, 22);
const SETTLEMENT_DATE = new Date(2026, 11, 24);
const AS_OF = new Date(2026, 11, 22, 10, 0, 0);

function uuid(id: string) {
    return new UUID(UUID.fromString(id)).toUUIDProto();
}

function strategy(id: string, name: string): StrategyProto {
    const s = new StrategyProto()
        .setUuid(uuid(id))
        .setAsOf(ZonedDateTime.now().toProto())
        .setStrategyName(name);
    stamp(s, ObjectTypeProto.OBJECT_TYPE_STRATEGY);
    return s;
}

/** Two strategies at 0.6 / 0.4. */
function allocation(): StrategyAllocationProto {
    const a = new StrategyAllocationProto()
        .setUuid(uuid(ALLOCATION_ID))
        .setAsOf(ZonedDateTime.now().toProto());
    stamp(a, ObjectTypeProto.OBJECT_TYPE_STRATEGY_ALLOCATION);
    a.addAllocations(new MapFieldEntry().setKey(strategy(CUSTOMER_ID, 'Customer'))
        .setValue(encodeDecimal(parseDecimalString('0.6'))));
    a.addAllocations(new MapFieldEntry().setKey(strategy(BUSINESS_ID, 'Business'))
        .setValue(encodeDecimal(parseDecimalString('0.4'))));
    return a;
}

function usd(): Security {
    return Security.create(new SecurityProto()
        .setUuid(UUID.random().toUUIDProto())
        .setProductType(ProductTypeProto.CURRENCY)
        .setAssetClass('Cash')
        .setCashDetails(new CashDetailsProto().setCashId('USD'))
        .setAsOf(ZonedDateTime.now().toProto()));
}

/** 10 shares at 99, with the allocation set before any child is built. */
function parent(type: TransactionTypeProto, alloc: StrategyAllocationProto | null): Transaction {
    const security = Security.create(new SecurityProto()
        .setUuid(UUID.random().toUUIDProto())
        .setProductType(ProductTypeProto.COMMON_STOCK)
        .setAssetClass('Equity')
        .setAsOf(ZonedDateTime.now().toProto()));
    const txn = new Transaction({
        tradeDate: TRADE_DATE, settlementDate: SETTLEMENT_DATE, asOfDate: AS_OF,
        price: new Decimal('99'), security, transactionType: new TransactionType(type),
        portfolio: dummyPortfolio(), quantity: new Decimal('10'),
    });
    if (alloc) txn.proto.setStrategyAllocation(alloc);
    else txn.proto.clearStrategyAllocation();
    return txn;
}

/** The parent as read back from bytes. */
function parsed(txn: Transaction): Transaction {
    return new Transaction(TransactionProto.deserializeBinary(txn.proto.serializeBinary()));
}

function weights(a: StrategyAllocationProto): Map<string, string> {
    const m = new Map<string, string>();
    for (const e of a.getAllocationsList()) {
        m.set(UUID.fromUUIDProto(e.getKey()!.getUuid())!.toString(),
            toDecimalJs(decodeDecimal(e.getValue()!)).toString());
    }
    return m;
}

function expectSameAllocation(expected: StrategyAllocationProto, actual: StrategyAllocationProto | undefined): void {
    expect(actual).toBeDefined();
    expect(UUID.fromUUIDProto(actual!.getUuid())!.toString()).toBe(ALLOCATION_ID);
    expect(UUID.fromUUIDProto(expected.getUuid())!.toString()).toBe(ALLOCATION_ID);
    expect(weights(expected)).toEqual(new Map([[CUSTOMER_ID, '0.6'], [BUSINESS_ID, '0.4']]));
    expect(weights(actual!)).toEqual(weights(expected));
}

const builders: [string, (p: Transaction) => Transaction][] = [
    ['createCashTransaction', p => Transaction.createCashTransaction(usd(), p)],
    ['addCashImpact', p => { Transaction.addCashImpact(p, usd()); return p.getCashTransaction()!; }],
];
const types: [string, TransactionTypeProto][] = [['BUY', TransactionTypeProto.BUY], ['SELL', TransactionTypeProto.SELL]];
const cases = types.flatMap(([t, type]) => builders.map(([b, build]) => [t, b, type, build] as const));

describe('LM-653: the cash child keeps its parent strategy allocation', () => {
    test.each(cases)('%s via %s: equal strategies, weights and id', (_t, _b, type, build) => {
        const p = parent(type, allocation());
        const cash = build(p);

        expectSameAllocation(p.proto.getStrategyAllocation()!, cash.proto.getStrategyAllocation());
        expectSameAllocation(p.proto.getStrategyAllocation()!, cash.getStrategyAllocation());
        expect(cash.proto.getStrategyAllocation()).not.toBe(p.proto.getStrategyAllocation());
    });

    test.each(types)('%s parsed from bytes with an allocation: the child gets it', (_t, type) => {
        const p = parsed(parent(type, allocation()));
        const cash = Transaction.createCashTransaction(usd(), p);
        expectSameAllocation(allocation(), cash.proto.getStrategyAllocation());
    });

    test.each(cases)('%s via %s: only the strategy changes', (t, _b, type, build) => {
        const cash = build(parent(type, allocation()));

        expect(cash.getTransactionType().proto).toBe(
            t === 'BUY' ? TransactionTypeProto.WITHDRAWAL : TransactionTypeProto.DEPOSIT);
        expect(cash.getQuantity().equals(new Decimal('990'))).toBe(true);
        expect(cash.getDirectedQuantity().toString()).toBe(t === 'BUY' ? '-990' : '990');
        expect(cash.getSecurity().proto.getCashDetails()!.getCashId()).toBe('USD');
        expect(cash.getTradeDate()).toEqual(TRADE_DATE);
        expect(cash.getSettlementDate()).toEqual(SETTLEMENT_DATE);
    });

    test.each(cases)('%s via %s: a parent parsed with no allocation gives a child with none', (_t, _b, type, build) => {
        const p = parsed(parent(type, null));
        expect(p.proto.hasStrategyAllocation()).toBe(false);

        let cash: Transaction | undefined;
        expect(() => { cash = build(p); }).not.toThrow();

        expect(cash!.proto.hasStrategyAllocation()).toBe(false);
        expect(p.getChildrenTransactions()[0].hasStrategyAllocation()).toBe(false);
    });

    test.each(types)('%s: the cash child round-trips with its allocation unchanged', (_t, type) => {
        const p = parent(type, allocation());
        const cash = Transaction.createCashTransaction(usd(), p);

        const bytes = cash.proto.serializeBinary();
        const copy = new Transaction(TransactionProto.deserializeBinary(bytes));

        expectSameAllocation(p.proto.getStrategyAllocation()!, copy.getStrategyAllocation());
    });

    test('mutating the parent allocation after the build leaves the child unchanged', () => {
        const p = parent(TransactionTypeProto.BUY, allocation());
        const cash = Transaction.createCashTransaction(usd(), p);

        p.proto.getStrategyAllocation()!.addAllocations(new MapFieldEntry()
            .setKey(strategy(UUID.random().toString(), 'Other'))
            .setValue(encodeDecimal(parseDecimalString('0.1'))));

        expect(p.proto.getStrategyAllocation()!.getAllocationsList()).toHaveLength(3);
        expectSameAllocation(allocation(), cash.proto.getStrategyAllocation());
    });

    test('bond BUY: the maturation is unchanged and its cash child inherits', () => {
        const bond = Security.create(new SecurityProto()
            .setUuid(UUID.random().toUUIDProto())
            .setProductType(ProductTypeProto.TREASURY_NOTE)
            .setAssetClass('FixedIncome')
            .setBondDetails(new BondDetailsProto()
                .setFaceValue(encodeDecimal(parseDecimalString('1000')))
                .setMaturityDate(new LocalDateProto().setYear(2031).setMonth(11).setDay(15))
                .setIssueDate(new LocalDateProto().setYear(2025).setMonth(11).setDay(15)))
            .setAsOf(ZonedDateTime.now().toProto()));
        const buy = new Transaction({
            tradeDate: TRADE_DATE, settlementDate: SETTLEMENT_DATE, asOfDate: AS_OF,
            price: new Decimal('99'), security: bond, transactionType: new TransactionType(TransactionTypeProto.BUY),
            portfolio: dummyPortfolio(), quantity: new Decimal('100000'),
        });
        buy.proto.setStrategyAllocation(allocation());

        Transaction.addCashImpact(buy, usd());
        Transaction.addDerivedTransactions(buy, usd());

        const maturation = buy.getChildrenTransactions()
            .find(c => c.getTransactionType() === TransactionTypeProto.MATURATION)!;
        // The maturation child is built as before LM-653: it holds the parent's proto.
        expect(maturation.getStrategyAllocation()).toBe(buy.proto.getStrategyAllocation());
        expect(new Transaction(maturation).getQuantity().equals(new Decimal('100000'))).toBe(true);

        expectSameAllocation(allocation(), buy.getCashTransaction()!.getStrategyAllocation());
        const maturityCash = new Transaction(maturation).getCashTransaction()!;
        expect(maturityCash.getTransactionType().proto).toBe(TransactionTypeProto.DEPOSIT);
        expect(maturityCash.getQuantity().equals(new Decimal('100000'))).toBe(true);
        expectSameAllocation(allocation(), maturityCash.getStrategyAllocation());
        expect(maturityCash.proto.getStrategyAllocation()).not.toBe(maturation.getStrategyAllocation());
    });
});
