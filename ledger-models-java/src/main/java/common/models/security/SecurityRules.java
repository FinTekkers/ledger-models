package common.models.security;

import common.models.errors.ModelValidationException;
import fintekkers.models.security.BondDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.security.bond.CallScheduleEntryProto;
import fintekkers.models.security.bond.CallTypeProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import static common.models.errors.ModelValidationException.violation;

/**
 * The one shared rule set for security input (LM-255). {@link Security#fromProto},
 * {@link BondSecurity#getProductType()} and transaction validation all call
 * these rules, and services call {@link #validate} / {@link #requireValid}
 * instead of copying them.
 *
 * <p>Pure: proto in, violations out. No I/O, no hydration of links, no
 * service state. Existence, duplicates, tax lots and permissions stay in
 * services. See docs/adr/typed-input-errors.md.
 */
public final class SecurityRules {
    public static final String FACE_VALUE = "bond_details.face_value";
    public static final String ISSUE_DATE = "bond_details.issue_date";
    public static final String MATURITY_DATE = "bond_details.maturity_date";
    public static final String FIRST_TRADE_DATE = "equity_details.first_trade_date";
    public static final String COUPON_RATE = "bond_details.coupon_rate";
    public static final String CALLABLE = "bond_details.callable";
    public static final String CALL_DATE = "bond_details.call_date";
    public static final String CALL_SCHEDULE = "bond_details.call_schedule";

    private SecurityRules() {}

    /**
     * Returns {@code proto.getProductType()}, or when that is UNKNOWN infers
     * the type from the structured shape (extensions, bond_details,
     * non_bond_details). Returns UNKNOWN when nothing identifies the type.
     */
    public static ProductTypeProto inferProductType(SecurityProto proto) {
        ProductTypeProto productType = proto.getProductType();
        SecurityProto.NonBondDetailsCase nonBondCase = proto.getNonBondDetailsCase();

        if (productType == ProductTypeProto.PRODUCT_TYPE_UNKNOWN) {
            if (proto.hasTipsExtension()) {
                productType = ProductTypeProto.TIPS;
            } else if (proto.hasFrnExtension()) {
                productType = ProductTypeProto.TREASURY_FRN;
            } else if (proto.hasMbsExtension()) {
                productType = ProductTypeProto.MORTGAGE_BACKED;
            } else if (proto.hasBondDetails()) {
                productType = ProductTypeProto.TREASURY_NOTE;
            } else if (nonBondCase != SecurityProto.NonBondDetailsCase.NONBONDDETAILS_NOT_SET) {
                switch (nonBondCase) {
                    case CASH_DETAILS:   productType = ProductTypeProto.CURRENCY; break;
                    case EQUITY_DETAILS: productType = ProductTypeProto.COMMON_STOCK; break;
                    case INDEX_DETAILS:  productType = ProductTypeProto.EQUITY_INDEX; break;
                    case OPTION_DETAILS: productType = ProductTypeProto.EQUITY_VANILLA; break;
                    default: break;
                }
            }
        }
        return productType;
    }

    /** True iff the (explicit or inferred) product type is a BOND descendant. */
    public static boolean isBond(SecurityProto proto) {
        return ProductHierarchy.isDescendantOf(inferProductType(proto), "BOND");
    }

    /**
     * Field paths that must be set on this security: bonds need face_value and issue_date. An agency
     * pool (MORTGAGE_BACKED) needs neither: its quantity is its face, and the SOMA feed has no dates (LM-694).
     */
    public static List<String> requiredFields(SecurityProto proto) {
        if (inferProductType(proto) == ProductTypeProto.MORTGAGE_BACKED) return List.of();
        return isBond(proto) ? List.of(FACE_VALUE, ISSUE_DATE) : List.of();
    }

