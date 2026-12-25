"use strict";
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
/**
 * LM-687: the option expiry rule and the trade-after-expiry transaction rule,
 * driven by the shared cases in test-fixtures/golden/lm-687.json (also read by
 * Java OptionExpiryTest, Python test_option_expiry.py and Rust
 * tests/option_expiry_test.rs, so every language returns the same states).
 * A missing fixture fails at load; it is never skipped. No store or client is
 * built: the rule is pure.
 */
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const decimal_js_1 = require("decimal.js");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const transaction_type_pb_1 = require("../../../fintekkers/models/transaction/transaction_type_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const errors_1 = require("../errors");
const transaction_rules_1 = require("../transaction/transaction_rules");
const decimal_1 = require("../utils/decimal");
const uuid_1 = require("../utils/uuid");
const option_expiry_1 = require("./option_expiry");
const FIXTURE_PATH = path.resolve(__dirname, '../../../../../test-fixtures/golden/lm-687.json');
const FIXTURE = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
function enumValue(e, name) {
    if (!Object.prototype.hasOwnProperty.call(e, name))
        throw new Error(`no enum value ${name}`);
    return e[name];
}
function uuidProto(text) {
    return new uuid_1.UUID(uuid_1.UUID.fromString(text)).toUUIDProto();
}
function date(text) {
    const [year, month, day] = text.split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(year).setMonth(month).setDay(day);
}
/** A fixture decimal: a JSON string, never a JSON number (JSON.parse makes a float of it). */
function decimalText(id, value) {
    if (typeof value !== 'string')
        throw new Error(`${id}: decimal must be a JSON string, got ${JSON.stringify(value)}`);
    return value;
}
function option(id, overrides) {
    const spec = Object.assign(Object.assign({}, FIXTURE.base_option), (overrides !== null && overrides !== void 0 ? overrides : {}));
    const s = (key) => spec[key];
    const option = new security_pb_1.OptionDetailsProto()
        .setOptionType(enumValue(security_pb_1.OptionDetailsProto.OptionType, s('option_type')))
        .setExerciseStyle(enumValue(security_pb_1.OptionDetailsProto.ExerciseStyle, s('exercise_style')))
        .setSettlementType(enumValue(security_pb_1.OptionDetailsProto.SettlementType, s('settlement_type')))
        .setUnderlierProductType(enumValue(product_type_pb_1.ProductTypeProto, s('underlier_product_type')))
        .setRootSymbol(s('root_symbol'))
        .setUnderlier(new security_pb_1.SecurityProto().setIsLink(true).setUuid(uuidProto(s('underlier'))));
    if (spec.strike !== null)
        option.setStrike((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(decimalText(id, spec.strike))));
    if (spec.multiplier !== null) {
        option.setMultiplier((0, decimal_1.encodeDecimal)((0, decimal_1.parseDecimalString)(decimalText(id, spec.multiplier))));
    }
    if (spec.expiry_date !== null)
        option.setExpiryDate(date(s('expiry_date')));
    return option;
}
function runClassify(c) {
    const close = c.close === null ? null : new decimal_js_1.Decimal(decimalText(c.id, c.close));
    return (0, option_expiry_1.classify)(option(c.id, c.option), enumValue(option_expiry_1.LotDirection, c.direction), close, c.event_recorded);
}
describe('OptionExpiry.classify (LM-687)', () => {
    it('runs every shared case', () => {
        expect(FIXTURE.classify.length).toBeGreaterThan(0);
        expect(FIXTURE.classify.length).toBe(FIXTURE.classify_case_count);
        expect(FIXTURE.classify_errors.length).toBeGreaterThan(0);
        expect(FIXTURE.classify_errors.length).toBe(FIXTURE.classify_error_case_count);
    });
    it.each(FIXTURE.classify.map(c => [c.id, c]))('%s', (_id, c) => {
        // enumValue throws on a state name this language does not define.
        const state = enumValue(option_expiry_1.OptionExpiryState, c.expected.state);
        const expiry = date(c.expected.expiry_date);
        const result = runClassify(c);
        expect(result.state).toBe(state);
        const actual = result.expiryDate.toProto();
        expect([actual.getYear(), actual.getMonth(), actual.getDay()])
            .toEqual([expiry.getYear(), expiry.getMonth(), expiry.getDay()]);
    });
    it.each(FIXTURE.classify_errors.map(c => [c.id, c]))('error %s is typed and names the field', (_id, c) => {
        let error;
        try {
            runClassify(c);
        }
        catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(errors_1.ModelValidationError);
        expect(error.field).toBe(c.field);
    });
    it('has a shared case for every state', () => {
        expect(new Set(FIXTURE.classify.map(c => c.expected.state))).toEqual(new Set(Object.values(option_expiry_1.OptionExpiryState)));
    });
    it('treats an undefined close as missing', () => {
        const c = FIXTURE.classify[0];
        expect((0, option_expiry_1.classify)(option(c.id, c.option), option_expiry_1.LotDirection.LONG, undefined, false).state)
            .toBe(option_expiry_1.OptionExpiryState.CLOSE_MISSING);
    });
    it('refuses a JS number close', () => {
        const c = FIXTURE.classify[0];
        // @ts-expect-error a number is never a valid close: compare exact decimals only.
        expect(() => (0, option_expiry_1.classify)(option(c.id, c.option), option_expiry_1.LotDirection.LONG, 265.01, false)).toThrow(errors_1.ModelValidationError);
    });
});
function security(c) {
    const proto = new security_pb_1.SecurityProto().setUuid(uuidProto(FIXTURE.security_uuid));
    switch (c.security) {
        case 'option':
            return proto.setProductType(product_type_pb_1.ProductTypeProto.EQUITY_VANILLA).setOptionDetails(option(c.id, c.option));
        case 'link':
            return proto.setIsLink(true);
        case 'equity':
            return proto.setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK).setEquityDetails(new security_pb_1.EquityDetailsProto());
        default:
            throw new Error(`unknown security kind ${c.security}`);
    }
}
function transaction(c) {
    const proto = new transaction_pb_1.TransactionProto()
        .setUuid(uuidProto(FIXTURE.transaction_uuid))
        .setTransactionType(transaction_type_pb_1.TransactionTypeProto.BUY)
        .setSecurity(security(c));
    if (c.trade_date !== null)
        proto.setTradeDate(date(c.trade_date));
    return transaction_pb_1.TransactionProto.deserializeBinary(proto.serializeBinary());
}
function actualViolations(c) {
    return (0, transaction_rules_1.validate)(transaction(c)).map(v => {
        var _a;
        const raw = (_a = v.getObjectId()) === null || _a === void 0 ? void 0 : _a.getRawUuid_asU8();
        return {
            field: v.getField(),
            object_id: raw && raw.length === 16 ? uuid_1.UUID.fromU8Array(raw).toString() : null,
            message: v.getMessage(),
            code: v.getCode(),
        };
    });
}
/**
 * Runs the transaction validator in a child Node process started with `TZ`
 * (jest sandboxes process.env, so TZ cannot be changed in-process). The child
 * loads the committed JS build, which tsc keeps equal to the .ts.
 */
