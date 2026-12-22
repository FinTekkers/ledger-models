package common.models.price;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import fintekkers.models.price.PriceProto;
import fintekkers.models.price.PriceTypeProto;
import fintekkers.models.util.DecimalValue.DecimalValueProto;
import org.junit.jupiter.api.Test;
import protos.serializers.util.proto.ProtoSerializationUtil;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * LM-632: PriceQuote.marketPriceDecimal beside the resolved price
 * (Price.getPrice). Driven by test-fixtures/price/lm-632-market-cases.json,
 * which the Python, JS and Rust tests share. Values compare as canonical plain
 * strings ({@code toPlainString()}), so float rounding or a precision drift fails.
 */
class PriceMarketTest {
    private static final Path FIXTURE = Path.of("..", "test-fixtures", "price", "lm-632-market-cases.json");
    private static final ZonedDateTime AS_OF = ZonedDateTime.parse("2024-06-14T10:00:00-04:00[America/New_York]");
    private static final List<String> EXPECTED_NAMES = List.of(
            "mid_exact", "beyond_float_precision", "bid_only", "ask_only", "price_only", "none_set", "price_and_quotes");

    private static List<JsonObject> cases() throws IOException {
        List<JsonObject> out = new ArrayList<>();
        for (JsonElement e : JsonParser.parseString(Files.readString(FIXTURE)).getAsJsonObject().getAsJsonArray("cases")) {
            out.add(e.getAsJsonObject());
        }
        return out;
    }

    private static BigDecimal side(JsonObject c, String key) {
        return c.has(key) ? new BigDecimal(c.get(key).getAsString()) : null;
    }

    private static String expected(JsonObject c, String key) {
        return c.has(key) ? c.get(key).getAsString() : null;
    }

    private static PriceProto proto(JsonObject c) {
        PriceProto.Builder b = PriceProto.newBuilder();
        if (c.has("price")) b.setPrice(ProtoSerializationUtil.serializeBigDecimal(side(c, "price")));
        if (c.has("bid")) b.setBid(ProtoSerializationUtil.serializeBigDecimal(side(c, "bid")));
        if (c.has("ask")) b.setAsk(ProtoSerializationUtil.serializeBigDecimal(side(c, "ask")));
        return b.build();
    }

    private static String plain(DecimalValueProto d) {
        return d == null ? null : ProtoSerializationUtil.deserializeBigDecimal(d).toPlainString();
    }

    @Test
    void fixtureLoadsEveryExpectedCase() throws IOException {
        List<String> names = new ArrayList<>();
        for (JsonObject c : cases()) names.add(c.get("name").getAsString());
        assertEquals(EXPECTED_NAMES.stream().sorted().toList(), names.stream().sorted().toList());
    }

    @Test
    void marketAndResolvedReadersFollowEachCase() throws IOException {
        for (JsonObject c : cases()) {
            String name = c.get("name").getAsString();

            assertEquals(expected(c, "market"), plain(PriceQuote.marketPriceDecimal(proto(c))), name);
            Price price = new Price(UUID.randomUUID(), side(c, "price"), side(c, "bid"), side(c, "ask"), null, AS_OF,
                    PriceTypeProto.PERCENTAGE);
            BigDecimal resolved = price.getPrice();
            assertEquals(expected(c, "resolved"), resolved == null ? null : resolved.toPlainString(), name);
        }
    }

    @Test
    void nothingSetIsNullNeverZeroOr100() {
        assertNull(PriceQuote.marketPriceDecimal(PriceProto.getDefaultInstance()));
    }
}
