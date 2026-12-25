"use strict";
// LM-688: the option event child shapes and the position_effect rule in
// validate, the same cases as Java OptionEventRulesTest, Python
// test_option_event_rules.py and Rust tests/option_event_rules_test.rs. Also
// the option cash of a write and a buy-back (LM-686's contractMultiplier).
// See docs/adr/option_events_and_position_effect.md.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const decimal_js_1 = require("decimal.js");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const position_effect_pb_1 = require("../../../fintekkers/models/transaction/position_effect_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const errors_1 = require("../errors");
const portfolio_test_1 = require("../portfolio/portfolio.test");
const security_1 = __importDefault(require("../security/security"));
const decimal_1 = require("../utils/decimal");
const datetime_1 = require("../utils/datetime");
const uuid_1 = require("../utils/uuid");
const transaction_1 = __importDefault(require("./transaction"));
const transaction_rules_1 = require("./transaction_rules");
const transaction_type_1 = require("./transaction_type");
const EVENT_ID = '68800000-0000-4000-8000-000000000001';
const STOCK_ID = '68800000-0000-4000-8000-000000000002';
const CASH_ID = '68800000-0000-4000-8000-000000000003';
const EXTRA_ID = '68800000-0000-4000-8000-000000000004';
const EVENT_TYPES = [
    ['OPTION_EXERCISE', transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE],
    ['OPTION_ASSIGNMENT', transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT],
];
function uuid(id) {
    return new uuid_1.UUID(uuid_1.UUID.fromString(id)).toUUIDProto();
}
function equity() {
    return new security_pb_1.SecurityProto().setUuid(uuid('68800000-0000-4000-8000-0000000000e1'))
        .setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK);
}
function usd() {
    return new security_pb_1.SecurityProto().setUuid(uuid('68800000-0000-4000-8000-0000000000c1'))
        .setProductType(product_type_pb_1.ProductTypeProto.CURRENCY);
}
/** The LM-686 Amazon 265 call expiring 2026-10-16, multiplier 100. */
function amazonCall() {
    const details = new security_pb_1.OptionDetailsProto()
        .setOptionType(security_pb_1.OptionDetailsProto.OptionType.CALL)
        .setStrike((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('265')))
        .setExpiryDate(new local_date_pb_1.LocalDateProto().setYear(2026).setMonth(10).setDay(16))
        .setExerciseStyle(security_pb_1.OptionDetailsProto.ExerciseStyle.AMERICAN)
        .setMultiplier((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('100')))
        .setSettlementType(security_pb_1.OptionDetailsProto.SettlementType.PHYSICAL)
        .setUnderlier(new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuid('68800000-0000-4000-8000-0000000000a1')))
        .setRootSymbol('AMZN')
        .setUnderlierProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK);
    return new security_pb_1.SecurityProto()
        .setUuid(uuid('68800000-0000-4000-8000-0000000000f1'))
        .setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA)
        .setIssuerName('AMZN 261016C00265000')
        .setOptionDetails(details);
}
function leg(id, security, type) {
    return new transaction_pb_1.TransactionProto().setUuid(uuid(id)).setSecurity(security).setTransactionType(type);
}
// An underlier leg carries premium_basis_adjustment (LM-690); zero is allowed.
const stockLeg = (id) => leg(id, equity(), transaction_type_pb_1.TransactionTypeProto.BUY)
    .setPremiumBasisAdjustment((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)('0')));
