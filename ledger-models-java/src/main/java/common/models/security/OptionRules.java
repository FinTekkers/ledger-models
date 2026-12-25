package common.models.security;

import fintekkers.models.security.IdentifierProto;
import fintekkers.models.security.IdentifierTypeProto;
import fintekkers.models.security.OptionDetailsProto;
import fintekkers.models.security.ProductTypeProto;
import fintekkers.models.security.SecurityProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import static common.models.errors.ModelValidationException.violation;

/**
 * Option contract rules (LM-685, docs/adr/option_contract.md), the same in
 * all four languages: each violation carries a stable {@code code}
 * (test-fixtures/golden/lm-685.json). {@link SecurityRules#validate} calls
 * {@link #violations}. Pure: proto in, violations out, no calls.
 *
 * <p>The rules run only for an option: option_details set, or product_type a
 * descendant of OPTION in hierarchy.json. Every other security gets an empty
 * list.
 *
 * <p>{@link #buildOsiSymbol} builds the OCC OSI symbol from the contract
 * fields: root_symbol padded to 6, expiry YYMMDD, C or P, strike x 1000 in 8
 * digits, e.g. {@code "AMZN  261016C00265000"}. BigDecimal maths only.
 */
public final class OptionRules {
    public static final String PRODUCT_TYPE = "product_type";
    public static final String OPTION_DETAILS = "option_details";
    public static final String OPTION_TYPE = "option_details.option_type";
    public static final String STRIKE = "option_details.strike";
    public static final String EXPIRY_DATE = "option_details.expiry_date";
    public static final String MULTIPLIER = "option_details.multiplier";
    public static final String ROOT_SYMBOL = "option_details.root_symbol";
    public static final String UNDERLIER = "option_details.underlier";
    public static final String UNDERLIER_PRODUCT_TYPE = "option_details.underlier_product_type";

    public static final String OPTION_DETAILS_MISSING = "OPTION_DETAILS_MISSING";
    public static final String OPTION_PRODUCT_TYPE_MISMATCH = "OPTION_PRODUCT_TYPE_MISMATCH";
    public static final String OPTION_TYPE_MISSING = "OPTION_TYPE_MISSING";
    public static final String OPTION_STRIKE_INVALID = "OPTION_STRIKE_INVALID";
    public static final String OPTION_EXPIRY_MISSING = "OPTION_EXPIRY_MISSING";
    public static final String OPTION_MULTIPLIER_MISSING = "OPTION_MULTIPLIER_MISSING";
    public static final String OPTION_MULTIPLIER_NOT_100 = "OPTION_MULTIPLIER_NOT_100";
    public static final String OPTION_ROOT_INVALID = "OPTION_ROOT_INVALID";
    public static final String OPTION_ROOT_ADJUSTED = "OPTION_ROOT_ADJUSTED";
    public static final String OPTION_UNDERLIER_MISSING = "OPTION_UNDERLIER_MISSING";
    public static final String OPTION_UNDERLIER_TYPE_MISSING = "OPTION_UNDERLIER_TYPE_MISSING";
    public static final String OPTION_UNDERLIER_INDEX = "OPTION_UNDERLIER_INDEX";
    public static final String OPTION_UNDERLIER_FX = "OPTION_UNDERLIER_FX";
    public static final String OPTION_UNDERLIER_UNSUPPORTED = "OPTION_UNDERLIER_UNSUPPORTED";
    public static final String OPTION_OSI_MISMATCH = "OPTION_OSI_MISMATCH";

    private static final Set<ProductTypeProto> SUPPORTED_UNDERLIERS =
            Set.of(ProductTypeProto.COMMON_STOCK, ProductTypeProto.ADR, ProductTypeProto.ETF);
    private static final Set<ProductTypeProto> FX_UNDERLIERS =
            Set.of(ProductTypeProto.CURRENCY, ProductTypeProto.FX_SPOT);
    /** OCC root: letters then optional digits; a digit marks an adjusted contract (AMZN1). */
    private static final Pattern ROOT = Pattern.compile("[A-Z]+[0-9]*");
    private static final int ROOT_MAX = 6;
    /** strike x 1000 fills 8 OSI digits. */
    private static final BigInteger STRIKE_MILLI_MAX = BigInteger.valueOf(99_999_999L);
    private static final BigDecimal ONE_HUNDRED = BigDecimal.valueOf(100);

    private OptionRules() {}

    /** The path of one identifier's value, e.g. {@code identifiers[0].identifier_value}. */
    public static String identifierField(int index) {
        return "identifiers[" + index + "].identifier_value";
    }

