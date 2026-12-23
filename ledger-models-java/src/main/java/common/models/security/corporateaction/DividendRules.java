package common.models.security.corporateaction;

import common.models.errors.InvalidDecimalException;
import common.models.errors.ModelValidationException;
import fintekkers.models.security.corporate_action.DividendProto;
import fintekkers.models.security.corporate_action.DividendTaxSplitProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.requests.util.errors.FieldViolation.FieldViolationProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static common.models.errors.ModelValidationException.violation;

/**
 * The one shared rule set for a dividend's tax split (LM-676). Services call
 * {@link #validate} / {@link #requireValid} instead of copying the rules.
 * Parity with Python dividend_rules.py, Rust validate_dividend and JS
 * dividend_rules.ts; the cases in
 * ledger-models-protos/fixtures/dividend_tax_split_golden_cases.json pin them.
 *
 * <p>Rules, checked in this order, only when {@code tax_splits} is not empty
 * (empty means unknown and is valid): {@code amount} is a set, readable
 * decimal, else a violation on {@code amount}; each split's
 * {@code amount_per_share} is a set, readable decimal, else a violation on
 * {@code tax_splits[i].amount_per_share}; and, when all of those hold, the
 * splits sum exactly to {@code amount}, else one violation on
 * {@code tax_splits}. "Exactly" is numeric equality with exact decimal
 * maths ({@link BigDecimal}, never a float): scale is ignored, so 0.3 + 0.20
 * equals 0.50.
 *
 * <p>Pure: proto in, violations out. Never throws on bad or unset input; a
 * null proto is checked as an empty one. See docs/adr/dividend.md.
 */
public final class DividendRules {
    public static final String AMOUNT = "amount";
    public static final String TAX_SPLITS = "tax_splits";

    private DividendRules() {}

    /** The field path of split {@code index}'s amount_per_share, e.g. {@code tax_splits[1].amount_per_share}. */
    public static String amountPerShare(int index) {
        return TAX_SPLITS + "[" + index + "].amount_per_share";
    }

    /** Returns every field-level violation on this dividend, or an empty list when it is valid. */
    public static List<FieldViolationProto> validate(DividendProto proto) {
        DividendProto p = proto == null ? DividendProto.getDefaultInstance() : proto;
        List<FieldViolationProto> out = new ArrayList<>();
        if (p.getTaxSplitsCount() == 0) return out;
        UUID id = objectIdOf(p);
        BigDecimal amount = read(p.hasAmount() ? p.getAmount() : null);
        if (amount == null) {
            out.add(violation(AMOUNT, id, "amount is required when tax_splits is set"));
        }
        BigDecimal sum = BigDecimal.ZERO;
        boolean readable = true;
        for (int i = 0; i < p.getTaxSplitsCount(); i++) {
            DividendTaxSplitProto split = p.getTaxSplits(i);
            BigDecimal part = read(split.hasAmountPerShare() ? split.getAmountPerShare() : null);
            if (part == null) {
                out.add(violation(amountPerShare(i), id, "amount_per_share is required on every tax split"));
                readable = false;
            } else {
                sum = sum.add(part);
            }
        }
        if (amount != null && readable && sum.compareTo(amount) != 0) {
            out.add(violation(TAX_SPLITS, id, "tax_splits must sum exactly to amount"));
        }
        return out;
    }

    /** Throws {@link ModelValidationException} carrying every violation if {@link #validate} finds any. */
    public static void requireValid(DividendProto proto) {
        List<FieldViolationProto> violations = validate(proto);
        if (!violations.isEmpty()) throw new ModelValidationException(violations);
    }

    /** The exact value, or null when the decimal is unset or unreadable, so validate never throws. */
    private static BigDecimal read(DecimalValueProto d) {
        if (d == null || ProtoSerializationUtil.isUnsetDecimal(d)) return null;
        try {
            return ProtoSerializationUtil.deserializeBigDecimal(d);
        } catch (InvalidDecimalException e) {
            return null;
        }
    }

    /** The dividend's UUID, or null when it has none or it is not 16 bytes. */
    private static UUID objectIdOf(DividendProto proto) {
        if (!proto.hasUuid() || proto.getUuid().getRawUuid().size() != 16) return null;
        return ProtoSerializationUtil.deserializeUUID(proto.getUuid());
    }
}
