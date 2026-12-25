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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * LM-634: product class by product type, from catalog/fields.json PRODUCT_CLASS
 * product_class_by_product_type. Parity with Java ProductClassTest, Python
 * test_product_class.py and Rust product_class_test.rs.
 *
 * The shared cases live in ledger-models-protos/fixtures/product_class_golden_cases.json;
 * expected values come from that file only, never from the map under test.
 */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const index_1 = require("../../../../index");
const security_1 = __importDefault(require("./security"));
const product_hierarchy_1 = require("./product_hierarchy");
const transaction_1 = __importDefault(require("../transaction/transaction"));
const datetime_1 = require("../utils/datetime");
const field_pb_1 = require("../../../fintekkers/models/position/field_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const security_pb_1 = require("../../../fintekkers/models/security/security_pb");
const transaction_pb_1 = require("../../../fintekkers/models/transaction/transaction_pb");
const local_date_pb_1 = require("../../../fintekkers/models/util/local_date_pb");
const local_timestamp_pb_1 = require("../../../fintekkers/models/util/local_timestamp_pb");
const timestamp_pb_1 = require("google-protobuf/google/protobuf/timestamp_pb");
const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');
const GOLDEN = JSON.parse(fs.readFileSync(path.join(PROTOS, 'fixtures/product_class_golden_cases.json'), 'utf-8')).cases;
const PRODUCT_TYPES = product_type_pb_1.ProductTypeProto;
const LEAVES = Object.keys(product_type_pb_1.ProductTypeProto).filter(k => k !== 'PRODUCT_TYPE_UNKNOWN');
function localDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new local_date_pb_1.LocalDateProto().setYear(y).setMonth(m).setDay(d);
}
/** A security of the leaf `name`; bonds get issue and maturity dates. */
function security(name) {
    const proto = new security_pb_1.SecurityProto().setProductType(PRODUCT_TYPES[name]);
    if ((0, product_hierarchy_1.isDescendantOf)(name, 'BOND')) {
        proto.setBondDetails(new security_pb_1.BondDetailsProto()
            .setIssueDate(localDate('2024-01-15')).setMaturityDate(localDate('2034-01-15')));
    }
    return new security_1.default(proto);
}
function plainSecurity(productType) {
    return new security_1.default(new security_pb_1.SecurityProto().setProductType(productType));
}
function transactionHolding(sec) {
    const ts = new timestamp_pb_1.Timestamp();
    ts.setSeconds(1700000000);
    const asOf = new local_timestamp_pb_1.LocalTimestampProto();
    asOf.setTimestamp(ts);
    asOf.setTimeZone('UTC');
    const p = new transaction_pb_1.TransactionProto();
    p.setAsOf(new datetime_1.ZonedDateTime(asOf).toProto());
    p.setIsLink(false);
    p.setSecurity(sec);
    return new transaction_1.default(p);
}
// ---------- metric 1: COMMON_STOCK and ETF are EquitySecurity ----------
test.each(['COMMON_STOCK', 'ETF'])('%s security is EquitySecurity through the public getters', pt => {
    const sec = plainSecurity(PRODUCT_TYPES[pt]);
    expect(sec.getProductClass()).toBe('EquitySecurity');
    expect(sec.getField(field_pb_1.FieldProto.PRODUCT_CLASS)).toBe('EquitySecurity');
    expect((0, index_1.productClassFor)(PRODUCT_TYPES[pt])).toBe('EquitySecurity');
});
test('a Transaction holding an equity reads PRODUCT_CLASS as EquitySecurity', () => {
    const txn = transactionHolding(new security_pb_1.SecurityProto().setProductType(product_type_pb_1.ProductTypeProto.COMMON_STOCK));
    expect(txn.getField(field_pb_1.FieldProto.PRODUCT_CLASS)).toBe('EquitySecurity');
});
test('the committed security.d.ts still declares getProductClass(): string', () => {
    const dts = fs.readFileSync(path.join(__dirname, 'security.d.ts'), 'utf-8');
    expect(dts).toContain('getProductClass(): string;');
});
// ---------- metric 2: shared golden cases ----------
test('the golden file has 8 cases covering every category', () => {
    expect(GOLDEN).toHaveLength(8);
    expect(GOLDEN.map(c => c.name)).toEqual(expect.arrayContaining(['bond', 'tips', 'frn', 'mbs', 'equity', 'cash', 'index']));
});
test.each(GOLDEN.map(c => [c.name, c]))('golden %s', (_name, c) => {
    const proto = new security_pb_1.SecurityProto().setProductType(PRODUCT_TYPES[c.product_type]);
    if (c.issue_date && c.maturity_date) {
        proto.setBondDetails(new security_pb_1.BondDetailsProto()
            .setIssueDate(localDate(c.issue_date)).setMaturityDate(localDate(c.maturity_date)));
    }
    expect(new security_1.default(proto).getProductClass()).toBe(c.expected_product_class);
});
// ---------- metric 4: every mapped type, no throw ----------
test('the map has a row for every ProductTypeProto leaf and nothing else', () => {
    expect((0, index_1.productClassMap)().size).toBe(31); // LM-685 adds EQUITY_VANILLA
    expect([...(0, index_1.productClassMap)().keys()].sort()).toEqual([...LEAVES].sort());
});
test.each(LEAVES)('%s: getProductClass() does not throw', pt => {
    const value = security(pt).getProductClass();
    expect(value).toBe((0, index_1.productClassMap)().get(pt));
});
// ---------- guardrail: unmapped types throw a typed error, never a default ----------
function expectUnmapped(fn, named) {
    let caught;
    try {
        const value = fn();
        expect(['Bond', 'BondSecurity', 'Security']).not.toContain(value);
    }
    catch (e) {
        caught = e;
    }
    expect(caught).toBeInstanceOf(index_1.UnmappedProductClassError);
    expect(caught.productType).toBe(named);
    expect(caught.message).toContain(named);
}
test('PRODUCT_TYPE_UNKNOWN throws UnmappedProductClassError naming the type', () => {
    expectUnmapped(() => plainSecurity(product_type_pb_1.ProductTypeProto.PRODUCT_TYPE_UNKNOWN).getProductClass(), 'PRODUCT_TYPE_UNKNOWN');
    expectUnmapped(() => plainSecurity(product_type_pb_1.ProductTypeProto.PRODUCT_TYPE_UNKNOWN).getField(field_pb_1.FieldProto.PRODUCT_CLASS), 'PRODUCT_TYPE_UNKNOWN');
});
test('an out-of-range product type throws naming the number', () => {
    expectUnmapped(() => plainSecurity(999).getProductClass(), '999');
    expectUnmapped(() => (0, index_1.productClassFor)(999), '999');
});
test.each(['__proto__', 'toString', 'constructor', 'hasOwnProperty'])('prototype key %s does not resolve', key => {
    expectUnmapped(() => (0, index_1.productClassFor)(key), key);
});
//# sourceMappingURL=product_class.test.js.map