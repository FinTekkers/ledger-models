"use strict";
// LM-653: the auto USD cash child of a BUY or SELL keeps a copy of its
// parent's strategy allocation (same strategies, same weights, same id). A
// parent with no allocation gives a child with none. Parity with Java's
// CashChildStrategyTest. In-memory fixtures only.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const decimal_js_1 = require("decimal.js");
const object_type_pb_1 = require("../../../fintekkers/models/util/object_type_pb");
const strategy_allocation_pb_1 = require("../../../fintekkers/models/strategy/strategy_allocation_pb");
const strategy_pb_1 = require("../../../fintekkers/models/strategy/strategy_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const object_types_1 = require("../../util/object-types");
const portfolio_test_1 = require("../portfolio/portfolio.test");
const security_1 = __importDefault(require("../security/security"));
const decimal_1 = require("../utils/decimal");
const datetime_1 = require("../utils/datetime");
const uuid_1 = require("../utils/uuid");
const transaction_1 = __importDefault(require("./transaction"));
const transaction_type_1 = require("./transaction_type");
const ALLOCATION_ID = '65300000-0000-4000-8000-000000000001';
const CUSTOMER_ID = '65300000-0000-4000-8000-000000000002';
const BUSINESS_ID = '65300000-0000-4000-8000-000000000003';
const TRADE_DATE = new Date(2026, 11, 22);
const SETTLEMENT_DATE = new Date(2026, 11, 24);
const AS_OF = new Date(2026, 11, 22, 10, 0, 0);
function uuid(id) {
    return new uuid_1.UUID(uuid_1.UUID.fromString(id)).toUUIDProto();
}
function strategy(id, name) {
    const s = new strategy_pb_1.StrategyProto()
        .setUuid(uuid(id))
        .setAsOf(datetime_1.ZonedDateTime.now().toProto())
        .setStrategyName(name);
    (0, object_types_1.stamp)(s, object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_STRATEGY);
    return s;
}
/** Two strategies at 0.6 / 0.4. */
function allocation() {
    const a = new strategy_allocation_pb_1.StrategyAllocationProto()
        .setUuid(uuid(ALLOCATION_ID))
        .setAsOf(datetime_1.ZonedDateTime.now().toProto());
    (0, object_types_1.stamp)(a, object_type_pb_1.ObjectTypeProto.OBJECT_TYPE_STRATEGY_ALLOCATION);
    a.addAllocations(new strategy_allocation_pb_1.MapFieldEntry().setKey(strategy(CUSTOMER_ID, 'Customer'))
        .setValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('0.6'))));
    a.addAllocations(new strategy_allocation_pb_1.MapFieldEntry().setKey(strategy(BUSINESS_ID, 'Business'))
        .setValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('0.4'))));
    return a;
}
function usd() {
    return security_1.default.create(new security_pb_1.SecurityProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setProductType(product_type_pb_1.ProductTypeProto.CURRENCY)
        .setAssetClass('Cash')
        .setCashDetails(new security_pb_1.CashDetailsProto().setCashId('USD'))
        .setAsOf(datetime_1.ZonedDateTime.now().toProto()));
}
/** 10 shares at 99, with the allocation set before any child is built. */
function parent(type, alloc) {
    const security = security_1.default.create(new security_pb_1.SecurityProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK)
        .setAssetClass('Equity')
        .setAsOf(datetime_1.ZonedDateTime.now().toProto()));
    const txn = new transaction_1.default({
        tradeDate: TRADE_DATE, settlementDate: SETTLEMENT_DATE, asOfDate: AS_OF,
        price: new decimal_js_1.Decimal('99'), security, transactionType: new transaction_type_1.TransactionType(type),
        portfolio: (0, portfolio_test_1.dummyPortfolio)(), quantity: new decimal_js_1.Decimal('10'),
    });
    if (alloc)
        txn.proto.setStrategyAllocation(alloc);
    else
        txn.proto.clearStrategyAllocation();
    return txn;
}
/** The parent as read back from bytes. */
function parsed(txn) {
    return new transaction_1.default(transaction_pb_1.TransactionProto.deserializeBinary(txn.proto.serializeBinary()));
}
function weights(a) {
    const m = new Map();
    for (const e of a.getAllocationsList()) {
        m.set(uuid_1.UUID.fromUUIDProto(e.getKey().getUuid()).toString(), (0, decimal_1.toDecimalJs)((0, decimal_1.decodeDecimal)(e.getValue())).toString());
    }
    return m;
}
function expectSameAllocation(expected, actual) {
    expect(actual).toBeDefined();
    expect(uuid_1.UUID.fromUUIDProto(actual.getUuid()).toString()).toBe(ALLOCATION_ID);
    expect(uuid_1.UUID.fromUUIDProto(expected.getUuid()).toString()).toBe(ALLOCATION_ID);
    expect(weights(expected)).toEqual(new Map([[CUSTOMER_ID, '0.6'], [BUSINESS_ID, '0.4']]));
    expect(weights(actual)).toEqual(weights(expected));
}
const builders = [
    ['createCashTransaction', p => transaction_1.default.createCashTransaction(usd(), p)],
    ['addCashImpact', p => { transaction_1.default.addCashImpact(p, usd()); return p.getCashTransaction(); }],
];
const types = [['BUY', transaction_type_pb_1.TransactionTypeProto.BUY], ['SELL', transaction_type_pb_1.TransactionTypeProto.SELL]];
const cases = types.flatMap(([t, type]) => builders.map(([b, build]) => [t, b, type, build]));
describe('LM-653: the cash child keeps its parent strategy allocation', () => {
    test.each(cases)('%s via %s: equal strategies, weights and id', (_t, _b, type, build) => {
        const p = parent(type, allocation());
        const cash = build(p);
        expectSameAllocation(p.proto.getStrategyAllocation(), cash.proto.getStrategyAllocation());
        expectSameAllocation(p.proto.getStrategyAllocation(), cash.getStrategyAllocation());
        expect(cash.proto.getStrategyAllocation()).not.toBe(p.proto.getStrategyAllocation());
    });
    test.each(types)('%s parsed from bytes with an allocation: the child gets it', (_t, type) => {
        const p = parsed(parent(type, allocation()));
        const cash = transaction_1.default.createCashTransaction(usd(), p);
        expectSameAllocation(allocation(), cash.proto.getStrategyAllocation());
    });
    test.each(cases)('%s via %s: only the strategy changes', (t, _b, type, build) => {
        const cash = build(parent(type, allocation()));
        expect(cash.getTransactionType().proto).toBe(t === 'BUY' ? transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL : transaction_type_pb_1.TransactionTypeProto.DEPOSIT);
        expect(cash.getQuantity().equals(new decimal_js_1.Decimal('990'))).toBe(true);
        expect(cash.getDirectedQuantity().toString()).toBe(t === 'BUY' ? '-990' : '990');
        expect(cash.getSecurity().proto.getCashDetails().getCashId()).toBe('USD');
        expect(cash.getTradeDate()).toEqual(TRADE_DATE);
        expect(cash.getSettlementDate()).toEqual(SETTLEMENT_DATE);
    });
    test.each(cases)('%s via %s: a parent parsed with no allocation gives a child with none', (_t, _b, type, build) => {
        const p = parsed(parent(type, null));
        expect(p.proto.hasStrategyAllocation()).toBe(false);
        let cash;
        expect(() => { cash = build(p); }).not.toThrow();
        expect(cash.proto.hasStrategyAllocation()).toBe(false);
        expect(p.getChildrenTransactions()[0].hasStrategyAllocation()).toBe(false);
    });
    test.each(types)('%s: the cash child round-trips with its allocation unchanged', (_t, type) => {
        const p = parent(type, allocation());
        const cash = transaction_1.default.createCashTransaction(usd(), p);
        const bytes = cash.proto.serializeBinary();
        const copy = new transaction_1.default(transaction_pb_1.TransactionProto.deserializeBinary(bytes));
        expectSameAllocation(p.proto.getStrategyAllocation(), copy.getStrategyAllocation());
    });
    test('mutating the parent allocation after the build leaves the child unchanged', () => {
        const p = parent(transaction_type_pb_1.TransactionTypeProto.BUY, allocation());
        const cash = transaction_1.default.createCashTransaction(usd(), p);
        p.proto.getStrategyAllocation().addAllocations(new strategy_allocation_pb_1.MapFieldEntry()
            .setKey(strategy(uuid_1.UUID.random().toString(), 'Other'))
            .setValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('0.1'))));
        expect(p.proto.getStrategyAllocation().getAllocationsList()).toHaveLength(3);
        expectSameAllocation(allocation(), cash.proto.getStrategyAllocation());
    });
    test('bond BUY: the maturation is unchanged and its cash child inherits', () => {
        const bond = security_1.default.create(new security_pb_1.SecurityProto()
            .setUuid(uuid_1.UUID.random().toUUIDProto())
            .setProductType(product_type_pb_1.ProductTypeProto.TREASURY_NOTE)
            .setAssetClass('FixedIncome')
            .setBondDetails(new security_pb_1.BondDetailsProto()
            .setFaceValue((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('1000')))
            .setMaturityDate(new local_date_pb_1.LocalDateProto().setYear(2031).setMonth(11).setDay(15))
            .setIssueDate(new local_date_pb_1.LocalDateProto().setYear(2025).setMonth(11).setDay(15)))
            .setAsOf(datetime_1.ZonedDateTime.now().toProto()));
        const buy = new transaction_1.default({
            tradeDate: TRADE_DATE, settlementDate: SETTLEMENT_DATE, asOfDate: AS_OF,
            price: new decimal_js_1.Decimal('99'), security: bond, transactionType: new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.BUY),
            portfolio: (0, portfolio_test_1.dummyPortfolio)(), quantity: new decimal_js_1.Decimal('100000'),
        });
        buy.proto.setStrategyAllocation(allocation());
        transaction_1.default.addCashImpact(buy, usd());
        transaction_1.default.addDerivedTransactions(buy, usd());
        const maturation = buy.getChildrenTransactions()
            .find(c => c.getTransactionType() === transaction_type_pb_1.TransactionTypeProto.MATURATION);
        // The maturation child is built as before LM-653: it holds the parent's proto.
        expect(maturation.getStrategyAllocation()).toBe(buy.proto.getStrategyAllocation());
        expect(new transaction_1.default(maturation).getQuantity().equals(new decimal_js_1.Decimal('100000'))).toBe(true);
        expectSameAllocation(allocation(), buy.getCashTransaction().getStrategyAllocation());
        const maturityCash = new transaction_1.default(maturation).getCashTransaction();
        expect(maturityCash.getTransactionType().proto).toBe(transaction_type_pb_1.TransactionTypeProto.DEPOSIT);
        expect(maturityCash.getQuantity().equals(new decimal_js_1.Decimal('100000'))).toBe(true);
        expectSameAllocation(allocation(), maturityCash.getStrategyAllocation());
        expect(maturityCash.proto.getStrategyAllocation()).not.toBe(maturation.getStrategyAllocation());
    });
});
//# sourceMappingURL=cash_child_strategy.test.js.map