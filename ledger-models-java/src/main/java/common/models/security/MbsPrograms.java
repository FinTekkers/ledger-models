package common.models.security;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import common.models.errors.ModelValidationException;
import fintekkers.models.security.DayCountConventionProto;
import fintekkers.models.security.MbsProgramProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Agency MBS program conventions (LM-588): payment delay, record-date rule
 * and day count per {@link MbsProgramProto}, read from the
 * {@code mbs_program_conventions} section of hierarchy.json. Same rules in
 * Java / Rust / Python / JS-TS. See docs/adr/mbs_program_conventions.md.
 *
 * <p>A broken section is an {@link IllegalStateException} on first use, like
 * {@link DayCounts}. A lookup for an unset, unknown or unlisted program is a
 * {@link ModelValidationException} on {@code mbs_extension.program}; nothing
 * falls back to {@code agency}, bond conventions or {@code default_day_count}.
 */
public final class MbsPrograms {
    static final String SECTION = "mbs_program_conventions";
    static final Set<String> RECORD_DATE_RULES = Set.of("LAST_BUSINESS_DAY_PRIOR_MONTH");
    private static final Set<String> FIELDS = Set.of("payment_delay_days", "record_date_rule", "day_count");

    private MbsPrograms() { }

    /**
     * One program's conventions.
     *
     * @param paymentDelayDays days from the first day of the pool month to the payment date
     * @param recordDateRule   a record-date rule code, e.g. {@code LAST_BUSINESS_DAY_PRIOR_MONTH}
     * @param dayCount         the accrual day count
     */
    public record Convention(int paymentDelayDays, String recordDateRule, DayCountConventionProto dayCount) { }

    private static final class Shipped {
        static final Map<MbsProgramProto, Convention> TABLE = load();
    }

    /** program -> convention, as written in the shipped section. Unmodifiable. */
    public static Map<MbsProgramProto, Convention> shipped() {
        return Shipped.TABLE;
    }

    /**
     * The shipped conventions for {@code program}.
     *
     * @throws ModelValidationException when the program is null, unset,
     *         {@code UNKNOWN_MBS_PROGRAM}, unknown to this build or has no row
     */
    public static Convention conventionFor(MbsProgramProto program) {
        return conventionFor(Shipped.TABLE, program);
    }

    /**
     * The shipped conventions for the security's {@code mbs_extension.program}.
     *
     * @throws ModelValidationException when the security is null, is not
     *         {@code MORTGAGE_BACKED} or has no {@code mbs_extension} (field
     *         {@code mbs_extension}), or as {@link #conventionFor(MbsProgramProto)}
     */
    public static Convention forSecurity(SecurityProto security) {
        return forSecurity(Shipped.TABLE, security);
    }

    /** As {@link #conventionFor(MbsProgramProto)}, against {@code table}. */
    public static Convention conventionFor(Map<MbsProgramProto, Convention> table, MbsProgramProto program) {
        if (program == null || program == MbsProgramProto.UNKNOWN_MBS_PROGRAM) {
            throw invalid("mbs_extension.program", "program is required (got " + program + ")");
        }
        if (program == MbsProgramProto.UNRECOGNIZED) {
            throw invalid("mbs_extension.program", "program is a value this build does not know");
        }
        Convention c = table.get(program);
        if (c == null) {
            throw invalid("mbs_extension.program", "program " + program + " has no row in hierarchy.json " + SECTION);
        }
        return c;
    }

    /** As {@link #forSecurity(SecurityProto)}, against {@code table}. */
    public static Convention forSecurity(Map<MbsProgramProto, Convention> table, SecurityProto security) {
        if (security == null) throw invalid("mbs_extension", "security is required");
        if (security.getProductType() != ProductTypeProto.MORTGAGE_BACKED) {
            throw invalid("mbs_extension", "product_type " + security.getProductType() + " is not MORTGAGE_BACKED");
        }
        if (!security.hasMbsExtension()) throw invalid("mbs_extension", "mbs_extension is required");
        return conventionFor(table, security.getMbsExtension().getProgram());
    }

