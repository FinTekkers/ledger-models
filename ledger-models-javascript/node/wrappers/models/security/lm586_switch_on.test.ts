/**
 * LM-586: Z_SPREAD, G_SPREAD and CS01 are SUPPORTED on CORP_BOND, MUNI_BOND
 * and AGENCY and NOT_APPLICABLE on TREASURY_FRN. Owner ruling (21 Dec):
 * CONVEXITY, MODIFIED_DURATION, DV01 and WEIGHTED_AVERAGE_LIFE are SUPPORTED
 * on MORTGAGE_BACKED, and an MbsInput whose request asks only for
 * WEIGHTED_AVERAGE_LIFE passes validation without a price. Names are written
 * out, never read from the catalog. The planned CONVERTIBLE_BOND and COCO have
 * no ProductTypeProto value; measure_support.test.ts checks no entry covers
 * them.
 */
import * as fs from 'fs';
import * as path from 'path';

import { MeasureSupport, measureSupport } from './measure_support';
import { checkProductInput } from './product_inputs';
import { ValuationRequests } from '../../requests/valuation/ValuationRequests';
import { ModelValidationError } from '../errors';
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { PositionProto } from '../../../fintekkers/models/position/position_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { LocalTimestampProto } from '../../../fintekkers/models/util/local_timestamp_pb';
import { ProductInput } from '../../../fintekkers/requests/valuation/product_inputs_pb';

const ROOT = path.resolve(__dirname, '../../../../..');
const CREDIT_SPREADS = [MeasureProto.Z_SPREAD, MeasureProto.G_SPREAD, MeasureProto.CS01];
const MBS_SWITCHED_ON = [
  MeasureProto.CONVEXITY, MeasureProto.MODIFIED_DURATION, MeasureProto.DV01, MeasureProto.WEIGHTED_AVERAGE_LIFE,
];

test.each([
  ['CORP_BOND', ProductTypeProto.CORP_BOND],
  ['MUNI_BOND', ProductTypeProto.MUNI_BOND],
  ['AGENCY', ProductTypeProto.AGENCY],
])('Z_SPREAD, G_SPREAD and CS01 are SUPPORTED on %s', (_name, leaf) => {
  for (const measure of CREDIT_SPREADS) {
    expect([measure, measureSupport(measure, leaf)]).toEqual([measure, MeasureSupport.SUPPORTED]);
  }
});

test('Z_SPREAD, G_SPREAD and CS01 are NOT_APPLICABLE on TREASURY_FRN', () => {
  for (const measure of CREDIT_SPREADS) {
    expect([measure, measureSupport(measure, ProductTypeProto.TREASURY_FRN)])
      .toEqual([measure, MeasureSupport.NOT_APPLICABLE]);
  }
});

test('the planned CONVERTIBLE_BOND and COCO have no ProductTypeProto value', () => {
  expect(Object.prototype.hasOwnProperty.call(ProductTypeProto, 'CONVERTIBLE_BOND')).toBe(false);
  expect(Object.prototype.hasOwnProperty.call(ProductTypeProto, 'COCO')).toBe(false);
});

test('CONVEXITY, MODIFIED_DURATION, DV01 and WEIGHTED_AVERAGE_LIFE are SUPPORTED on MORTGAGE_BACKED', () => {
  for (const measure of MBS_SWITCHED_ON) {
    expect([measure, measureSupport(measure, ProductTypeProto.MORTGAGE_BACKED)])
      .toEqual([measure, MeasureSupport.SUPPORTED]);
  }
});

test('the bundled catalog is byte-identical to the source', () => {
  expect(fs.readFileSync(path.join(ROOT, 'ledger-models-javascript', 'catalog', 'measures.json')))
    .toEqual(fs.readFileSync(path.join(ROOT, 'ledger-models-protos', 'catalog', 'measures.json')));
});

// ---------- a WAL-only MbsInput needs no price ----------

/** A WAL request's MbsInput with no clean_price and no model_yield, shared with Java, Python and Rust. */
function mbsWithoutPrice(): ProductInput {
  const file = path.join(ROOT, 'test-fixtures', 'product-inputs', 'mbs-missing-price.json');
  const hex: string = JSON.parse(fs.readFileSync(file, 'utf-8')).typed.product_input_hex;
  const input = ProductInput.deserializeBinary(Uint8Array.from(Buffer.from(hex, 'hex')));
  expect(input.getMbs()!.hasCleanPrice() || input.getMbs()!.hasModelYield()).toBe(false);
  return input;
}

function fieldsOf(run: () => void): string[] {
  try {
    run();
  } catch (e) {
    if (e instanceof ModelValidationError) return e.violations.map(v => v.getField());
    throw e;
  }
  throw new Error('expected a ModelValidationError');
}

test('a WEIGHTED_AVERAGE_LIFE-only check passes without a price', () => {
  expect(() => checkProductInput(mbsWithoutPrice(), [MeasureProto.WEIGHTED_AVERAGE_LIFE])).not.toThrow();
});

test('no measures still needs a price', () => {
  expect(fieldsOf(() => checkProductInput(mbsWithoutPrice()))).toEqual(['mbs.model_yield']);
});

test.each([
  [[MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.MARKET_VALUE]],
  [[MeasureProto.DV01]],
  [[]],
])('measures %j still need a price', (measures: MeasureProto[]) => {
  expect(fieldsOf(() => checkProductInput(mbsWithoutPrice(), measures))).toEqual(['mbs.model_yield']);
});

test('a typed request for WEIGHTED_AVERAGE_LIFE only needs no price', () => {
  const request = ValuationRequests.typed(new LocalTimestampProto(), mbsWithoutPrice(), new PositionProto(),
    [MeasureProto.WEIGHTED_AVERAGE_LIFE]);
  expect(request.getMeasuresList()).toEqual([MeasureProto.WEIGHTED_AVERAGE_LIFE]);
});

test('a typed request for a price measure still needs a price', () => {
  expect(fieldsOf(() => ValuationRequests.typed(new LocalTimestampProto(), mbsWithoutPrice(), new PositionProto(),
    [MeasureProto.WEIGHTED_AVERAGE_LIFE, MeasureProto.MARKET_VALUE]))).toEqual(['mbs.model_yield']);
});