    /**
     * Returns every field-level violation on this security, or an empty list
     * when it is valid. A link security returns an empty list: hydrate it
     * first to have its fields checked.
     *
     * <p>Not called by {@link Security#fromProto}: stored rows that break a
     * rule (e.g. the LS-38 TBILLs with a coupon) must still load. Writers
     * call this, or {@link #requireValid}, before saving.
     */
    public static List<FieldViolationProto> validate(SecurityProto proto) {
        Objects.requireNonNull(proto, "SecurityProto must not be null");
        List<FieldViolationProto> out = new ArrayList<>();
        if (proto.getIsLink()) return out;

        UUID id = objectIdOf(proto);
        if (isBond(proto)) {
            BondDetailsProto bond = proto.getBondDetails();
            for (String field : requiredFields(proto)) {
                if (!isSet(bond, field)) {
                    out.add(violation(field, id, field + " is required for a bond"));
                }
            }
            FieldViolationProto dates = bondDatesViolation(proto, id);
            if (dates != null) out.add(dates);
            FieldViolationProto coupon = tbillCouponViolation(proto, id);
            if (coupon != null) out.add(coupon);
        }
        // LM-552: any security with bond_details, like Python, JS and Rust.
        out.addAll(callTermViolations(proto, id));
        // LM-685: options only (docs/adr/option_contract.md).
        out.addAll(OptionRules.violations(proto, id));
        return out;
    }

    /** The path of one call schedule entry's field, e.g. {@code bond_details.call_schedule[1].start_date}. */
    public static String callScheduleField(int index, String leaf) {
        return CALL_SCHEDULE + "[" + index + "]." + leaf;
    }

    /** Throws {@link ModelValidationException} carrying every violation if {@link #validate} finds any. */
    public static void requireValid(SecurityProto proto) {
        List<FieldViolationProto> violations = validate(proto);
        if (!violations.isEmpty()) throw new ModelValidationException(violations);
    }

    /**
     * Construction-time rule used by {@link Security#fromProto}: maturity_date
     * must be strictly after issue_date when both are set.
     */
    static void checkBondDates(SecurityProto proto) {
        FieldViolationProto v = bondDatesViolation(proto, objectIdOf(proto));
        if (v != null) throw new ModelValidationException(List.of(v));
    }

    private static FieldViolationProto bondDatesViolation(SecurityProto proto, UUID id) {
        if (!proto.hasBondDetails()) return null;
        BondDetailsProto bond = proto.getBondDetails();
        if (!bond.hasIssueDate() || !bond.hasMaturityDate()) return null;
        LocalDate issue = ProtoSerializationUtil.deserializeOptionalLocalDate(bond.getIssueDate(), ISSUE_DATE);
        LocalDate maturity = ProtoSerializationUtil.deserializeOptionalLocalDate(bond.getMaturityDate(), MATURITY_DATE);
        if (issue == null || maturity == null || maturity.isAfter(issue)) return null;
        return violation(MATURITY_DATE, id,
                "maturity_date must be after issue_date: maturity=" + maturity + ", issue=" + issue);
    }

    /**
     * LM-258: a TBILL pays no coupon, so coupon_rate must be unset or 0. Uses
     * the explicit product_type only ({@link #inferProductType} never infers
     * TBILL). Units are not checked. A value that does not parse is skipped.
     */
    private static FieldViolationProto tbillCouponViolation(SecurityProto proto, UUID id) {
        if (proto.getProductType() != ProductTypeProto.TBILL) return null;
        if (!proto.hasBondDetails() || !proto.getBondDetails().hasCouponRate()) return null;
        if (ProtoSerializationUtil.isUnsetDecimal(proto.getBondDetails().getCouponRate())) return null;
        BigDecimal coupon;
        try {
            coupon = ProtoSerializationUtil.deserializeBigDecimal(proto.getBondDetails().getCouponRate());
        } catch (IllegalArgumentException e) {
            return null;
        }
        if (coupon.signum() == 0) return null;
        return violation(COUPON_RATE, id,
                "coupon_rate must be null or 0 for a TBILL: coupon_rate=" + coupon.toPlainString());
    }