    /**
     * Parses and checks the {@code mbs_program_conventions} section of a whole
     * hierarchy.json {@code root}. A missing row is not an error here: its
     * lookup is.
     *
     * @throws IllegalStateException if the section is missing or not an
     *         object, a key is not an MbsProgramProto name or is
     *         {@code UNKNOWN_MBS_PROGRAM}, or a row is not exactly
     *         {@code payment_delay_days} (a positive integer),
     *         {@code record_date_rule} (a known rule) and {@code day_count} (a
     *         DayCountConventionProto name other than {@code UNKNOWN_DAY_COUNT})
     */
    public static Map<MbsProgramProto, Convention> fromHierarchy(JsonObject root) {
        JsonElement section = root.get(SECTION);
        if (section == null) throw new IllegalStateException(bad("section missing from hierarchy.json"));
        if (!section.isJsonObject()) throw new IllegalStateException(bad("section must be an object"));
        Map<MbsProgramProto, Convention> out = new EnumMap<>(MbsProgramProto.class);
        for (Map.Entry<String, JsonElement> e : section.getAsJsonObject().entrySet()) {
            MbsProgramProto program = program(e.getKey());
            out.put(program, row(e.getKey(), e.getValue()));
        }
        return Collections.unmodifiableMap(out);
    }

    private static MbsProgramProto program(String name) {
        for (MbsProgramProto p : MbsProgramProto.values()) {
            if (p != MbsProgramProto.UNRECOGNIZED && p != MbsProgramProto.UNKNOWN_MBS_PROGRAM
                    && p.name().equals(name)) {
                return p;
            }
        }
        throw new IllegalStateException(bad("key '" + name + "' is not an MbsProgramProto program"));
    }

    private static Convention row(String key, JsonElement value) {
        if (!value.isJsonObject()) throw new IllegalStateException(bad("row " + key + " must be an object"));
        JsonObject row = value.getAsJsonObject();
        if (!row.keySet().equals(FIELDS)) {
            throw new IllegalStateException(bad("row " + key + " must have exactly the fields " + FIELDS
                    + ", got " + row.keySet()));
        }
        return new Convention(delay(key, row.get("payment_delay_days")),
                recordDateRule(key, row.get("record_date_rule")), dayCount(key, row.get("day_count")));
    }

    private static int delay(String key, JsonElement value) {
        if (value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber()) {
            double d = value.getAsDouble();
            if (d > 0 && d == Math.rint(d) && d <= Integer.MAX_VALUE) return (int) d;
        }
        throw new IllegalStateException(bad("row " + key + " payment_delay_days " + value
                + " is not a positive whole number"));
    }

    private static String recordDateRule(String key, JsonElement value) {
        if (isString(value) && RECORD_DATE_RULES.contains(value.getAsString())) return value.getAsString();
        throw new IllegalStateException(bad("row " + key + " record_date_rule " + value + " is not one of "
                + RECORD_DATE_RULES));
    }

    private static DayCountConventionProto dayCount(String key, JsonElement value) {
        if (isString(value)) {
            String name = value.getAsString();
            for (DayCountConventionProto c : DayCountConventionProto.values()) {
                if (c != DayCountConventionProto.UNRECOGNIZED && c != DayCountConventionProto.UNKNOWN_DAY_COUNT
                        && c.name().equals(name)) {
                    return c;
                }
            }
        }
        throw new IllegalStateException(bad("row " + key + " day_count " + value
                + " is not a DayCountConventionProto name other than UNKNOWN_DAY_COUNT"));
    }

    private static boolean isString(JsonElement value) {
        return value.isJsonPrimitive() && ((JsonPrimitive) value).isString();
    }

    private static Map<MbsProgramProto, Convention> load() {
        try (InputStream in = MbsPrograms.class.getResourceAsStream("/hierarchy.json")) {
            if (in == null) {
                throw new IllegalStateException(
                        "hierarchy.json not found on classpath. Build wiring should bundle it from ledger-models-protos/");
            }
            JsonObject root;
            try (InputStreamReader r = new InputStreamReader(in, StandardCharsets.UTF_8)) {
                root = new Gson().fromJson(r, JsonObject.class);
            }
            return fromHierarchy(root);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load hierarchy.json", e);
        }
    }

    private static String bad(String detail) {
        return "hierarchy.json " + SECTION + ": " + detail;
    }

    private static ModelValidationException invalid(String field, String message) {
        return new ModelValidationException(List.of(ModelValidationException.violation(field, null, message)));
    }
}
