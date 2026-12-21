"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.measureSupportIn = exports.measureSupport = exports.measureSupportReason = exports.MeasureSupport = exports.REASON_NOT_APPLICABLE = exports.REASON_NOT_IMPLEMENTED = void 0;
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
const measure_pb_1 = require("../../../fintekkers/models/position/measure_pb");
const product_type_pb_1 = require("../../../fintekkers/models/security/product_type_pb");
const errors_1 = require("../errors");
const product_hierarchy_1 = require("./product_hierarchy");
const product_inputs_1 = require("./product_inputs");
/** Reason text for MeasureSupport.NOT_IMPLEMENTED. Report it as-is. */
exports.REASON_NOT_IMPLEMENTED = 'not implemented';
/** Reason text for MeasureSupport.NOT_APPLICABLE. Report it as-is. */
exports.REASON_NOT_APPLICABLE = 'not applicable';
/** What the catalog says about a measure for a leaf product type. */
var MeasureSupport;
(function (MeasureSupport) {
    MeasureSupport["SUPPORTED"] = "SUPPORTED";
    MeasureSupport["NOT_IMPLEMENTED"] = "NOT_IMPLEMENTED";
    MeasureSupport["NOT_APPLICABLE"] = "NOT_APPLICABLE";
})(MeasureSupport || (exports.MeasureSupport = MeasureSupport = {}));
/** REASON_NOT_IMPLEMENTED or REASON_NOT_APPLICABLE; null for SUPPORTED. */
function measureSupportReason(status) {
    switch (status) {
        case MeasureSupport.NOT_IMPLEMENTED:
            return exports.REASON_NOT_IMPLEMENTED;
        case MeasureSupport.NOT_APPLICABLE:
            return exports.REASON_NOT_APPLICABLE;
        default:
            return null;
    }
}
exports.measureSupportReason = measureSupportReason;
/**
 * The catalog's status of `measure` for the leaf `productType`. Throws
 * ModelValidationError with one violation on `product_type` when it is not a
 * leaf of hierarchy.json, or on `measure` when it is not a MeasureProto value.
 * Throws Error when the measure has no catalog entry or the entry is malformed.
 */
function measureSupport(measure, productType) {
    return measureSupportIn((0, product_inputs_1.shippedMeasures)(), measure, productType);
}
exports.measureSupport = measureSupport;
/**
 * measureSupport over a given `measures` list. Not exported from the package index.
 * @internal
 */
function measureSupportIn(measures, measure, productType) {
    const leaf = nameOf(product_type_pb_1.ProductTypeProto, productType);
    if (leaf === undefined || !(0, product_hierarchy_1.allProductTypes)().includes(leaf) || (0, product_hierarchy_1.descendantsOf)(leaf).length > 0) {
        throw new errors_1.ModelValidationError([(0, errors_1.violation)('product_type', undefined, `${leaf !== null && leaf !== void 0 ? leaf : String(productType)} is not a leaf product type in hierarchy.json`)]);
    }
    const name = nameOf(measure_pb_1.MeasureProto, measure);
    if (name === undefined) {
        throw new errors_1.ModelValidationError([(0, errors_1.violation)('measure', undefined, `${String(measure)} is not a MeasureProto value`)]);
    }
    const entry = measures.find(m => m.name === name);
    if (entry === undefined)
        throw new Error(`catalog/measures.json has no entry for ${name}`);
    const covering = (0, product_inputs_1.lineage)(leaf);
    // Checked before applies_to, so a malformed not_implemented_for always fails.
    const notImplemented = (0, product_inputs_1.notImplementedForAny)(entry, covering);
    if (!(0, product_inputs_1.appliesToAny)(entry, covering))
        return MeasureSupport.NOT_APPLICABLE;
    if (entry.implemented === true)
        return notImplemented ? MeasureSupport.NOT_IMPLEMENTED : MeasureSupport.SUPPORTED;
    if (entry.implemented === false)
        return MeasureSupport.NOT_IMPLEMENTED;
    throw new Error(`catalog/measures.json: 'implemented' must be a boolean in ${name}`);
}
exports.measureSupportIn = measureSupportIn;
function nameOf(e, value) {
    for (const [k, v] of Object.entries(e)) {
        if (v === value)
            return k;
    }
    return undefined;
}
//# sourceMappingURL=measure_support.js.map