"use strict";
// LM-690: the stock and cash legs of an exercise or assignment, with the
// Pub 550 premium on the stock leg. The parent is built the one way a service
// builds it, `new Transaction(proto)`, with no children. The same cases as
// Java ExerciseChildrenTest. See docs/adr/option_events_and_position_effect.md.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const decimal_js_1 = require("decimal.js");
const position_status_pb_1 = require("../../../fintekkers/models/position/position_status_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const position_effect_pb_1 = require("../../../fintekkers/models/transaction/position_effect_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const errors_1 = require("../errors");
const portfolio_test_1 = require("../portfolio/portfolio.test");
const Price_1 = require("../price/Price");
const security_1 = __importDefault(require("../security/security"));
const decimal_1 = require("../utils/decimal");
const datetime_1 = require("../utils/datetime");
const uuid_1 = require("../utils/uuid");
const exercise_children_1 = require("./exercise_children");
const transaction_1 = __importDefault(require("./transaction"));
const transaction_rules_1 = require("./transaction_rules");
const UNDERLYING_ID = '69000000-0000-4000-8000-0000000000a1';
function uuid(id) {
    return new uuid_1.UUID(uuid_1.UUID.fromString(id)).toUUIDProto();
}
const decimal = (s) => (0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(s));
function underlying() {
    return security_1.default.create(new security_pb_1.SecurityProto().setUuid(uuid(UNDERLYING_ID)).setAsOf(datetime_1.ZonedDateTime.now().toProto())
        .setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK).setIssuerName('AMZN'));
}
function usd() {
    return security_1.default.create(new security_pb_1.SecurityProto().setUuid(uuid('69000000-0000-4000-8000-0000000000c1'))
        .setProductType(product_type_pb_1.ProductTypeProto.CURRENCY).setCashDetails(new security_pb_1.CashDetailsProto().setCashId('USD'))
        .setAsOf(datetime_1.ZonedDateTime.now().toProto()));
}
/** An AMZN option on UNDERLYING_ID, expiring 2026-10-16, multiplier 100. */
function option(kind, strike) {
    const details = new security_pb_1.OptionDetailsProto()
        .setOptionType(kind)
        .setStrike(decimal(strike))
        .setExpiryDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(security_pb_1.OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setMultiplier(decimal('100'))
        .setSettlementType(security_pb_1.OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuid(UNDERLYING_ID)))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK);
    return new security_pb_1.SecurityProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setAsOf(datetime_1.ZonedDateTime.now().toProto())
        .setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)
        .setIssuerName('AMZN option')
        .setOptionDetails(details);
}
/** The EXERCISE or ASSIGNMENT parent: `contracts` of `security`, no children. */
function event(type, security, contracts) {
    return new transaction_1.default(new transaction_pb_1.TransactionProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setAsOf(datetime_1.ZonedDateTime.now().toProto())
        .setPortfolio((0, portfolio_test_1.dummyPortfolio)().proto)
        .setSecurity(security)
        .setTransactionType(type)
        .setQuantity(decimal(contracts))
        .setTradeDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setSettlementDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(10).setDay(19))
        .setPositionStatus(position_status_pb_1.PositionStatusProto.EXECUTED));
}
const CALL = security_pb_1.OptionDetailsProto.OptionType.CALL;
const PUT = security_pb_1.OptionDetailsProto.OptionType.PUT;
function build(type, kind, strike, contracts, lotPremium, lotContracts, closedBefore) {
    return (0, exercise_children_1.buildExerciseChildren)(event(type, option(kind, strike), contracts), underlying(), new decimal_js_1.Decimal(lotPremium), lotContracts, closedBefore, usd());
}
const shortCall265Assigned = () => build(transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '1', '142.00', 1, 0);
/**
 * Checks one golden: the stock leg's side, quantity, price, adjustment and
 * cost or proceeds, the signed cash, and the structure (guardrails 2 and 4):
 * exactly two children, stock then cash, the stock leg with none and no
 * position_effect, no FEE child, and a clean validate.
 */
