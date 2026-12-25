"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const uuid_1 = require("../utils/uuid");
const assert = require("assert");
const transaction_1 = __importDefault(require("./transaction"));
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const datetime_1 = require("../utils/datetime");
const decimal_1 = require("../utils/decimal");
const decimal_js_1 = require("decimal.js");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const errors_1 = require("../errors");
const portfolio_test_1 = require("../portfolio/portfolio.test");
const security_1 = __importDefault(require("../security/security"));
const transaction_type_1 = require("./transaction_type");
test('test the transaction wrapper', () => {
    testSerialization();
});
function testSerialization() {
    const transaction = dummyTransaction();
    assert(transaction.getTransactionType().toString() === 'BUY');
    assert(transaction.getDirectedQuantity().toNumber() > 0);
}
function dummyTransaction() {
    return new transaction_1.default(new transaction_pb_1.TransactionProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setAsOf(datetime_1.ZonedDateTime.now().toProto())
        .setTradeDate(new local_date_pb_1.LocalDateProto().setYear(2021).setMonth(1).setDay(1))
        .setTransactionType(transaction_type_pb_1.TransactionTypeProto.BUY)
        .setQuantity((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('1000.00')))
        .setSettlementDate(new local_date_pb_1.LocalDateProto().setYear(2021).setMonth(1).setDay(1)));
}
// LM-686 metric 1: the Amazon 265 call (multiplier 100), booked through the
// public constructor and addCashImpact. Cash = quantity x per-share price x
// contract multiplier; parity with Java's TransactionChildrenTest.
function amazonCall(multiplier) {
    const details = new security_pb_1.OptionDetailsProto()
        .setOptionType(security_pb_1.OptionDetailsProto.OptionType.CALL)
        .setStrike((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('265')))
        .setExpiryDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(security_pb_1.OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setSettlementType(security_pb_1.OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuid_1.UUID.random().toUUIDProto()))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK);
    if (multiplier !== undefined)
        details.setMultiplier((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(multiplier)));
    return security_1.default.create(new security_pb_1.SecurityProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)
        .setOptionDetails(details)
        .setAsOf(datetime_1.ZonedDateTime.now().toProto()));
}
function usd() {
    return security_1.default.create(new security_pb_1.SecurityProto()
        .setUuid(uuid_1.UUID.random().toUUIDProto())
        .setProductType(product_type_pb_1.ProductTypeProto.CURRENCY)
        .setAssetClass('Cash')
        .setCashDetails(new security_pb_1.CashDetailsProto().setCashId('USD'))
        .setAsOf(datetime_1.ZonedDateTime.now().toProto()));
}
function optionTrade(security, type, quantity, price) {
    const txn = new transaction_1.default({
        tradeDate: new Date(2026, 11, 22), settlementDate: new Date(2026, 11, 23), asOfDate: new Date(2026, 11, 22, 10),
        price: new decimal_js_1.Decimal(price), security, transactionType: new transaction_type_1.TransactionType(type),
        portfolio: (0, portfolio_test_1.dummyPortfolio)(), quantity: new decimal_js_1.Decimal(quantity),
    });
    transaction_1.default.addCashImpact(txn, usd());
    return txn;
}
describe('LM-686: option cash leg', () => {
    test('buying 10 at 1.42 settles 1,420; selling 4 at 2.00 settles 800', () => {
        const buy = optionTrade(amazonCall('100'), transaction_type_pb_1.TransactionTypeProto.BUY, '10', '1.42').getCashTransaction();
        expect(buy.getTransactionType().proto).toBe(transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL);
        expect(buy.getQuantity().eq(new decimal_js_1.Decimal('1420'))).toBe(true);
        const sell = optionTrade(amazonCall('100'), transaction_type_pb_1.TransactionTypeProto.SELL, '4', '2.00').getCashTransaction();
        expect(sell.getTransactionType().proto).toBe(transaction_type_pb_1.TransactionTypeProto.DEPOSIT);
        expect(sell.getQuantity().eq(new decimal_js_1.Decimal('800'))).toBe(true);
    });
    test('an option with no multiplier raises the typed input error at the cash leg', () => {
        let caught;
        try {
            optionTrade(amazonCall(undefined), transaction_type_pb_1.TransactionTypeProto.BUY, '10', '1.42');
        }
        catch (e) {
            caught = e;
        }
        expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
        expect(caught.violations).toHaveLength(1);
        expect(caught.field).toBe('option_details.multiplier');
    });
});
//# sourceMappingURL=transaction.test.js.map