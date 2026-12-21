/**
 * Whether the catalog supports a measure for a leaf product type (LM-521).
 * Read from the bundled catalog/measures.json alone: each entry's applies_to,
 * implemented and not_implemented_for fields. There is no measure list in
 * code. Same rule in Java / Rust / Python / JS-TS. See
 * docs/adr/measure_support.md.
 *
 * - applies_to names neither the product type nor one of its ancestors in
 *   hierarchy.json: NOT_APPLICABLE, even when the entry is also implemented false.
 * - Otherwise implemented false: NOT_IMPLEMENTED.
 * - Otherwise not_implemented_for names the product type or one of its
 *   ancestors: NOT_IMPLEMENTED (LM-595). applies_to alone does not mean
 *   supported.
 * - Otherwise SUPPORTED.
 *
 * computed_by is ignored: an input measure such as DIRECTED_QUANTITY is
 * SUPPORTED. SUPPORTED means the catalog lists the measure as implemented for
 * the product type, not that valuation-service computes it.
 */
import { MeasureProto } from '../../../fintekkers/models/position/measure_pb';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { ModelValidationError, violation } from '../errors';
import { allProductTypes, descendantsOf } from './product_hierarchy';
import { appliesToAny, lineage, notImplementedForAny, shippedMeasures } from './product_inputs';

/** Reason text for MeasureSupport.NOT_IMPLEMENTED. Report it as-is. */
export const REASON_NOT_IMPLEMENTED = 'not implemented';
/** Reason text for MeasureSupport.NOT_APPLICABLE. Report it as-is. */
export const REASON_NOT_APPLICABLE = 'not applicable';

/** What the catalog says about a measure for a leaf product type. */
export enum MeasureSupport {
  SUPPORTED = 'SUPPORTED',
  NOT_IMPLEMENTED = 'NOT_IMPLEMENTED',
  NOT_APPLICABLE = 'NOT_APPLICABLE',
}

/** REASON_NOT_IMPLEMENTED or REASON_NOT_APPLICABLE; null for SUPPORTED. */
export function measureSupportReason(status: MeasureSupport): string | null {
  switch (status) {
    case MeasureSupport.NOT_IMPLEMENTED:
      return REASON_NOT_IMPLEMENTED;
    case MeasureSupport.NOT_APPLICABLE:
      return REASON_NOT_APPLICABLE;
    default:
      return null;
  }
}

/**
 * The catalog's status of `measure` for the leaf `productType`. Throws
 * ModelValidationError with one violation on `product_type` when it is not a
 * leaf of hierarchy.json, or on `measure` when it is not a MeasureProto value.
 * Throws Error when the measure has no catalog entry or the entry is malformed.
 */
export function measureSupport(measure: MeasureProto, productType: ProductTypeProto): MeasureSupport {
  return measureSupportIn(shippedMeasures(), measure, productType);
}

/**
 * measureSupport over a given `measures` list. Not exported from the package index.
 * @internal
 */
export function measureSupportIn(
  measures: ReadonlyArray<unknown>, measure: MeasureProto, productType: ProductTypeProto,
): MeasureSupport {
  const leaf = nameOf(ProductTypeProto, productType);
  if (leaf === undefined || !allProductTypes().includes(leaf) || descendantsOf(leaf).length > 0) {
    throw new ModelValidationError([violation(
      'product_type', undefined, `${leaf ?? String(productType)} is not a leaf product type in hierarchy.json`)]);
  }
  const name = nameOf(MeasureProto, measure);
  if (name === undefined) {
    throw new ModelValidationError([violation('measure', undefined, `${String(measure)} is not a MeasureProto value`)]);
  }
  const entry = measures.find(m => (m as Record<string, unknown>).name === name) as Record<string, unknown> | undefined;
  if (entry === undefined) throw new Error(`catalog/measures.json has no entry for ${name}`);
  const covering = lineage(leaf);
  // Checked before applies_to, so a malformed not_implemented_for always fails.
  const notImplemented = notImplementedForAny(entry, covering);
  if (!appliesToAny(entry, covering)) return MeasureSupport.NOT_APPLICABLE;
  if (entry.implemented === true) return notImplemented ? MeasureSupport.NOT_IMPLEMENTED : MeasureSupport.SUPPORTED;
  if (entry.implemented === false) return MeasureSupport.NOT_IMPLEMENTED;
  throw new Error(`catalog/measures.json: 'implemented' must be a boolean in ${name}`);
}

function nameOf(e: object, value: number): string | undefined {
  for (const [k, v] of Object.entries(e)) {
    if (v === value) return k;
  }
  return undefined;
}
