// LM-690: the stock and cash legs of an exercise or assignment, with the
// Pub 550 premium on the stock leg. The parent is built the one way a service
// builds it, `new Transaction(proto)`, with no children. The same cases as
// Java ExerciseChildrenTest. See docs/adr/option_events_and_position_effect.md.

import { Decimal } from 'decimal.js';
import { PositionStatusProto } from '../../../fintekkers/models/position/position_status_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { CashDetailsProto, OptionDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { PositionEffectProto } from '../../../fintekkers/models/transaction/position_effect_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { TransactionTypeProto } from '../../../fintekkers/models/transaction/transaction_type_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { ModelValidationError } from '../errors';
import { dummyPortfolio } from '../portfolio/portfolio.test';
import { resolvedPriceDecimal } from '../price/Price';
import Security from '../security/security';
import { decodeDecimal, encodeDecimal, parseDecimalString, toDecimalJs } from '../utils/decimal';
import { ZonedDateTime } from '../utils/datetime';
import { UUID } from '../utils/uuid';
import { buildExerciseChildren } from './exercise_children';
import Transaction from './transaction';
import { PREMIUM_ADJUSTMENT_MISSING, PREMIUM_ADJUSTMENT_NOT_ALLOWED, validate } from './transaction_rules';

const UNDERLYING_ID = '69000000-0000-4000-8000-0000000000a1';

function uuid(id: string) {
    return new UUID(UUID.fromString(id)).toUUIDProto();
}

const decimal = (s: string) => encodeDecimal(parseDecimalString(s));

function underlying(): Security {
    return Security.create(new SecurityProto().setUuid(uuid(UNDERLYING_ID)).setAsOf(ZonedDateTime.now().toProto())
        .setProductType(ProductTypeProto.COMMON_STOCK).setIssuerName('AMZN'));
}

function usd(): Security {
    return Security.create(new SecurityProto().setUuid(uuid('69000000-0000-4000-8000-0000000000c1'))
        .setProductType(ProductTypeProto.CURRENCY).setCashDetails(new CashDetailsProto().setCashId('USD'))
        .setAsOf(ZonedDateTime.now().toProto()));
}

