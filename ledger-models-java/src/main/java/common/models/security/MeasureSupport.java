package common.models.security;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import common.models.errors.ModelValidationException;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.security.ProductTypeProto;

import java.util.List;
import java.util.Set;

/**
 * Whether the catalog supports a measure for a leaf product type (LM-521).
 * Read from the bundled catalog/measures.json alone: each entry's
 * {@code applies_to}, {@code implemented} and {@code not_implemented_for}
 * fields. There is no measure list in code. Same rule in Java / Rust / Python /
 * JS-TS. See docs/adr/measure_support.md.
 *
 * <ul>
 *   <li>{@code applies_to} names neither the product type nor one of its
 *       ancestors in hierarchy.json: {@link #NOT_APPLICABLE}, even when the
 *       entry is also {@code implemented: false}.</li>
 *   <li>Otherwise {@code implemented: false}: {@link #NOT_IMPLEMENTED}.</li>
 *   <li>Otherwise {@code not_implemented_for} names the product type or one of
 *       its ancestors: {@link #NOT_IMPLEMENTED} (LM-595). {@code applies_to}
 *       alone does not mean supported.</li>
 *   <li>Otherwise {@link #SUPPORTED}.</li>
 * </ul>
 *
 * <p>{@code computed_by} is ignored: an input measure such as
 * {@code DIRECTED_QUANTITY} is {@code SUPPORTED}. {@code SUPPORTED} means the
 * catalog lists the measure as implemented for the product type, not that
 * valuation-service computes it.
 */
public enum MeasureSupport {
    /**
     * {@code applies_to} covers the product type, the entry is {@code implemented: true}
     * and its {@code not_implemented_for} does not cover the product type.
     */
    SUPPORTED,
    /**
     * {@code applies_to} covers the product type but the entry is {@code implemented: false},
     * or its {@code not_implemented_for} covers the product type.
     */
    NOT_IMPLEMENTED,
    /** {@code applies_to} names neither the product type nor one of its ancestors. */
    NOT_APPLICABLE;

    /** Reason text for {@link #NOT_IMPLEMENTED}. Report it as-is. */
    public static final String REASON_NOT_IMPLEMENTED = "not implemented";
    /** Reason text for {@link #NOT_APPLICABLE}. Report it as-is. */
    public static final String REASON_NOT_APPLICABLE = "not applicable";

    /** {@link #REASON_NOT_IMPLEMENTED} or {@link #REASON_NOT_APPLICABLE}; {@code null} for {@link #SUPPORTED}. */
    public String reason() {
        switch (this) {
            case NOT_IMPLEMENTED:
                return REASON_NOT_IMPLEMENTED;
            case NOT_APPLICABLE:
                return REASON_NOT_APPLICABLE;
            default:
                return null;
        }
    }

    /** The reason text, or {@code "supported"} for {@link #SUPPORTED} (as Rust {@code Display}). */
    @Override
    public String toString() {
        String reason = reason();
        return reason == null ? "supported" : reason;
    }

    /**
     * The catalog's status of {@code measure} for the leaf {@code productType}.
     *
     * @throws ModelValidationException with one violation on {@code product_type}
     *         when it is not a leaf of hierarchy.json, or on {@code measure} when it is
     *         null or {@code UNRECOGNIZED}
     * @throws IllegalStateException when the measure has no catalog entry or the
     *         entry is malformed
     */
    public static MeasureSupport of(MeasureProto measure, ProductTypeProto productType) {
        return of(ProductInputs.ShippedMeasures.MEASURES, measure, productType);
    }

    /** {@link #of(MeasureProto, ProductTypeProto)} over a given {@code measures} list. */
    static MeasureSupport of(JsonArray measures, MeasureProto measure, ProductTypeProto productType) {
        String leaf = productType == null || productType == ProductTypeProto.UNRECOGNIZED ? null : productType.name();
        if (leaf == null || !ProductHierarchy.allProductTypes().contains(leaf)
                || !ProductHierarchy.descendantsOf(leaf).isEmpty()) {
            throw new ModelValidationException(List.of(ModelValidationException.violation(
                    "product_type", null, productType + " is not a leaf product type in hierarchy.json")));
        }
        if (measure == null || measure == MeasureProto.UNRECOGNIZED) {
            throw new ModelValidationException(List.of(ModelValidationException.violation(
                    "measure", null, measure + " is not a MeasureProto value")));
        }
        String name = measure.name();
        JsonObject entry = null;
        for (JsonElement e : measures) {
            JsonObject m = e.getAsJsonObject();
            if (new JsonPrimitive(name).equals(m.get("name"))) {
                entry = m;
                break;
            }
        }
        if (entry == null) throw new IllegalStateException("catalog/measures.json has no entry for " + name);
        Set<String> lineage = ProductInputs.lineage(leaf);
        // Checked before applies_to, so a malformed not_implemented_for always fails.
        boolean notImplemented = ProductInputs.notImplementedForAny(entry, lineage);
        if (!ProductInputs.appliesToAny(entry, lineage)) return NOT_APPLICABLE;
        JsonElement implemented = entry.get("implemented");
        if (new JsonPrimitive(true).equals(implemented)) return notImplemented ? NOT_IMPLEMENTED : SUPPORTED;
        if (new JsonPrimitive(false).equals(implemented)) return NOT_IMPLEMENTED;
        throw new IllegalStateException("catalog/measures.json: 'implemented' must be a boolean in " + name);
    }
}
