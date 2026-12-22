import { ProductTypeProto } from '../../../fintekkers/models/security/product_type_pb';
/** ProductTypeProto name to product class, from catalog/fields.json. */
export declare function productClassMap(): ReadonlyMap<string, string>;
/**
 * The product class for `productType`, given as a ProductTypeProto value or
 * name. Throws UnmappedProductClassError naming the type when it has no row.
 */
export declare function productClassFor(productType: ProductTypeProto | string): string;
/**
 * Builds the map from a parsed fields.json. Not exported from the package index.
 * @internal
 */
export declare function parseProductClassMap(catalog: unknown): ReadonlyMap<string, string>;
