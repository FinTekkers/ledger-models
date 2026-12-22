package common.models.price;

import fintekkers.models.price.PriceProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.math.BigDecimal;

/**
 * LM-508: the one number a price resolves to, and which kind it is. The
 * order is the PriceProto comment's: price if set; else the midpoint of bid and
 * ask when both are set; else the one side that is set. The kind lives in the
 * wrappers only; the proto has no enum for it. See docs/adr/price_bid_ask_mid.md.
 */
public record PriceQuote(BigDecimal value, Kind kind) {
    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    /** Which side of the market {@link #value()} came from. */
    public enum Kind { PRICE, DERIVED_MID, BID, ASK }

    /** The resolved quote, or null when price, bid and ask are all null (unset). */
    public static PriceQuote resolve(BigDecimal price, BigDecimal bid, BigDecimal ask) {
        if (price != null) return new PriceQuote(price, Kind.PRICE);
        if (bid != null && ask != null) return new PriceQuote(midpoint(bid, ask), Kind.DERIVED_MID);
        if (bid != null) return new PriceQuote(bid, Kind.BID);
        if (ask != null) return new PriceQuote(ask, Kind.ASK);
        return null;
    }

    /**
     * (bid + ask) / 2, exact: halving always terminates in base 10, so the
     * division never rounds. The sum's scale is kept when it is even and grows
     * by one when it is odd (99 and 101 give 100; 99.5 and 100 give 99.75),
     * the same value and scale in every language.
     */
    public static BigDecimal midpoint(BigDecimal bid, BigDecimal ask) {
        return bid.add(ask).divide(TWO);
    }

    /**
     * LM-632: the market price, read from the proto as given (a link is not
     * hydrated): the exact bid/ask midpoint as a new decimal when both are set;
     * else the one side that is set, as is; else price, as is. Null when none
     * is set, never 0 or 100. For market display such as curves, where a live
     * bid/ask beats an end-of-day price; pricer and trade inputs keep
     * {@link #resolve} order (price first), as {@code Price.getPrice()} and
     * {@code ProductInputs.forSecurity} do. "Market" is the market-side value,
     * not {@code price_source} MARKET ({@code PriceRules.isMarketPrice}).
     * This is the one proto-level entry point on this class.
     */
    public static DecimalValueProto marketPriceDecimal(PriceProto price) {
        boolean hasPrice = !ProtoSerializationUtil.isUnsetDecimal(price.getPrice());
        boolean bid = !ProtoSerializationUtil.isUnsetDecimal(price.getBid());
        boolean ask = !ProtoSerializationUtil.isUnsetDecimal(price.getAsk());
        if (bid && ask) {
            return ProtoSerializationUtil.serializeBigDecimal(midpoint(
                    ProtoSerializationUtil.deserializeBigDecimal(price.getBid()),
                    ProtoSerializationUtil.deserializeBigDecimal(price.getAsk())));
        }
        if (bid) return price.getBid();
        if (ask) return price.getAsk();
        if (hasPrice) return price.getPrice();
        return null;
    }
}