/** An AMZN option on UNDERLYING_ID, expiring 2026-10-16, multiplier 100. */
function option(kind: OptionDetailsProto.OptionType, strike: string): SecurityProto {
    const details = new OptionDetailsProto()
        .setOptionType(kind)
        .setStrike(decimal(strike))
        .setExpiryDate(new LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setMultiplier(decimal('100'))
        .setSettlementType(OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new SecurityProto().setIsLink(true).setUuid(uuid(UNDERLYING_ID)))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(ProductTypeProto.COMMON_STOCK);
    return new SecurityProto()
        .setUuid(UUID.random().toUUIDProto())
        .setAsOf(ZonedDateTime.now().toProto())
        .setProductType(ProductTypeProto.EQUITY_VANILLA)
        .setIssuerName('AMZN option')
        .setOptionDetails(details);
}

/** The EXERCISE or ASSIGNMENT parent: `contracts` of `security`, no children. */
function event(type: TransactionTypeProto, security: SecurityProto, contracts: string): Transaction {
    return new Transaction(new TransactionProto()
        .setUuid(UUID.random().toUUIDProto())
        .setAsOf(ZonedDateTime.now().toProto())
        .setPortfolio(dummyPortfolio().proto)
        .setSecurity(security)
        .setTransactionType(type)
        .setQuantity(decimal(contracts))
        .setTradeDate(new LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setSettlementDate(new LocalDateProto().setYear(2026).setMonth(10).setDay(19))
        .setPositionStatus(PositionStatusProto.EXECUTED));
}

const CALL = OptionDetailsProto.OptionType.CALL;
const PUT = OptionDetailsProto.OptionType.PUT;

function build(type: TransactionTypeProto, kind: OptionDetailsProto.OptionType, strike: string, contracts: string,
               lotPremium: string, lotContracts: number, closedBefore: number): Transaction {
    return buildExerciseChildren(event(type, option(kind, strike), contracts), underlying(),
        new Decimal(lotPremium), lotContracts, closedBefore, usd());
}

const shortCall265Assigned = () => build(TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '1', '142.00', 1, 0);

/**
 * Checks one golden: the stock leg's side, quantity, price, adjustment and
 * cost or proceeds, the signed cash, and the structure (guardrails 2 and 4):
 * exactly two children, stock then cash, the stock leg with none and no
 * position_effect, no FEE child, and a clean validate.
 */
function expectLegs(parent: Transaction, side: TransactionTypeProto, shares: string, strike: string,
                    adjustment: string, costOrProceeds: string, signedCash: string): void {
    const children = parent.getChildrenTransactions().map(c => new Transaction(c));
    expect(children).toHaveLength(2);
    const [stock, cash] = children;

    expect(stock.isCashSecurity()).toBe(false);
    expect(stock.getSecurity().getID().toString()).toBe(UNDERLYING_ID);
    expect(stock.getTransactionType().proto).toBe(side);
    expect(stock.getQuantity().eq(shares)).toBe(true);
    const price = toDecimalJs(decodeDecimal(resolvedPriceDecimal(stock.getPrice())!));
    expect(price.eq(strike)).toBe(true);
    expect(stock.getPremiumBasisAdjustment()!.eq(adjustment)).toBe(true);
    expect(price.times(stock.getQuantity()).plus(stock.getPremiumBasisAdjustment()!).eq(costOrProceeds)).toBe(true);
    expect(stock.getChildrenTransactions()).toHaveLength(0);
    expect(stock.proto.getPositionEffect()).toBe(PositionEffectProto.POSITION_EFFECT_UNSPECIFIED);

    expect(cash.isCashSecurity()).toBe(true);
    expect(cash.getTransactionType().proto).toBe(side === TransactionTypeProto.BUY
        ? TransactionTypeProto.WITHDRAWAL : TransactionTypeProto.DEPOSIT);
    expect(cash.getDirectedQuantity().eq(signedCash)).toBe(true);
    expect(cash.getPremiumBasisAdjustment()).toBeNull();

    for (const child of children) expect(child.getTransactionType().proto).not.toBe(TransactionTypeProto.FEE);
    expect(validate(parent.proto)).toEqual([]);
}

describe('LM-690: exercise and assignment legs with the Pub 550 premium', () => {
    test('metric 1: a long call bought at 2.00, strike 100, exercised buys 100 at 100, cost 10,200', () => {
        expectLegs(build(TransactionTypeProto.OPTION_EXERCISE, CALL, '100', '1', '200.00', 1, 0),
            TransactionTypeProto.BUY, '100', '100', '200', '10200', '-10000');
    });

    test('metric 2: a long put bought at 2.00, strike 100, exercised sells 100 at 100, proceeds 9,800', () => {
        expectLegs(build(TransactionTypeProto.OPTION_EXERCISE, PUT, '100', '1', '200.00', 1, 0),
            TransactionTypeProto.SELL, '100', '100', '-200', '9800', '10000');
    });

    test('metric 3 golden: a 265 call written at 1.42 and assigned sells 100 at 265, proceeds 26,642', () => {
        expectLegs(shortCall265Assigned(), TransactionTypeProto.SELL, '100', '265', '142', '26642', '26500');
    });

    test('metric 3: the parent survives the wire with both legs, tag 33 and the underlying', () => {
        const read = new Transaction(TransactionProto.deserializeBinary(shortCall265Assigned().proto.serializeBinary()));
        const children = read.getChildrenTransactions().map(c => new Transaction(c));
        expect(children).toHaveLength(2);
        expect(children[0].getPremiumBasisAdjustment()!.eq(142)).toBe(true);
        expect(children[0].getSecurity().getID().toString()).toBe(UNDERLYING_ID);
        expect(children[1].proto.hasPremiumBasisAdjustment()).toBe(false);
        expect(validate(read.proto)).toEqual([]);
    });

    test('metric 4 golden: a 200 put written at 3.00 and assigned buys 100 at 200, cost 19,700', () => {
        expectLegs(build(TransactionTypeProto.OPTION_ASSIGNMENT, PUT, '200', '1', '300.00', 1, 0),
            TransactionTypeProto.BUY, '100', '200', '-300', '19700', '-20000');
    });

    test('metric 5: assigning 2 of 3 calls written at 1.42 sells 200 at 265 with +284', () => {
        expectLegs(build(TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '2', '426.00', 3, 0),
            TransactionTypeProto.SELL, '200', '265', '284', '53284', '53000');
    });

    test('metric 5: the event that closes the last contract gets the remainder cent', () => {
        const first = build(TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '2', '425.00', 3, 0);
        const last = build(TransactionTypeProto.OPTION_ASSIGNMENT, CALL, '265', '1', '425.00', 3, 2);
        expect(new Transaction(first.getChildrenTransactions()[0]).getPremiumBasisAdjustment()!.eq('283.32')).toBe(true);
        expect(new Transaction(last.getChildrenTransactions()[0]).getPremiumBasisAdjustment()!.eq('141.68')).toBe(true);
    });
});

function raisedField(fn: () => unknown): string | undefined {
    try {
        fn();
    } catch (e) {
        if (e instanceof ModelValidationError) return e.field;
        throw e;
    }
    return undefined;
}

describe('LM-690: typed refusals, before the parent changes', () => {
    test.each([
        ['transaction_type', TransactionTypeProto.BUY, option(CALL, '265'), '1', 1],
        ['closing', TransactionTypeProto.OPTION_ASSIGNMENT, option(CALL, '265'), '2', 1],
        ['quantity', TransactionTypeProto.OPTION_ASSIGNMENT, option(CALL, '265'), '1.5', 3],
    ])('%s', (field, type, security, contracts, lot) => {
        const parent = event(type, security, contracts);
        expect(raisedField(() => buildExerciseChildren(parent, underlying(), new Decimal('142'), lot, 0, usd())))
            .toBe(field);
        expect(parent.getChildrenTransactions()).toHaveLength(0);
    });

    test('a parent that already has its legs', () => {
        const built = shortCall265Assigned();
        expect(raisedField(() => buildExerciseChildren(built, underlying(), new Decimal('142'), 1, 0, usd())))
            .toBe('child_transactions');
        expect(built.getChildrenTransactions()).toHaveLength(2);
    });
});

describe('LM-690 guardrail 3: the tag 33 rule in validate', () => {
    test('missing on the stock leg violates', () => {
        const proto = shortCall265Assigned().proto;
        proto.getChildtransactionsList()[0].clearPremiumBasisAdjustment();
        const out = validate(proto);
        expect(out).toHaveLength(1);
        expect(out[0].getField()).toBe('child_transactions[0].premium_basis_adjustment');
        expect(out[0].getMessage().startsWith(`${PREMIUM_ADJUSTMENT_MISSING}: `)).toBe(true);
    });

    test('on a plain BUY violates', () => {
        const buy = new TransactionProto().setUuid(UUID.random().toUUIDProto())
            .setSecurity(underlying().proto).setTransactionType(TransactionTypeProto.BUY)
            .setPremiumBasisAdjustment(decimal('0'));
        const out = validate(buy);
        expect(out).toHaveLength(1);
        expect(out[0].getField()).toBe('premium_basis_adjustment');
        expect(out[0].getMessage().startsWith(`${PREMIUM_ADJUSTMENT_NOT_ALLOWED}: `)).toBe(true);
    });

    test('zero on the stock leg is clean; on the cash leg it violates', () => {
        const proto = shortCall265Assigned().proto;
        proto.getChildtransactionsList()[0].setPremiumBasisAdjustment(decimal('0'));
        expect(validate(proto)).toEqual([]);
        proto.getChildtransactionsList()[1].setPremiumBasisAdjustment(decimal('0'));
        const out = validate(proto);
        expect(out).toHaveLength(1);
        expect(out[0].getField()).toBe('child_transactions[1].premium_basis_adjustment');
    });
});
