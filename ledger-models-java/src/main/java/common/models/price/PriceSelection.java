package common.models.price;

import com.google.protobuf.Timestamp;
import fintekkers.models.price.PriceKindProto;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceSourceProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * LM-532: which stored price a reader gets. Pure: protos in, a choice out.
 * {@link fintekkers.services.PriceService} filters with these on the client
 * until the server applies price_sources / price_kinds itself (PSR-60).
 *
 * <p>Sources: none named means every source except TRADE_REPORT; named means
 * only those. UNKNOWN_PRICE_SOURCE and MARKET are the same source on both
 * sides, since a price stored before price_source existed reads as MARKET.
 * An unrecognised number matches only itself. Latest: the greatest as_of
 * (seconds, then nanos); on an exact tie, the smallest uuid as a lowercase
 * string. See docs/adr/price_kind_and_trade_reports.md and
 * test-fixtures/price/lm-532-cases.json, which the Python, JS and Rust tests share.
 */
public final class PriceSelection {

    /** Orders by as_of ascending, then uuid descending, so the max is the latest with the smallest uuid. */
    private static final Comparator<PriceProto> LATEST_LAST = Comparator
            .comparing((PriceProto p) -> p.getAsOf().getTimestamp(),
                    Comparator.comparingLong(Timestamp::getSeconds).thenComparingInt(Timestamp::getNanos))
            .thenComparing(PriceSelection::uuidString, Comparator.reverseOrder());

    private static final DateTimeFormatter WARNING_AS_OF = DateTimeFormatter.ISO_INSTANT;

    private PriceSelection() {}

    /** The close of one UTC day: the price, or none; and a warning when it is not a CLOSE price. */
    public static final class ClosePrice {
        private final PriceProto price;
        private final String warning;

        public ClosePrice(PriceProto price, String warning) {
            this.price = price;
            this.warning = warning;
        }

        /** No price that day, and no warning. */
        public static ClosePrice none() {
            return new ClosePrice(null, null);
        }

        public Optional<PriceProto> price() {
            return Optional.ofNullable(price);
        }

        /** Set only when the price returned is not a CLOSE price. */
        public Optional<String> warning() {
            return Optional.ofNullable(warning);
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof ClosePrice other)) return false;
            return Objects.equals(price, other.price) && Objects.equals(warning, other.warning);
        }

        @Override
        public int hashCode() {
            return Objects.hash(price, warning);
        }

        @Override
        public String toString() {
            return "ClosePrice{price=" + (price == null ? "none" : uuidString(price))
                    + ", warning=" + (warning == null ? "none" : warning) + "}";
        }
    }

    /** True when the price's source is one of {@code sources}, or not TRADE_REPORT when none are named. */
    public static boolean matchesSources(PriceProto price, Collection<PriceSourceProto> sources) {
        List<Integer> values = new ArrayList<>(sources.size());
        for (PriceSourceProto s : sources) {
            // UNRECOGNIZED has no number; a caller cannot name it.
            if (s != PriceSourceProto.UNRECOGNIZED) values.add(s.getNumber());
        }
        return matchesSourceValues(price, values);
    }

    /**
     * {@link #matchesSources} on raw numbers, as in
     * {@code QueryPriceRequestProto.getPriceSourcesValueList()}, so an
     * unrecognised source still matches itself.
     */
    public static boolean matchesSourceValues(PriceProto price, Collection<Integer> sources) {
        int source = asMarket(price.getPriceSourceValue());
        if (sources.isEmpty()) return source != PriceSourceProto.TRADE_REPORT_VALUE;
        for (int s : sources) {
            if (asMarket(s) == source) return true;
        }
        return false;
    }

    /** The latest price: greatest as_of, then smallest uuid. Empty when there are none. */
    public static Optional<PriceProto> latest(Collection<PriceProto> prices) {
        return prices.stream().max(LATEST_LAST);
    }

    /**
     * The close of {@code date} from prices already limited to that UTC day.
     * TRADE_REPORT prices are dropped; then the latest CLOSE price, with no
     * warning; else the latest remaining price, with {@link #closeWarning};
     * else no price and no warning. Never reaches for another day.
     */
    public static ClosePrice selectClose(Collection<PriceProto> sameDayPrices, LocalDate date) {
        List<PriceProto> eligible = sameDayPrices.stream()
                .filter(p -> matchesSourceValues(p, List.of()))
                .toList();
        Optional<PriceProto> close = latest(eligible.stream()
                .filter(p -> p.getPriceKindValue() == PriceKindProto.CLOSE_VALUE)
                .toList());
        if (close.isPresent()) return new ClosePrice(close.get(), null);
        return latest(eligible)
                .map(p -> new ClosePrice(p, closeWarning(date, p)))
                .orElse(ClosePrice.none());
    }

    /**
     * {@code No CLOSE price on <date>; returned the latest <KIND> <SOURCE> price at <as_of>}:
     * enum names, a source of 0 written MARKET, an unrecognised number written
     * as the number; as_of in UTC to the second.
     */
    public static String closeWarning(LocalDate date, PriceProto price) {
        int kind = price.getPriceKindValue();
        PriceKindProto kindProto = PriceKindProto.forNumber(kind);
        int source = asMarket(price.getPriceSourceValue());
        PriceSourceProto sourceProto = PriceSourceProto.forNumber(source);
        Timestamp ts = price.getAsOf().getTimestamp();
        Instant asOf = Instant.ofEpochSecond(ts.getSeconds()); // sub-second digits dropped
        return "No CLOSE price on " + date + "; returned the latest "
                + (kindProto == null ? Integer.toString(kind) : kindProto.name()) + " "
                + (sourceProto == null ? Integer.toString(source) : sourceProto.name())
                + " price at " + WARNING_AS_OF.format(asOf);
    }

    /** UNKNOWN_PRICE_SOURCE reads as MARKET; every other number as itself. */
    private static int asMarket(int source) {
        return source == PriceSourceProto.UNKNOWN_PRICE_SOURCE_VALUE ? PriceSourceProto.MARKET_VALUE : source;
    }

    /** The uuid in canonical lowercase form, or "" when the price has none or it is not 16 bytes. */
    private static String uuidString(PriceProto price) {
        if (!price.hasUuid() || price.getUuid().getRawUuid().size() != 16) return "";
        return ProtoSerializationUtil.deserializeUUID(price.getUuid()).toString();
    }
}