    /**
     * LM-552 call-term rules (docs/adr/call_schedule_validation.md), the same
     * in all four languages. Unset or invalid dates are skipped. A callable
     * bond with no schedule, or with only call_date, is valid.
     */
    @SuppressWarnings("deprecation") // call_date: R5 checks the deprecated field against the schedule
    private static List<FieldViolationProto> callTermViolations(SecurityProto proto, UUID id) {
        List<FieldViolationProto> out = new ArrayList<>();
        if (!proto.hasBondDetails()) return out;
        BondDetailsProto bond = proto.getBondDetails();
        List<CallScheduleEntryProto> schedule = bond.getCallScheduleList();

        // R1: a schedule needs callable.
        if (!schedule.isEmpty() && !bond.getCallable()) {
            out.add(violation(CALLABLE, id, "callable must be true when call_schedule is set"));
        }

        LocalDate maturity = bond.hasMaturityDate() ? dateOrNull(bond.getMaturityDate()) : null;
        LocalDate previous = null;
        LocalDate firstParCall = null;
        for (int i = 0; i < schedule.size(); i++) {
            CallScheduleEntryProto entry = schedule.get(i);
            LocalDate start = entry.hasStartDate() ? dateOrNull(entry.getStartDate()) : null;
            String startField = callScheduleField(i, "start_date");
            // R2: entries sorted, strictly ascending start_date.
            if (start != null && previous != null && !start.isAfter(previous)) {
                out.add(violation(startField, id,
                        "start_date must be after the previous entry's: start_date=" + start + ", previous=" + previous));
            }
            // R3: every entry falls before maturity_date.
            if (start != null && maturity != null && !start.isBefore(maturity)) {
                out.add(violation(startField, id,
                        "start_date must be before maturity_date: start_date=" + start + ", maturity=" + maturity));
            }
            // R4: a MAKE_WHOLE entry has a spread (zero counts as set).
            if (entry.getType() == CallTypeProto.MAKE_WHOLE && (!entry.hasMakeWholeSpreadBps()
                    || ProtoSerializationUtil.isUnsetDecimal(entry.getMakeWholeSpreadBps()))) {
                String field = callScheduleField(i, "make_whole_spread_bps");
                out.add(violation(field, id, "make_whole_spread_bps is required for a MAKE_WHOLE entry"));
            }
            if (entry.getType() == CallTypeProto.PAR_CALL && start != null
                    && (firstParCall == null || start.isBefore(firstParCall))) {
                firstParCall = start;
            }
            previous = start;
        }

        // R5: call_date equals the earliest PAR_CALL start_date, when both are set.
        LocalDate callDate = bond.hasCallDate() ? dateOrNull(bond.getCallDate()) : null;
        if (callDate != null && firstParCall != null && !callDate.equals(firstParCall)) {
            out.add(violation(CALL_DATE, id,
                    "call_date must equal the first PAR_CALL start_date: call_date=" + callDate
                            + ", first PAR_CALL=" + firstParCall));
        }
        return out;
    }

    /**
     * The date, or null when it is unset or invalid: month 13, or a year
     * outside 1-9999 (Python's date range, so all four languages agree).
     */
    private static LocalDate dateOrNull(LocalDateProto date) {
        if (date.getYear() < 1 || date.getYear() > 9999) return null;
        try {
            return LocalDate.of(date.getYear(), date.getMonth(), date.getDay());
        } catch (DateTimeException e) {
            return null;
        }
    }

    private static boolean isSet(BondDetailsProto bond, String field) {
        switch (field) {
            case FACE_VALUE: return bond.hasFaceValue();
            case ISSUE_DATE:
                return bond.hasIssueDate() && !ProtoSerializationUtil.isUnsetLocalDate(bond.getIssueDate());
            case MATURITY_DATE:
                return bond.hasMaturityDate() && !ProtoSerializationUtil.isUnsetLocalDate(bond.getMaturityDate());
            default: throw new IllegalStateException("No presence check for " + field);
        }
    }

    /** The security's UUID, or null when it has none or it is not 16 bytes. */
    private static UUID objectIdOf(SecurityProto proto) {
        if (!proto.hasUuid() || proto.getUuid().getRawUuid().size() != 16) return null;
        return ProtoSerializationUtil.deserializeUUID(proto.getUuid());
    }
}
