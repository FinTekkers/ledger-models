/**
 * LM-634: product class by product type, from catalog/fields.json PRODUCT_CLASS
 * product_class_by_product_type. Parity with Java ProductClassTest, Python
 * test_product_class.py and Rust product_class_test.rs.
 *
 * The shared cases live in ledger-models-protos/fixtures/product_class_golden_cases.json;
 * expected values come from that file only, never from the map under test.
 */
import * as fs from 'fs';
import * as path from 'path';
import { productClassFor, productClassMap, UnmappedProductClassError } from '../../../../index';
import Security from './security';
import { isDescendantOf } from './product_hierarchy';
import Transaction from '../transaction/transaction';
import { ZonedDateTime } from '../utils/datetime';
import { FieldProto } from '../../../fintekkers/models/position/field_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { BondDetailsProto, SecurityProto } from '../../../fintekkers/models/security/security_pb';
import { TransactionProto } from '../../../fintekkers/models/transaction/transaction_pb';
import { LocalDateProto } from '../../../fintekkers/models/util/local_date_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { Timestamp } from 'google-protobuf/google/protobuf/timestamp_pb';

const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');

interface GoldenCase {
  name: string;
  product_type: string;
  issue_date?: string;
  maturity_date?: string;
  expected_product_class: string;
}

const GOLDEN: GoldenCase[] = JSON.parse(
  fs.readFileSync(path.join(PROTOS, 'fixtures/product_class_golden_cases.json'), 'utf-8'),
).cases;

const PRODUCT_TYPES = ProductTypeProto as unknown as Record<string, ProductTypeProto>;
const LEAVES = Object.keys(ProductTypeProto).filter(k => k !== 'PRODUCT_TYPE_UNKNOWN');

function localDate(iso: string): LocalDateProto {
  const [y, m, d] = iso.split('-').map(Number);
  return new LocalDateProto().setYear(y).setMonth(m).setDay(d);
}

/** A security of the leaf `name`; bonds get issue and maturity dates. */
function security(name: string): Security {
  const proto = new SecurityProto().setProductType(PRODUCT_TYPES[name]);
  if (isDescendantOf(name, 'BOND')) {
    proto.setBondDetails(new BondDetailsProto()
      .setIssueDate(localDate('2024-01-15')).setMaturityDate(localDate('2034-01-15')));
  }
  return new Security(proto);
}

function plainSecurity(productType: ProductTypeProto): Security {
  return new Security(new SecurityProto().setProductType(productType));
}

function transactionHolding(sec: SecurityProto): Transaction {
  const ts = new Timestamp();
  ts.setSeconds(1_700_000_000);
  const asOf = new LocalTimestampProto();
  asOf.setTimestamp(ts);
  asOf.setTimeZone('UTC');
  const p = new TransactionProto();
  p.setAsOf(new ZonedDateTime(asOf).toProto());
  p.setIsLink(false);
  p.setSecurity(sec);
  return new Transaction(p);
}

// ---------- metric 1: COMMON_STOCK and ETF are EquitySecurity ----------

test.each(['COMMON_STOCK', 'ETF'])('%s security is EquitySecurity through the public getters', pt => {
  const sec = plainSecurity(PRODUCT_TYPES[pt]);
  expect(sec.getProductClass()).toBe('EquitySecurity');
  expect(sec.getField(FieldProto.PRODUCT_CLASS)).toBe('EquitySecurity');
  expect(productClassFor(PRODUCT_TYPES[pt])).toBe('EquitySecurity');
});

test('a Transaction holding an equity reads PRODUCT_CLASS as EquitySecurity', () => {
  const txn = transactionHolding(new SecurityProto().setProductType(ProductTypeProto.COMMON_STOCK));
  expect(txn.getField(FieldProto.PRODUCT_CLASS)).toBe('EquitySecurity');
});

test('the committed security.d.ts still declares getProductClass(): string', () => {
  const dts = fs.readFileSync(path.join(__dirname, 'security.d.ts'), 'utf-8');
  expect(dts).toContain('getProductClass(): string;');
});

// ---------- metric 2: shared golden cases ----------

test('the golden file has 8 cases covering every category', () => {
  expect(GOLDEN).toHaveLength(8);
  expect(GOLDEN.map(c => c.name)).toEqual(
    expect.arrayContaining(['bond', 'tips', 'frn', 'mbs', 'equity', 'cash', 'index']));
});

test.each(GOLDEN.map(c => [c.name, c] as const))('golden %s', (_name, c) => {
  const proto = new SecurityProto().setProductType(PRODUCT_TYPES[c.product_type]);
  if (c.issue_date && c.maturity_date) {
    proto.setBondDetails(new BondDetailsProto()
      .setIssueDate(localDate(c.issue_date)).setMaturityDate(localDate(c.maturity_date)));
  }
  expect(new Security(proto).getProductClass()).toBe(c.expected_product_class);
});

// ---------- metric 4: every mapped type, no throw ----------

test('the map has a row for every ProductTypeProto leaf and nothing else', () => {
  expect(productClassMap().size).toBe(31); // LM-685 adds EQUITY_VANILLA
  expect([...productClassMap().keys()].sort()).toEqual([...LEAVES].sort());
});

test.each(LEAVES)('%s: getProductClass() does not throw', pt => {
  const value = security(pt).getProductClass();
  expect(value).toBe(productClassMap().get(pt));
});

// ---------- guardrail: unmapped types throw a typed error, never a default ----------

function expectUnmapped(fn: () => unknown, named: string): void {
  let caught: unknown;
  try {
    const value = fn();
    expect(['Bond', 'BondSecurity', 'Security']).not.toContain(value);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(UnmappedProductClassError);
  expect((caught as UnmappedProductClassError).productType).toBe(named);
  expect((caught as Error).message).toContain(named);
}

test('PRODUCT_TYPE_UNKNOWN throws UnmappedProductClassError naming the type', () => {
  expectUnmapped(() => plainSecurity(ProductTypeProto.PRODUCT_TYPE_UNKNOWN).getProductClass(), 'PRODUCT_TYPE_UNKNOWN');
  expectUnmapped(
    () => plainSecurity(ProductTypeProto.PRODUCT_TYPE_UNKNOWN).getField(FieldProto.PRODUCT_CLASS), 'PRODUCT_TYPE_UNKNOWN');
});

test('an out-of-range product type throws naming the number', () => {
  expectUnmapped(() => plainSecurity(999 as ProductTypeProto).getProductClass(), '999');
  expectUnmapped(() => productClassFor(999 as ProductTypeProto), '999');
});

test.each(['__proto__', 'toString', 'constructor', 'hasOwnProperty'])('prototype key %s does not resolve', key => {
  expectUnmapped(() => productClassFor(key), key);
});