function expectLegs(parent, side, shares, strike, adjustment, costOrProceeds, signedCash) {
    const children = parent.getChildrenTransactions().map(c => new transaction_1.default(c));
    expect(children).toHaveLength(2);
    const [stock, cash] = children;
    expect(stock.isCashSecurity()).toBe(false);
    expect(stock.getSecurity().getID().toString()).toBe(UNDERLYING_ID);
    expect(stock.getTransactionType().proto).toBe(side);
    expect(stock.getQuantity().eq(shares)).toBe(true);
    const price = (0, decimal_1.toDecimalJs)((0, decimal_1.decodeDecimal)((0, Price_1.resolvedPriceDecimal)(stock.getPrice())));
    expect(price.eq(strike)).toBe(true);
    expect(stock.getPremiumBasisAdjustment().eq(adjustment)).toBe(true);
    expect(price.times(stock.getQuantity()).plus(stock.getPremiumBasisAdjustment()).eq(costOrProceeds)).toBe(true);
    expect(stock.getChildrenTransactions()).toHaveLength(0);
    expect(stock.proto.getPositionEffect()).toBe(position_effect_pb_1.PositionEffectProto.POSITION_EFFECT_UNSPECIFIED);
    expect(cash.isCashSecurity()).toBe(true);
    expect(cash.getTransactionType().proto).toBe(side === transaction_type_pb_1.TransactionTypeProto.BUY
        ? transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL : transaction_type_pb_1.TransactionTypeProto.DEPOSIT);
    expect(cash.getDirectedQuantity().eq(signedCash)).toBe(true);
    expect(cash.getPremiumBasisAdjustment()).toBeNull();
    for (const child of children)
        expect(child.getTransactionType().proto).not.toBe(transaction_type_pb_1.TransactionTypeProto.FEE);
    expect((0, transaction_rules_1.validate)(parent.proto)).toEqual([]);
}
describe('LM-690: exercise and assignment legs with the Pub 550 premium', () => {
    test('metric 1: a long call bought at 2.00, strike 100, exercised buys 100 at 100, cost 10,200', () => {
        expectLegs(build(transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE, CALL, '100', '1', '200.00', 1, 0), transaction_type_pb_1.TransactionTypeProto.BUY, '100', '100', '200', '10200', '-10000');
    });
    test('metric 2: a long put bought at 2.00, strike 100, exercised sells 100 at 100, proceeds 9,800', () => {
        expectLegs(build(transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE, PUT, '100', '1', '200.00', 1, 0), transaction_type_pb_1.TransactionTypeProto.SELL, '100', '100', '-200', '9800', '10000');
    });
    test('metric 3 golden: a 265 call written at 1.42 and assigned sells 100 at 265, proceeds 26,642', () => {
        expectLegs(shortCall265Assigned(), transaction_type_pb_1.TransactionTypeProto.SELL, '100', '265', '142', '26642', '26500');
    });
    test('metric 3: the parent survives the wire with both legs, tag 33 and the underlying', () => {
        const read = new transaction_1.default(transaction_pb_1.TransactionProto.deserializeBinary(shortCall265Assigned().proto.serializeBinary()));
        const children = read.getChildrenTransactions().map(c => new transaction_1.default(c));
        expect(children).toHaveLength(2);
        expect(children[0].getPremiumBasisAdjustment().eq(142)).toBe(true);
        expect(children[0].getSecurity().getID().toString()).toBe(UNDERLYING_ID);
        expect(children[1].proto.hasPremiumBasisAdjustment()).toBe(false);
        expect((0, transaction_rules_1.validate)(read.proto)).toEqual([]);
    });
    test('metric 4 golden: a 200 put written at 3.00 and assigned buys 100 at 200, cost 19,700', () => {
        expectLegs(build(transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, PUT, '200', '1', '300.00', 1, 0), transaction_type_pb_1.TransactionTypeProto.BUY, '100', '200', '-300', '19700', '-20000');
    });
    test('metric 5: assigning 2 of 3 calls written at 1.42 sells 200 at 265 with +284', () => {
        expectLegs(build(transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '2', '426.00', 3, 0), transaction_type_pb_1.TransactionTypeProto.SELL, '200', '265', '284', '53284', '53000');
    });
    test('metric 5: the event that closes the last contract gets the remainder cent', () => {
        const first = build(transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '2', '425.00', 3, 0);
        const last = build(transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '1', '425.00', 3, 2);
        expect(new transaction_1.default(first.getChildrenTransactions()[0]).getPremiumBasisAdjustment().eq('283.32')).toBe(true);
        expect(new transaction_1.default(last.getChildrenTransactions()[0]).getPremiumBasisAdjustment().eq('141.68')).toBe(true);
    });
});
function raisedField(fn) {
    try {
        fn();
    }
    catch (e) {
        if (e instanceof errors_1.ModelValidationError)
            return e.field;
        throw e;
    }
    return undefined;
}
describe('LM-690: typed refusals, before the parent changes', () => {
    test.each([
        ['transaction_type', transaction_type_pb_1.TransactionTypeProto.BUY, option(CALL, '265'), '1', 1],
        ['closing', transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, option(CALL, '265'), '2', 1],
        ['quantity', transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT, option(CALL, '265'), '1.5', 3],
    ])('%s', (field, type, security, contracts, lot) => {
        const parent = event(type, security, contracts);
        expect(raisedField(() => (0, exercise_children_1.buildExerciseChildren)(parent, underlying(), new decimal_js_1.Decimal('142'), lot, 0, usd())))
            .toBe(field);
        expect(parent.getChildrenTransactions()).toHaveLength(0);
    });
    test('a parent that already has its legs', () => {
        const built = shortCall265Assigned();
        expect(raisedField(() => (0, exercise_children_1.buildExerciseChildren)(built, underlying(), new decimal_js_1.Decimal('142'), 1, 0, usd())))
            .toBe('child_transactions');
        expect(built.getChildrenTransactions()).toHaveLength(2);
    });
});
describe('LM-690 guardrail 3: the tag 33 rule in validate', () => {
    test('missing on the stock leg violates', () => {
        const proto = shortCall265Assigned().proto;
        proto.getChildtransactionsList()[0].clearPremiumBasisAdjustment();
        const out = (0, transaction_rules_1.validate)(proto);
        expect(out).toHaveLength(1);
        expect(out[0].getField()).toBe('child_transactions[0].premium_basis_adjustment');
        expect(out[0].getMessage().startsWith(`${transaction_rules_1.PREMIUM_ADJUSTMENT_MISSING}: `)).toBe(true);
    });
    test('on a plain BUY violates', () => {
        const buy = new transaction_pb_1.TransactionProto().setUuid(uuid_1.UUID.random().toUUIDProto())
            .setSecurity(underlying().proto).setTransactionType(transaction_type_pb_1.TransactionTypeProto.BUY)
            .setPremiumBasisAdjustment(decimal('0'));
        const out = (0, transaction_rules_1.validate)(buy);
        expect(out).toHaveLength(1);
        expect(out[0].getField()).toBe('premium_basis_adjustment');
        expect(out[0].getMessage().startsWith(`${transaction_rules_1.PREMIUM_ADJUSTMENT_NOT_ALLOWED}: `)).toBe(true);
    });
    test('zero on the stock leg is clean; on the cash leg it violates', () => {
        const proto = shortCall265Assigned().proto;
        proto.getChildtransactionsList()[0].setPremiumBasisAdjustment(decimal('0'));
        expect((0, transaction_rules_1.validate)(proto)).toEqual([]);
        proto.getChildtransactionsList()[1].setPremiumBasisAdjustment(decimal('0'));
        const out = (0, transaction_rules_1.validate)(proto);
        expect(out).toHaveLength(1);
        expect(out[0].getField()).toBe('child_transactions[1].premium_basis_adjustment');
    });
});
//# sourceMappingURL=exercise_children.test.js.map