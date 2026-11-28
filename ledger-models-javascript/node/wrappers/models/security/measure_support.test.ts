/**
 * LM-521: measureSupport follows catalog/measures.json applies_to and
 * implemented for every measure, the same rule as Rust, through the package
 * entry (index). The expected status is derived here from ledger-models-protos'
 * catalog and hierarchy.json, never from a list in code.
 */
import * as fs from 'fs';
import * as path from 'path';

import type * as Api from './measure_support';
import { ModelValidationError } from '../errors';
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';

// The package entry (index), required at run time so index.ts stays out of
// this tsc program and emits no index.d.ts.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pkg: typeof Api = require(path.resolve(__dirname, '../../../../index'));
const { MeasureSupport, REASON_NOT_APPLICABLE, REASON_NOT_IMPLEMENTED, measureSupport, measureSupportReason } = pkg;
type MeasureSupport = Api.MeasureSupport;

const PROTOS = path.resolve(__dirname, '../../../../../ledger-models-protos');

function readJson(relative: string): any {
  return JSON.parse(fs.readFileSync(path.join(PROTOS, relative), 'utf-8'));
}

/** `leaf` and its ancestors, walked from hierarchy.json parent links. */
function lineage(leaf: string): Set<string> {
  const types = readJson('hierarchy.json').product_types;
  const out = new Set<string>();
  for (let node: string | undefined = leaf; node !== undefined; node = types[node].parent ?? undefined) out.add(node);
  return out;
}

test('CORP_BOND status follows the catalog for every measure', () => {
  const covering = lineage('CORP_BOND');
  const seen = new Set<MeasureSupport>();
  let precedence = false;
  for (const m of readJson('catalog/measures.json').measures) {
    const name: string = m.name;
    expect(Object.prototype.hasOwnProperty.call(MeasureProto, name)).toBe(true);
    const covered = (m.applies_to as string[]).some(n => covering.has(n));
    const implemented: boolean = m.implemented;
    const expected = !covered ? MeasureSupport.NOT_APPLICABLE
      : !implemented ? MeasureSupport.NOT_IMPLEMENTED
        : MeasureSupport.SUPPORTED;
    const measure = (MeasureProto as unknown as Record<string, MeasureProto>)[name];
    expect([name, measureSupport(measure, ProductTypeProto.CORP_BOND)]).toEqual([name, expected]);
    precedence ||= !covered && !implemented;
    seen.add(expected);
  }
  expect(precedence).toBe(true);
  expect([...seen].sort()).toEqual(Object.values(MeasureSupport).sort());
});

test('reason constants and measureSupportReason', () => {
  expect(REASON_NOT_IMPLEMENTED).toBe('not implemented');
  expect(REASON_NOT_APPLICABLE).toBe('not applicable');
  expect(measureSupportReason(MeasureSupport.NOT_IMPLEMENTED)).toBe(REASON_NOT_IMPLEMENTED);
  expect(measureSupportReason(MeasureSupport.NOT_APPLICABLE)).toBe(REASON_NOT_APPLICABLE);
  expect(measureSupportReason(MeasureSupport.SUPPORTED)).toBeNull();
});

test('a product type outside the hierarchy is an error', () => {
  let error: unknown;
  try {
    measureSupport(MeasureProto.DV01, ProductTypeProto.PRODUCT_TYPE_UNKNOWN);
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(ModelValidationError);
  expect((error as ModelValidationError).violations.map(v => v.getField())).toEqual(['product_type']);
});