function violationsUnderTz(tz, cases) {
    const models = path.resolve(__dirname, '../..');
    const fintekkers = path.resolve(__dirname, '../../../fintekkers');
    const script = `
        const { TransactionProto } = require(${JSON.stringify(path.join(fintekkers, 'models/transaction/transaction_pb.js'))});
        const { validate } = require(${JSON.stringify(path.join(models, 'models/transaction/transaction_rules.js'))});
        const { UUID } = require(${JSON.stringify(path.join(models, 'models/utils/uuid.js'))});
        const input = JSON.parse(require('fs').readFileSync(0, 'utf-8'));
        const out = input.map(b64 => validate(TransactionProto.deserializeBinary(Buffer.from(b64, 'base64'))).map(v => {
            const raw = v.getObjectId() ? v.getObjectId().getRawUuid_asU8() : undefined;
            return { field: v.getField(), object_id: raw && raw.length === 16 ? UUID.fromU8Array(raw).toString() : null,
                     message: v.getMessage(), code: v.getCode() };
        }));
        process.stdout.write(JSON.stringify({ offset: new Date(Date.UTC(2026, 9, 16)).getTimezoneOffset(), out }));`;
    const input = JSON.stringify(cases.map(c => Buffer.from(transaction(c).serializeBinary()).toString('base64')));
    const child = (0, child_process_1.spawnSync)(process.execPath, ['-e', script], { input, env: Object.assign(Object.assign({}, process.env), { TZ: tz }), encoding: 'utf-8' });
    if (child.status !== 0)
        throw new Error(`child under TZ=${tz} failed: ${child.stderr}`);
    return JSON.parse(child.stdout);
}
describe('trade after expiry (LM-687)', () => {
    it('runs every shared case', () => {
        expect(FIXTURE.trade_after_expiry.length).toBeGreaterThan(0);
        expect(FIXTURE.trade_after_expiry.length).toBe(FIXTURE.trade_after_expiry_case_count);
    });
    it.each(FIXTURE.trade_after_expiry.map(c => [c.id, c]))('%s', (_id, c) => {
        expect(actualViolations(c)).toEqual(c.violations);
    });
    // A JS Date could shift a day across zones; the rule compares calendar dates, so every zone agrees.
    it.each([['America/New_York', 240], ['Asia/Tokyo', -540]])('gives the shared violations under TZ=%s', (tz, offset) => {
        const result = violationsUnderTz(tz, FIXTURE.trade_after_expiry);
        expect(result.offset).toBe(offset);
        expect(result.out).toEqual(FIXTURE.trade_after_expiry.map(c => c.violations));
    });
    it('names the shared constants', () => {
        expect(transaction_rules_1.TRADE_DATE).toBe('trade_date');
        expect(transaction_rules_1.TRADE_AFTER_EXPIRY).toBe("trade_date is after the option's expiry_date");
        expect(transaction_rules_1.OPTION_TRADE_AFTER_EXPIRY).toBe('OPTION_TRADE_AFTER_EXPIRY');
    });
});
//# sourceMappingURL=option_expiry.test.js.map