    /** True when option_details is set or product_type is under OPTION. */
    public static boolean isOption(SecurityProto proto) {
        return proto.hasOptionDetails() || ProductHierarchy.isDescendantOf(nameOf(proto.getProductTypeValue()), "OPTION");
    }

    /** Every option rule violation, in rule order; empty for a non-option. */
    public static List<FieldViolationProto> violations(SecurityProto proto, UUID id) {
        List<FieldViolationProto> out = new ArrayList<>();
        if (!isOption(proto)) return out;
        String productType = nameOf(proto.getProductTypeValue());
        if (!proto.hasOptionDetails()) {
            out.add(violation(OPTION_DETAILS, id,
                    "option_details is required for product_type " + productType, OPTION_DETAILS_MISSING));
            return out;
        }
        OptionDetailsProto option = proto.getOptionDetails();

        if (proto.getProductTypeValue() != ProductTypeProto.PRODUCT_TYPE_UNKNOWN_VALUE
                && !ProductHierarchy.isDescendantOf(productType, "OPTION")) {
            out.add(violation(PRODUCT_TYPE, id,
                    "product_type must be an option type such as EQUITY_VANILLA when option_details is set: product_type="
                            + productType, OPTION_PRODUCT_TYPE_MISMATCH));
        }

        boolean osiInputsValid = true;
        if (optionTypeLetter(option) == null) {
            osiInputsValid = false;
            out.add(violation(OPTION_TYPE, id, "option_type must be CALL or PUT", OPTION_TYPE_MISSING));
        }
        if (strikeMilli(option) == null) {
            osiInputsValid = false;
            out.add(violation(STRIKE, id,
                    "strike must be a price per share above 0 and below 100000 with at most 3 decimal places: strike="
                            + decimalText(option.hasStrike(), option.getStrike()), OPTION_STRIKE_INVALID));
        }
        if (expiry(option) == null) {
            osiInputsValid = false;
            out.add(violation(EXPIRY_DATE, id, "expiry_date is required and must be a valid date", OPTION_EXPIRY_MISSING));
        }

        if (!option.hasMultiplier() || ProtoSerializationUtil.isUnsetDecimal(option.getMultiplier())) {
            out.add(violation(MULTIPLIER, id,
                    "multiplier is required: shares per contract, 100 for a listed US equity option",
                    OPTION_MULTIPLIER_MISSING));
        } else {
            BigDecimal multiplier = decimalOrNull(option.getMultiplier());
            if (multiplier == null || multiplier.compareTo(ONE_HUNDRED) != 0) {
                out.add(violation(MULTIPLIER, id,
                        "multiplier must be 100 shares per contract: multiplier="
                                + decimalText(true, option.getMultiplier()), OPTION_MULTIPLIER_NOT_100));
            }
        }

        String root = option.getRootSymbol();
        if (!rootIsValid(root)) {
            osiInputsValid = false;
            out.add(violation(ROOT_SYMBOL, id,
                    "root_symbol must be 1 to 6 characters, A-Z then optional digits: root_symbol='" + root + "'",
                    OPTION_ROOT_INVALID));
        } else if (Character.isDigit(root.charAt(root.length() - 1))) {
            osiInputsValid = false;
            out.add(violation(ROOT_SYMBOL, id,
                    "root_symbol ends in a digit, which marks an adjusted contract; adjusted options are not supported: "
                            + "root_symbol=" + root, OPTION_ROOT_ADJUSTED));
        }

        if (!option.hasUnderlier() || option.getUnderlier().getUuid().getRawUuid().size() != 16) {
            out.add(violation(UNDERLIER, id, "underlier is required: a link with a 16-byte uuid", OPTION_UNDERLIER_MISSING));
        }
        FieldViolationProto underlierType = underlierTypeViolation(option, id);
        if (underlierType != null) out.add(underlierType);

        // The OSI check runs only when every OSI input passed its own rule.
        Optional<String> symbol = osiInputsValid ? buildOsiSymbol(option) : Optional.empty();
        if (symbol.isPresent()) {
            List<IdentifierProto> identifiers = proto.getIdentifiersList();
            for (int i = 0; i < identifiers.size(); i++) {
                IdentifierProto identifier = identifiers.get(i);
                if (identifier.getIdentifierType() == IdentifierTypeProto.OSI
                        && !identifier.getIdentifierValue().equals(symbol.get())) {
                    out.add(violation(identifierField(i), id,
                            "OSI identifier must equal the symbol built from option_details: identifier='"
                                    + identifier.getIdentifierValue() + "', built='" + symbol.get() + "'",
                            OPTION_OSI_MISMATCH));
                }
            }
        }
        return out;
    }

