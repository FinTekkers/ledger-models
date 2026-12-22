"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseProductClassMap = exports.productClassFor = exports.productClassMap = void 0;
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
const fields_json_1 = __importDefault(require("../../../../catalog/fields.json"));
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const errors_1 = require("../errors");
let shipped;
/** ProductTypeProto name to product class, from catalog/fields.json. */
function productClassMap() {
    if (shipped === undefined)
        shipped = parseProductClassMap(fields_json_1.default);
    return shipped;
}
exports.productClassMap = productClassMap;
/**
 * The product class for `productType`, given as a ProductTypeProto value or
 * name. Throws UnmappedProductClassError naming the type when it has no row.
 */
function productClassFor(productType) {
    const name = typeof productType === 'string' ? productType : nameOf(productType);
    // A Map, never a plain object: '__proto__' or 'toString' must not resolve.
    const productClass = productClassMap().get(name);
    if (productClass === undefined)
        throw new errors_1.UnmappedProductClassError(name);
    return productClass;
}
exports.productClassFor = productClassFor;
/**
 * Builds the map from a parsed fields.json. Not exported from the package index.
 * @internal
 */
function parseProductClassMap(catalog) {
    const list = catalog === null || catalog === void 0 ? void 0 : catalog.fields;
    const entries = Array.isArray(list) ? list : [];
    const entry = entries.find(f => (f === null || f === void 0 ? void 0 : f.name) === 'PRODUCT_CLASS');
    if (entry === undefined)
        throw new Error('catalog/fields.json has no PRODUCT_CLASS entry');
    const rows = entry.product_class_by_product_type;
    if (rows === null || typeof rows !== 'object' || Array.isArray(rows)) {
        throw new Error('catalog/fields.json: PRODUCT_CLASS product_class_by_product_type must be an object');
    }
    const map = new Map();
    for (const [productType, productClass] of Object.entries(rows)) {
        if (typeof productClass !== 'string' || productClass === '') {
            throw new Error(`catalog/fields.json: product class for ${productType} must be a non-empty string`);
        }
        map.set(productType, productClass);
    }
    return map;
}
exports.parseProductClassMap = parseProductClassMap;
function nameOf(value) {
    for (const [k, v] of Object.entries(product_type_pb_1.ProductTypeProto)) {
        if (v === value)
            return k;
    }
    return String(value);
}
//# sourceMappingURL=product_class.js.map