const cashLeg = (id) => leg(id, usd(), transaction_type_pb_1.TransactionTypeProto.WITHDRAWAL);
function event(type, ...children) {
    return leg(EVENT_ID, amazonCall(), type).setChildtransactionsList(children);
}
function expectViolation(v, field, prefix) {
    expect(v.getField()).toBe(field);
    expect(v.getMessage().startsWith(`${prefix}: `)).toBe(true);
    expect(uuid_1.UUID.fromUUIDProto(v.getObjectId()).toString()).toBe(EVENT_ID);
}
describe('LM-688 metric 1: exercise and assignment have one underlier leg and one cash leg', () => {
    test.each(EVENT_TYPES)('%s: stock and cash legs in either order pass', (_n, type) => {
        expect((0, transaction_rules_1.validate)(event(type, stockLeg(STOCK_ID), cashLeg(CASH_ID)))).toEqual([]);
        expect((0, transaction_rules_1.validate)(event(type, cashLeg(CASH_ID), stockLeg(STOCK_ID)))).toEqual([]);
    });
    test.each(EVENT_TYPES)('%s: no children violates both missing legs', (_n, type) => {
        const out = (0, transaction_rules_1.validate)(event(type));
        expect(out).toHaveLength(2);
        expectViolation(out[0], 'child_transactions', transaction_rules_1.OPTION_EVENT_LEG_MISSING);
        expect(out[0].getMessage().endsWith('no underlier leg')).toBe(true);
        expectViolation(out[1], 'child_transactions', transaction_rules_1.OPTION_EVENT_LEG_MISSING);
        expect(out[1].getMessage().endsWith('no cash leg')).toBe(true);
    });
    test.each(EVENT_TYPES)('%s: a lone cash leg violates the missing underlier', (_n, type) => {
        const out = (0, transaction_rules_1.validate)(event(type, cashLeg(CASH_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions', transaction_rules_1.OPTION_EVENT_LEG_MISSING);
        expect(out[0].getMessage().endsWith('no underlier leg')).toBe(true);
    });
    test.each(EVENT_TYPES)('%s: a lone stock leg violates the missing cash', (_n, type) => {
        const out = (0, transaction_rules_1.validate)(event(type, stockLeg(STOCK_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions', transaction_rules_1.OPTION_EVENT_LEG_MISSING);
        expect(out[0].getMessage().endsWith('no cash leg')).toBe(true);
    });
    test.each(EVENT_TYPES)('%s: two stock legs violate the second and the missing cash', (_n, type) => {
        const out = (0, transaction_rules_1.validate)(event(type, stockLeg(STOCK_ID), stockLeg(EXTRA_ID)));
        expect(out).toHaveLength(2);
        expectViolation(out[0], 'child_transactions[1]', transaction_rules_1.OPTION_EVENT_EXTRA_LEG);
        expectViolation(out[1], 'child_transactions', transaction_rules_1.OPTION_EVENT_LEG_MISSING);
    });
    test.each(EVENT_TYPES)('%s: a third child violates the third', (_n, type) => {
        const out = (0, transaction_rules_1.validate)(event(type, stockLeg(STOCK_ID), cashLeg(CASH_ID), stockLeg(EXTRA_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions[2]', transaction_rules_1.OPTION_EVENT_EXTRA_LEG);
    });
});
describe('LM-688 metric 2: an expiry has no children', () => {
    test('no children passes, any child violates', () => {
        expect((0, transaction_rules_1.validate)(event(transaction_type_pb_1.TransactionTypeProto.OPTION_EXPIRY))).toEqual([]);
        const out = (0, transaction_rules_1.validate)(event(transaction_type_pb_1.TransactionTypeProto.OPTION_EXPIRY, cashLeg(CASH_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions[0]', transaction_rules_1.OPTION_EXPIRY_HAS_CHILD);
    });
});
function trade(security, effect) {
    const t = leg(EVENT_ID, security, transaction_type_pb_1.TransactionTypeProto.SELL);
    if (effect !== undefined)
        t.setPositionEffect(effect);
    return t;
}
describe('LM-688 metric 3: position_effect OPEN only on an option', () => {
    test('OPEN on an equity violates position_effect', () => {
        const out = (0, transaction_rules_1.validate)(trade(equity(), position_effect_pb_1.PositionEffectProto.OPEN));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'position_effect', transaction_rules_1.POSITION_EFFECT_OPEN_NOT_OPTION);
    });
    test('OPEN on an option, CLOSE on an equity and unset pass', () => {
        expect((0, transaction_rules_1.validate)(trade(amazonCall(), position_effect_pb_1.PositionEffectProto.OPEN))).toEqual([]);
        expect((0, transaction_rules_1.validate)(trade(equity(), position_effect_pb_1.PositionEffectProto.CLOSE))).toEqual([]);
        expect((0, transaction_rules_1.validate)(trade(equity(), undefined))).toEqual([]);
    });
    test('owner ruling: OPEN on a child equity leg violates the child\'s position_effect', () => {
        const stock = stockLeg(STOCK_ID).setPositionEffect(position_effect_pb_1.PositionEffectProto.OPEN);
        const out = (0, transaction_rules_1.validate)(event(transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE, stock, cashLeg(CASH_ID)));
        expect(out).toHaveLength(1);
        expectViolation(out[0], 'child_transactions[0].position_effect', transaction_rules_1.POSITION_EFFECT_OPEN_NOT_OPTION);
    });
    test('guardrail 2: requireValid raises the typed input error', () => {
        let raised;
        try {
            (0, transaction_rules_1.requireValid)(trade(equity(), position_effect_pb_1.PositionEffectProto.OPEN));
        }
        catch (e) {
            raised = e;
        }
        expect(raised).toBeInstanceOf(errors_1.ModelValidationError);
        expect(raised.violations[0].getField()).toBe('position_effect');
    });
    test.each([
        ['unset', undefined],
        ['OPEN', position_effect_pb_1.PositionEffectProto.OPEN],
        ['CLOSE', position_effect_pb_1.PositionEffectProto.CLOSE],
    ])('%s round-trips through bytes', (_n, effect) => {
        const written = trade(amazonCall(), effect);
        const read = transaction_pb_1.TransactionProto.deserializeBinary(written.serializeBinary());
        expect(read.getPositionEffect()).toBe(effect !== null && effect !== void 0 ? effect : position_effect_pb_1.PositionEffectProto.POSITION_EFFECT_UNSPECIFIED);
    });
    test('unset writes no bytes for tag 32', () => {
        const unset = trade(equity(), undefined).serializeBinary().length;
        const close = trade(equity(), position_effect_pb_1.PositionEffectProto.CLOSE).serializeBinary().length;
        expect(close).toBe(unset + 3);
    });
});
/** One Amazon 265 call at 1.42, multiplier 100, with its USD cash child. */
function optionTrade(type, effect) {
    const txn = new transaction_1.default({
        tradeDate: new Date(2026, 11, 22), settlementDate: new Date(2026, 11, 23), asOfDate: new Date(2026, 11, 22, 10),
        price: new decimal_js_1.Decimal('1.42'), security: security_1.default.create(amazonCall().setAsOf(datetime_1.ZonedDateTime.now().toProto())),
        transactionType: new transaction_type_1.TransactionType(type), portfolio: (0, portfolio_test_1.dummyPortfolio)(), quantity: new decimal_js_1.Decimal('1'),
    });
    if (effect !== undefined)
        txn.proto.setPositionEffect(effect);
    transaction_1.default.addCashImpact(txn, security_1.default.create(usd().setCashDetails(new security_pb_1.CashDetailsProto().setCashId('USD'))
        .setAsOf(datetime_1.ZonedDateTime.now().toProto())));
    return txn;
}
describe('LM-688 metric 4: option cash uses LM-686\'s contractMultiplier', () => {
    test('SELL with OPEN builds +142, BUY with CLOSE builds -142', () => {
        expect(optionTrade(transaction_type_pb_1.TransactionTypeProto.SELL, position_effect_pb_1.PositionEffectProto.OPEN)
            .getCashTransaction().getDirectedQuantity().toString()).toBe('142');
        expect(optionTrade(transaction_type_pb_1.TransactionTypeProto.BUY, position_effect_pb_1.PositionEffectProto.CLOSE)
            .getCashTransaction().getDirectedQuantity().toString()).toBe('-142');
    });
    test('position_effect does not change cash', () => {
        expect(optionTrade(transaction_type_pb_1.TransactionTypeProto.SELL, undefined)
            .getCashTransaction().getDirectedQuantity().toString()).toBe('142');
        expect(optionTrade(transaction_type_pb_1.TransactionTypeProto.BUY, undefined)
            .getCashTransaction().getDirectedQuantity().toString()).toBe('-142');
    });
});
describe('LM-688: directions', () => {
    test('exercise -1, assignment +1, expiry -1 for a long lot', () => {
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.OPTION_EXERCISE).getDirectionMultiplier()).toBe(-1);
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.OPTION_ASSIGNMENT).getDirectionMultiplier()).toBe(1);
        // Pinned: -1 even for a short lot; the ledger takes the short side from the lots it closes (LS-331).
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.OPTION_EXPIRY).getDirectionMultiplier()).toBe(-1);
    });
});
//# sourceMappingURL=option_event_rules.test.js.map