    /**
     * The OSI symbol, e.g. {@code "AMZN  261016C00265000"}, or empty when an
     * input is missing or invalid (option_type, strike, expiry_date,
     * root_symbol). An adjusted root (AMZN1) still builds. Never throws.
     */
    public static Optional<String> buildOsiSymbol(OptionDetailsProto option) {
        Character letter = optionTypeLetter(option);
        BigInteger milli = strikeMilli(option);
        LocalDate expiry = expiry(option);
        String root = option.getRootSymbol();
        if (letter == null || milli == null || expiry == null || !rootIsValid(root)) return Optional.empty();
        return Optional.of(String.format("%-6s%02d%02d%02d%c%08d",
                root, expiry.getYear() % 100, expiry.getMonthValue(), expiry.getDayOfMonth(), letter, milli));
    }

    private static FieldViolationProto underlierTypeViolation(OptionDetailsProto option, UUID id) {
        int value = option.getUnderlierProductTypeValue();
        if (value == ProductTypeProto.PRODUCT_TYPE_UNKNOWN_VALUE) {
            return violation(UNDERLIER_PRODUCT_TYPE, id,
                    "underlier_product_type is required: COMMON_STOCK, ADR or ETF", OPTION_UNDERLIER_TYPE_MISSING);
        }
        ProductTypeProto type = ProductTypeProto.forNumber(value);
        String name = nameOf(value);
        if (type != null && SUPPORTED_UNDERLIERS.contains(type)) return null;
        if (ProductHierarchy.isDescendantOf(name, "INDEX")) {
            return violation(UNDERLIER_PRODUCT_TYPE, id,
                    "index options are not supported: underlier_product_type=" + name, OPTION_UNDERLIER_INDEX);
        }
        if (type != null && FX_UNDERLIERS.contains(type)) {
            return violation(UNDERLIER_PRODUCT_TYPE, id,
                    "FX options are not supported: underlier_product_type=" + name, OPTION_UNDERLIER_FX);
        }
        return violation(UNDERLIER_PRODUCT_TYPE, id,
                "underlier_product_type must be COMMON_STOCK, ADR or ETF: underlier_product_type=" + name,
                OPTION_UNDERLIER_UNSUPPORTED);
    }

    private static Character optionTypeLetter(OptionDetailsProto option) {
        switch (option.getOptionTypeValue()) {
            case OptionDetailsProto.OptionType.CALL_VALUE: return 'C';
            case OptionDetailsProto.OptionType.PUT_VALUE: return 'P';
            default: return null;
        }
    }

    /**
     * strike x 1000 as an exact integer, or null when the strike is unset, not
     * a valid decimal, not above 0, has more than 3 decimal places of value, or
     * is 100000 or more.
     */
    private static BigInteger strikeMilli(OptionDetailsProto option) {
        if (!option.hasStrike()) return null;
        BigDecimal strike = decimalOrNull(option.getStrike());
        if (strike == null || strike.signum() <= 0) return null;
        BigDecimal milli = strike.movePointRight(3);
        BigInteger exact;
        try {
            exact = milli.toBigIntegerExact();
        } catch (ArithmeticException e) {
            return null;
        }
        return exact.compareTo(STRIKE_MILLI_MAX) <= 0 ? exact : null;
    }

    /** The expiry date, or null when unset or invalid (a year outside 1-9999, or no such day). */
    private static LocalDate expiry(OptionDetailsProto option) {
        if (!option.hasExpiryDate()) return null;
        LocalDateProto date = option.getExpiryDate();
        if (date.getYear() < 1 || date.getYear() > 9999) return null;
        try {
            return LocalDate.of(date.getYear(), date.getMonth(), date.getDay());
        } catch (DateTimeException e) {
            return null;
        }
    }

    private static boolean rootIsValid(String root) {
        return !root.isEmpty() && root.length() <= ROOT_MAX && ROOT.matcher(root).matches();
    }

    private static BigDecimal decimalOrNull(DecimalValueProto value) {
        if (ProtoSerializationUtil.isUnsetDecimal(value)) return null;
        try {
            return ProtoSerializationUtil.deserializeBigDecimal(value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String decimalText(boolean present, DecimalValueProto value) {
        if (!present || ProtoSerializationUtil.isUnsetDecimal(value)) return "unset";
        BigDecimal decimal = decimalOrNull(value);
        return decimal == null ? "invalid" : decimal.toPlainString();
    }

    /** The ProductTypeProto name, or the number as text when it has none. */
    private static String nameOf(int value) {
        ProductTypeProto type = ProductTypeProto.forNumber(value);
        return type == null ? String.valueOf(value) : type.name();
    }
}
