package common.models.security.mbs;

import common.models.errors.ModelValidationException;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import fintekkers.models.util.LocalDate.LocalDateProto;
import fintekkers.requests.valuation.PoolMonthProto;
import fintekkers.requests.valuation.PrepaymentAssumptionProto;
import fintekkers.requests.valuation.PrepaymentConventionProto;
import fintekkers.requests.valuation.PrepaymentSourceProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * CPR to PSA for an agency MBS pool's history (LM-590). Same rule in Java /
 * Rust / Python / JS-TS, driven by one golden fixture
 * (test-fixtures/prepayment/cpr-to-psa.json). See
 * docs/adr/mbs_pool_history_and_prepayment.md and the
 * {@code PrepaymentAssumptionProto} comment in product_inputs.proto (the spec).
 *
 * <pre>PSA = 100 × avgCPR / (6 × min(WALA, 30) / 30)</pre>
 *
 * <p>avgCPR is the mean {@code cpr} (a percentage, 6 = 6% CPR) of the latest
 * 3 months by month; WALA is the latest month's {@code wala}. Only the latest
 * WALA is used. The result is rounded to 6 decimal places, half-even, from
 * exact integer arithmetic (500 × ΣCPR / (3 × min(WALA, 30))), so every
 * language gives the same digits; trailing zeros are dropped (100, not
 * 100.000000).
 *
 * <p>A pure helper: the builder never calls it. Callers derive the speed first
 * and pass it in.
 */
public final class Prepayment {
    /** The field every cprToPsa error names. */
    public static final String FIELD = "history";

    private static final int MONTHS = 3;
    private static final int RAMP_MONTHS = 30;
    private static final int PLACES = 6;

    private Prepayment() { }

    /**
     * The PSA speed (100 = 100% PSA) of the latest 3 months of {@code history},
     * in any order.
     *
     * @throws ModelValidationException on {@code history} for fewer than 3
     *         months, a month with no month, a duplicate month, a missing or
     *         negative cpr in the latest 3, or a latest wala of 0 or less
     */
    public static DecimalValueProto cprToPsa(List<PoolMonthProto> history) {
        if (history == null || history.size() < MONTHS) {
            throw bad("cprToPsa needs at least " + MONTHS + " months of history, got "
                    + (history == null ? 0 : history.size()));
        }
        Set<String> seen = new HashSet<>();
        for (PoolMonthProto month : history) {
            if (!month.hasMonth()) throw bad("every history month needs its month");
            if (!seen.add(iso(month.getMonth()))) throw bad("duplicate history month " + iso(month.getMonth()));
        }
        List<PoolMonthProto> latest = new ArrayList<>(history);
        latest.sort(Comparator.comparing((PoolMonthProto m) -> key(m.getMonth())).reversed());
        latest = latest.subList(0, MONTHS);
        List<BigDecimal> cprs = new ArrayList<>();
        for (PoolMonthProto month : latest) {
            String when = iso(month.getMonth());
            if (!month.hasCpr() || ProtoSerializationUtil.isUnsetDecimal(month.getCpr())) {
                throw bad("history month " + when + " has no cpr");
            }
            BigDecimal cpr = ProtoSerializationUtil.deserializeBigDecimal(month.getCpr());
            if (cpr.signum() < 0) throw bad("history month " + when + " has a negative cpr " + cpr.toPlainString());
            cprs.add(cpr);
        }
        int wala = latest.get(0).getWala();
        if (wala <= 0) throw bad("the latest history month needs a wala above 0, got " + wala);
        return ProtoSerializationUtil.serializeBigDecimal(psa(cprs, Math.min(wala, RAMP_MONTHS)));
    }

    /**
     * {@code {PSA, cprToPsa(history), DERIVED}}: the prepayment assumption to
     * pass to the MBS {@code forSecurity} overload.
     *
     * @throws ModelValidationException as {@link #cprToPsa}
     */
    public static PrepaymentAssumptionProto derivedPsa(List<PoolMonthProto> history) {
        return PrepaymentAssumptionProto.newBuilder()
                .setConvention(PrepaymentConventionProto.PSA)
                .setSpeed(cprToPsa(history))
                .setSource(PrepaymentSourceProto.DERIVED)
                .build();
    }

    /** 500 × Σcprs / (3 × ramp), rounded half-even to {@link #PLACES}, exact. */
    private static BigDecimal psa(List<BigDecimal> cprs, int ramp) {
        int scale = 0;
        for (BigDecimal c : cprs) scale = Math.max(scale, c.scale());
        BigInteger total = BigInteger.ZERO;
        for (BigDecimal c : cprs) total = total.add(c.setScale(scale).unscaledValue());
        BigInteger numerator = BigInteger.valueOf(500).multiply(total).multiply(BigInteger.TEN.pow(PLACES));
        BigInteger denominator = BigInteger.valueOf((long) MONTHS * ramp).multiply(BigInteger.TEN.pow(scale));
        BigInteger[] qr = numerator.divideAndRemainder(denominator);
        BigInteger quotient = qr[0];
        int half = qr[1].shiftLeft(1).compareTo(denominator);
        if (half > 0 || (half == 0 && quotient.testBit(0))) quotient = quotient.add(BigInteger.ONE);
        int places = PLACES;
        while (places > 0 && quotient.mod(BigInteger.TEN).signum() == 0) {
            quotient = quotient.divide(BigInteger.TEN);
            places--;
        }
        return new BigDecimal(quotient, places);
    }

    private static long key(LocalDateProto d) {
        return d.getYear() * 10_000L + d.getMonth() * 100L + d.getDay();
    }

    private static String iso(LocalDateProto d) {
        return String.format("%04d-%02d-%02d", d.getYear(), d.getMonth(), d.getDay());
    }

    private static ModelValidationException bad(String message) {
        return new ModelValidationException(List.of(ModelValidationException.violation(FIELD, null, message)));
    }
}
