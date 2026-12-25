import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { UUID } from '../utils/uuid';

import assert = require('assert');
import Transaction from './transaction';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';

import { DecimalValueProto } from '../../../fintekkers/models/util/decimal_value_pb';
import { ZonedDateTime } from '../utils/datetime';
import { encodeDecimal, parseDecimalString } from '../utils/decimal';
import { Decimal } from 'decimal.js';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { CashDetailsProto, OptionDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { ModelValidationError } from '../errors';
import { dummyPortfolio } from '../portfolio/portfolio.test';
import Security from '../security/security';
import { TransactionType } from './transaction_type';


test('test the transaction wrapper', () => {
    testSerialization();
  });

function testSerialization(): void {
    const transaction = dummyTransaction();

    assert(transaction.getTransactionType().toString() === 'BUY');
    assert(transaction.getDirectedQuantity().toNumber() > 0);
}

function dummyTransaction() {

    return new Transaction(new TransactionProto()
    .setUuid(UUID.random().toUUIDProto())
    .setAsOf(ZonedDateTime.now().toProto())
    .setTradeDate(new LocalDateProto().setYear(2021).setMonth(1).setDay(1))
    .setTransactionType(TransactionTypeProto.BUY)
    .setQuantity(encodeDecimal(parseDecimalString('1000.00')))
    .setSettlementDate(new LocalDateProto().setYear(2021).setMonth(1).setDay(1)));
}


// LM-686 metric 1: the Amazon 265 call (multiplier 100), booked through the
// public constructor and addCashImpact. Cash = quantity x per-share price x
// contract multiplier; parity with Java's TransactionChildrenTest.
function amazonCall(multiplier: string | undefined): Security {
    const details = new OptionDetailsProto()
        .setOptionType(OptionDetailsProto.OptionType.CALL)
        .setStrike(encodeDecimal(parseDecimalString('265')))
        .setExpiryDate(new LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setSettlementType(OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new SecurityProto().setIsLink(true).setUuid(UUID.random().toUUIDProto()))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(ProductTypeProto.COMMON_STOCK);
    if (multiplier !== undefined) details.setMultiplier(encodeDecimal(parseDecimalString(multiplier)));
    return Security.create(new SecurityProto()
        .setUuid(UUID.random().toUUIDProto())
        .setProductType(ProductTypeProto.EQUITY_VANILLA)
        .setOptionDetails(details)
        .setAsOf(ZonedDateTime.now().toProto()));
}

function usd(): Security {
    return Security.create(new SecurityProto()
        .setUuid(UUID.random().toUUIDProto())
        .setProductType(ProductTypeProto.CURRENCY)
        .setAssetClass('Cash')
        .setCashDetails(new CashDetailsProto().setCashId('USD'))
        .setAsOf(ZonedDateTime.now().toProto()));
}

function optionTrade(security: Security, type: TransactionTypeProto, quantity: string, price: string): Transaction {
    const txn = new Transaction({
        tradeDate: new Date(2026, 11, 22), settlementDate: new Date(2026, 11, 23), asOfDate: new Date(2026, 11, 22, 10),
        price: new Decimal(price), security, transactionType: new TransactionType(type),
        portfolio: dummyPortfolio(), quantity: new Decimal(quantity),
    });
    Transaction.addCashImpact(txn, usd());
    return txn;
}

describe('LM-686: option cash leg', () => {
    test('buying 10 at 1.42 settles 1,420; selling 4 at 2.00 settles 800', () => {
        const buy = optionTrade(amazonCall('100'), TransactionTypeProto.BUY, '10', '1.42').getCashTransaction()!;
        expect(buy.getTransactionType().proto).toBe(TransactionTypeProto.WITHDRAWAL);
        expect(buy.getQuantity().eq(new Decimal('1420'))).toBe(true);

        const sell = optionTrade(amazonCall('100'), TransactionTypeProto.SELL, '4', '2.00').getCashTransaction()!;
        expect(sell.getTransactionType().proto).toBe(TransactionTypeProto.DEPOSIT);
        expect(sell.getQuantity().eq(new Decimal('800'))).toBe(true);
    });

    test('an option with no multiplier raises the typed input error at the cash leg', () => {
        let caught: unknown;
        try {
            optionTrade(amazonCall(undefined), TransactionTypeProto.BUY, '10', '1.42');
        } catch (e) {
            caught = e;
        }
        expect(caught).toBeInstanceOf(ModelValidationError);
        expect((caught as ModelValidationError).violations).toHaveLength(1);
        expect((caught as ModelValidationError).field).toBe('option_details.multiplier');
    });
});
