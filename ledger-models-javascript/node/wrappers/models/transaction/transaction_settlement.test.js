"use strict";
// LM-646: settlement status accessors and the LM-645 settlement rules. The
// same fixture (test-fixtures/transaction-settlement/cases.json) runs in Java,
// Python and Rust; Java's TransactionSettlementRulesTest checks it against the
// reference first.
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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const price_pb_1 = require("../../../fintekkers/models/price/price_pb");
const price_type_pb_1 = require("../../../fintekkers/models/price/price_type_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const settlement_status_pb_1 = require("../../../fintekkers/models/transaction/settlement_status_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const LinkCache = __importStar(require("../../util/link-cache"));
const errors_1 = require("../errors");
const datetime_1 = require("../utils/datetime");
const uuid_1 = require("../utils/uuid");
const transaction_1 = __importStar(require("./transaction"));
const transaction_rules_1 = require("./transaction_rules");
const transaction_type_1 = require("./transaction_type");
const ROOT = path.resolve(__dirname, '../../../../..');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-fixtures/transaction-settlement/cases.json'), 'utf-8'));
const VALIDATE = FIXTURE.validate;
const TRANSITIONS = FIXTURE.transitions;
// The same lists as Java TransactionSettlementRulesTest: a case deleted from the fixture fails here too.
const VALIDATE_CASES = [
    'pending_without_settlement_date', 'settled_without_settlement_date',
    'pending_with_settlement_date', 'settled_with_settlement_date',
    'unset_status_without_settlement_date', 'unspecified_without_settlement_date',
    'unrecognised_status_without_settlement_date', 'fee_on_non_cash', 'fee_on_cash', 'fee_on_link_security',
    'unknown_price_and_pending_without_settlement_date', 'fee_on_non_cash_settled_without_settlement_date',
    'pending_dividend_deposit_without_settlement_date', 'settled_dividend_deposit_without_settlement_date',
    'pending_deposit_without_dividend_id_without_settlement_date',
];
const TRANSITION_CASES = [
    'pending_date_change', 'pending_to_settled', 'settled_to_pending', 'cancelled_settled_to_pending',
    'cancelled_pending_uncancel', 'cancelled_pending_to_settled', 'cancelled_unspecified_uncancel',
    'cancelled_uncancel_and_status_change', 'pending_to_unspecified', 'settled_to_unspecified',
    'pending_to_unrecognised', 'unrecognised_to_settled', 'unspecified_to_pending', 'unspecified_to_settled',
    'settled_to_cancelled', 'next_without_uuid_uses_prior_uuid', 'no_uuid_settled_to_pending',
];
/** A name goes through the generated enum; one it does not have throws, never reads as UNSPECIFIED. */
function status(value) {
    if (typeof value === 'number')
        return value;
    if (!Object.prototype.hasOwnProperty.call(settlement_status_pb_1.SettlementStatusProto, value)) {
        throw new Error(`unknown SettlementStatusProto name: ${value}`);
    }
    return settlement_status_pb_1.SettlementStatusProto[value];
}
function enumValue(e, name) {
    if (!Object.prototype.hasOwnProperty.call(e, name))
        throw new Error(`unknown enum name: ${name}`);
    return e[name];
}
const uuidProto = (s) => new uuid_1.UUID(uuid_1.UUID.fromString(s)).toUUIDProto();
function localDate(text) {
    const [y, m, d] = text.split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(y).setMonth(m).setDay(d);
}
function common(p, t) {
    if (t.uuid !== undefined)
        p.setUuid(uuidProto(t.uuid));
    if (t.settlement_status !== undefined)
        p.setSettlementStatus(status(t.settlement_status));
    if (t.settlement_date !== undefined)
        p.setSettlementDate(localDate(t.settlement_date));
    return p;
}
function transaction(t) {
    var _a;
    const p = common(new transaction_pb_1.TransactionProto(), t);
    if (t.transaction_type !== undefined)
        p.setTransactionType(enumValue(transaction_type_pb_1.TransactionTypeProto, t.transaction_type));
    if (t.security) {
        const s = new security_pb_1.SecurityProto().setUuid(uuidProto(t.security.uuid)).setIsLink((_a = t.security.link) !== null && _a !== void 0 ? _a : false);
        if (t.security.product_type !== undefined)
            s.setProductType(enumValue(product_type_pb_1.ProductTypeProto, t.security.product_type));
        p.setSecurity(s);
    }
    if (t.price) {
        p.setPrice(new price_pb_1.PriceProto().setUuid(uuidProto(t.price.uuid))
            .setPriceType(enumValue(price_type_pb_1.PriceTypeProto, t.price.price_type)));
    }
    if (t.dividend_id !== undefined)
        p.setDividendId(uuidProto(t.dividend_id));
    return p;
}
function state(t) {
    var _a;
    return common(new transaction_pb_1.TransactionProto().setTransactionType(transaction_type_pb_1.TransactionTypeProto.BUY), t)
        .setIsCancelled((_a = t.is_cancelled) !== null && _a !== void 0 ? _a : false);
}
function expectViolations(name, want, actual) {
    expect([name, actual.map(v => v.getField())]).toEqual([name, want.map(v => v.field)]);
    want.forEach((w, i) => {
        expect(actual[i].getMessage()).toBe(w.message);
        if (w.object_id === null) {
            expect(actual[i].hasObjectId()).toBe(false);
        }
        else {
            expect(uuid_1.UUID.fromU8Array(actual[i].getObjectId().getRawUuid_asU8()).toString()).toBe(w.object_id);
        }
    });
}
describe('settlement fixture (LM-646)', () => {
    test('fixture has every case', () => {
        expect(VALIDATE.map(c => c.name).sort()).toEqual([...VALIDATE_CASES].sort());
        expect(TRANSITIONS.map(c => c.name).sort()).toEqual([...TRANSITION_CASES].sort());
    });
    test('an unknown status name fails loudly', () => {
        expect(status('SETTLED')).toBe(settlement_status_pb_1.SettlementStatusProto.SETTLED);
        expect(() => status('SETLED')).toThrow('unknown SettlementStatusProto name');
        expect(() => status('toString')).toThrow();
    });
    test.each(VALIDATE_CASES)('validate matches Java: %s', name => {
        const c = VALIDATE.find(x => x.name === name);
        expectViolations(name, c.violations, (0, transaction_rules_1.validate)(transaction(c.transaction)));
    });
    test.each(TRANSITION_CASES)('validateTransition matches Java: %s', name => {
        const c = TRANSITIONS.find(x => x.name === name);
        expectViolations(name, c.violations, (0, transaction_rules_1.validateTransition)(state(c.prior), state(c.next)));
    });
    test('requireValidTransition throws ModelValidationError on a refused move only', () => {
        const refused = TRANSITIONS.find(x => x.name === 'settled_to_pending');
        let caught;
        try {
            (0, transaction_rules_1.requireValidTransition)(state(refused.prior), state(refused.next));
        }
        catch (e) {
            caught = e;
        }
        expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
        expect(caught.field).toBe(transaction_rules_1.SETTLEMENT_STATUS);
        expect(caught.violations[0].getMessage()).toBe(transaction_rules_1.SETTLED_TO_PENDING);
        const allowed = TRANSITIONS.find(x => x.name === 'pending_to_settled');
        expect(() => (0, transaction_rules_1.requireValidTransition)(state(allowed.prior), state(allowed.next))).not.toThrow();
    });
});
function asOf() {
    const proto = new local_timestamp_pb_1.LocalTimestampProto();
    proto.setTimestamp(new timestamp_pb_1.Timestamp().setSeconds(1700000000));
    proto.setTimeZone('UTC');
    return new datetime_1.ZonedDateTime(proto);
}
function newTransaction() {
    return new transaction_1.default(new transaction_pb_1.TransactionProto().setUuid(uuid_1.UUID.random().toUUIDProto())
        .setAsOf(asOf().toProto()).setTransactionType(transaction_type_pb_1.TransactionTypeProto.BUY));
}
describe('Transaction settlement status (LM-646)', () => {
    afterEach(() => LinkCache.TRANSACTION.clear());
    test('a new transaction reads UNSPECIFIED, then each value set', () => {
        const t = newTransaction();
        expect(t.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.UNSPECIFIED);
        t.setSettlementStatus(settlement_status_pb_1.SettlementStatusProto.PENDING);
        expect(t.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.PENDING);
        t.setSettlementStatus(settlement_status_pb_1.SettlementStatusProto.SETTLED);
        expect(t.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.SETTLED);
    });
    test('the setter refuses a link, hydrated or not, and other wrappers keep their status', () => {
        const id = uuid_1.UUID.random();
        const full = new transaction_pb_1.TransactionProto().setUuid(id.toUUIDProto()).setAsOf(asOf().toProto())
            .setSettlementStatus(settlement_status_pb_1.SettlementStatusProto.PENDING);
        LinkCache.TRANSACTION.put(id.toString(), full, asOf());
        const stub = () => new transaction_1.default(new transaction_pb_1.TransactionProto().setUuid(id.toUUIDProto())
            .setAsOf(asOf().toProto()).setIsLink(true));
        const first = stub();
        const second = stub();
        expect(first.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.PENDING); // hydrated from the shared copy
        for (const wrapper of [first, stub()]) {
            let caught;
            try {
                wrapper.setSettlementStatus(settlement_status_pb_1.SettlementStatusProto.SETTLED);
            }
            catch (e) {
                caught = e;
            }
            expect(caught).toBeInstanceOf(errors_1.ModelValidationError);
            expect(caught.field).toBe(transaction_rules_1.SETTLEMENT_STATUS);
            expect(caught.objectId).toBe(id.toString());
            expect(caught.violations[0].getMessage()).toBe(transaction_1.SETTLEMENT_STATUS_ON_LINK);
        }
        expect(second.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.PENDING);
        expect(full.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.PENDING);
    });
    test('FEE direction is -1 and UNKNOWN throws (Python raises, Rust gives None)', () => {
        expect(new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.FEE).getDirectionMultiplier()).toBe(-1);
        expect(() => new transaction_type_1.TransactionType(transaction_type_pb_1.TransactionTypeProto.UNKNOWN).getDirectionMultiplier()).toThrow();
    });
    test('pre-LM-644 bytes read as UNSPECIFIED and write back unchanged', () => {
        const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, 'test-fixtures/transaction-children/valid_buy.bin')));
        const t = new transaction_1.default(transaction_pb_1.TransactionProto.deserializeBinary(raw));
        expect(t.getSettlementStatus()).toBe(settlement_status_pb_1.SettlementStatusProto.UNSPECIFIED);
        expect(t.getSettlementDate()).toBeNull();
        expect(Buffer.from(t.proto.serializeBinary()).equals(Buffer.from(raw))).toBe(true);
    });
});
//# sourceMappingURL=transaction_settlement.test.js.map