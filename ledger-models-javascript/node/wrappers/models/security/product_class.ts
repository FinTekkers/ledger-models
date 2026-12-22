/**
 * The product class of a security (LM-634): the Java model class name for its
 * product type, e.g. BondSecurity or EquitySecurity. Read from the bundled
 * catalog/fields.json PRODUCT_CLASS entry's product_class_by_product_type
 * alone; there is no mapping in code. Same map in Java / Rust / Python /
 * JS-TS. See docs/adr/product_class_mapping.md.
 *
 * A product type with no row (PRODUCT_TYPE_UNKNOWN, an out-of-range number,
 * any other name) throws UnmappedProductClassError. There is no default label.
 */
import fields from '../../../../catalog/fields.json';
import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
import { UnmappedProductClassError } from '../errors';

let shipped: ReadonlyMap<string, string> | undefined;

/** ProductTypeProto name to product class, from catalog/fields.json. */
export function productClassMap(): ReadonlyMap<string, string> {
  if (shipped === undefined) shipped = parseProductClassMap(fields);
  return shipped;
}

/**
 * The product class for `productType`, given as a ProductTypeProto value or
 * name. Throws UnmappedProductClassError naming the type when it has no row.
 */
export function productClassFor(productType: ProductTypeProto | string): string {
  const name = typeof productType === 'string' ? productType : nameOf(productType);
  // A Map, never a plain object: '__proto__' or 'toString' must not resolve.
  const productClass = productClassMap().get(name);
  if (productClass === undefined) throw new UnmappedProductClassError(name);
  return productClass;
}

/**
 * Builds the map from a parsed fields.json. Not exported from the package index.
 * @internal
 */
export function parseProductClassMap(catalog: unknown): ReadonlyMap<string, string> {
  const list = (catalog as Record<string, unknown> | null)?.fields;
  const entries = Array.isArray(list) ? list : [];
  const entry = entries.find(f => (f as Record<string, unknown>)?.name === 'PRODUCT_CLASS') as
    Record<string, unknown> | undefined;
  if (entry === undefined) throw new Error('catalog/fields.json has no PRODUCT_CLASS entry');
  const rows = entry.product_class_by_product_type;
  if (rows === null || typeof rows !== 'object' || Array.isArray(rows)) {
    throw new Error('catalog/fields.json: PRODUCT_CLASS product_class_by_product_type must be an object');
  }
  const map = new Map<string, string>();
  for (const [productType, productClass] of Object.entries(rows)) {
    if (typeof productClass !== 'string' || productClass === '') {
      throw new Error(`catalog/fields.json: product class for ${productType} must be a non-empty string`);
    }
    map.set(productType, productClass);
  }
  return map;
}

function nameOf(value: number): string {
  for (const [k, v] of Object.entries(ProductTypeProto)) {
    if (v === value) return k;
  }
  return String(value);
}
